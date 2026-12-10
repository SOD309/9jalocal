// Real backend. Used automatically when .env has your Supabase URL and anon key.
import {createClient} from '@supabase/supabase-js'
export function makeSupabaseApi(){
  const sb=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
  return {
    mode:'supabase',
    onAuth(cb,onRecovery){
      sb.auth.getSession().then(({data})=>cb(data.session))
      const {data:{subscription}}=sb.auth.onAuthStateChange((e,s)=>{if(e==='PASSWORD_RECOVERY')onRecovery?.();cb(s)})
      return()=>subscription.unsubscribe()
    },
    async signUp({email,password,full_name,role}){const {data,error}=await sb.auth.signUp({email,password,options:{data:{full_name,role}}});return {session:data?.session,error:error?.message}},
    async signIn(email,password){const {error}=await sb.auth.signInWithPassword({email,password});return {error:error?.message}},
    signOut:()=>sb.auth.signOut(),
    async getRole(id){
      const {data}=await sb.from('profiles').select('role').eq('id',id).maybeSingle()
      if(data)return data.role
      // The account exists but its profile row is missing: ask the database to create it, then use that role.
      const {data:r}=await sb.rpc('ensure_my_profile')
      return r||undefined
    },
    async categories(){const {data}=await sb.from('categories').select('id,name,slug').order('name');return data||[]},
    async search(f){
      let q=sb.from('worker_profiles').select('id,display_name,business_name,headline,photo_url,services,is_verified,bio,skills,experience_years,starting_price,state,lga,town,street_address,categories(name)').eq('is_active',true)
      if(f.cat)q=q.eq('category_id',f.cat)
      if(f.state)q=q.eq('state',f.state)
      if(f.lga)q=q.eq('lga',f.lga)
      if(f.town.trim())q=q.ilike('town',`%${f.town.trim()}%`)
      const {data,error}=await q.limit(50)
      return {rows:data||[],error:error?.message}
    },
    async contacts(ids){const {data}=await sb.from('worker_contacts').select('worker_id,whatsapp_number').in('worker_id',ids);return Object.fromEntries((data||[]).map(c=>[c.worker_id,c.whatsapp_number]))},
    async getMyWorker(id){
      const {data}=await sb.from('worker_profiles').select('*').eq('id',id).maybeSingle()
      if(!data)return null
      const {data:c}=await sb.from('worker_contacts').select('whatsapp_number').eq('worker_id',id).maybeSingle()
      return {...data,whatsapp_number:c?.whatsapp_number||''}
    },
    async saveWorker(id,{whatsapp_number,...w}){
      const OK=['category_id','business_name','bio','starting_price','state','lga','town','street_address','is_active','display_name','skills','experience_years','headline','photo_url','services']
      const row=Object.fromEntries(OK.filter(k=>k in w).map(k=>[k,w[k]]))
      const {error}=await sb.from('worker_profiles').upsert({...row,id,updated_at:new Date().toISOString()})
      if(error)return {error:error.message}
      const {error:e2}=await sb.from('worker_contacts').upsert({worker_id:id,whatsapp_number})
      return {error:e2?.message}
    },
    async send({workerId,customerId,workerName,customerName,senderId,body}){
      const {error}=await sb.from('messages').insert({worker_id:workerId,customer_id:customerId,sender_id:senderId,worker_name:workerName,customer_name:customerName,body:(body||'').trim()})
      return {error:error?.message}
    },
    async inbox(me){
      const {data}=await sb.from('messages').select('*').or(`worker_id.eq.${me},customer_id.eq.${me}`).order('created_at',{ascending:false}).limit(500)
      const m=new Map()
      for(const x of data||[]){
        const k=x.worker_id+'|'+x.customer_id;let t=m.get(k)
        if(!t){t={workerId:x.worker_id,customerId:x.customer_id,workerName:x.worker_name,customerName:x.customer_name,last:x.body,at:x.created_at,unread:0};m.set(k,t)}
        if(x.sender_id!==me&&!x.read_at)t.unread++
      }
      return [...m.values()]
    },
    async thread(w,c,me){
      const {data}=await sb.from('messages').select('id,sender_id,body,created_at,read_at').eq('worker_id',w).eq('customer_id',c).order('created_at')
      return (data||[]).map(x=>({id:x.id,senderId:x.sender_id,body:x.body,at:x.created_at,read:x.sender_id===me&&!!x.read_at,fresh:!!me&&x.sender_id!==me&&!x.read_at}))
    },
    async markRead(me,w,c){await sb.from('messages').update({read_at:new Date().toISOString()}).eq('worker_id',w).eq('customer_id',c).neq('sender_id',me).is('read_at',null);return {}},
    async wallet(){const {data:{user}}=await sb.auth.getUser();const {data}=await sb.from('wallets').select('balance').eq('user_id',user.id).maybeSingle();return {balance:data?.balance||0}},
    async connections(){const {data:{user}}=await sb.auth.getUser();const {data}=await sb.from('connections').select('worker_id').eq('customer_id',user.id);return (data||[]).map(x=>x.worker_id)},
    async connect(workerId){
      const {data,error}=await sb.rpc('connect_with_worker',{p_worker:workerId})
      if(error){const m=error.message||'';return {error:['INSUFFICIENT_COINS','WORKER_UNAVAILABLE','LOGIN_REQUIRED','SELF'].find(c=>m.includes(c))||'FAILED'}}
      return data
    },
    async transactions(){const {data}=await sb.from('coin_transactions').select('id,amount,type,note,created_at').order('created_at',{ascending:false}).limit(50);return (data||[]).map(x=>({id:x.id,amount:x.amount,type:x.type,note:x.note,at:x.created_at}))},
    async pay(body){
      const {data,error}=await sb.functions.invoke('paystack-init',{body:{...body,origin:window.location.origin}})
      if(error||data?.error)return {error:data?.error||'Could not start the payment.'}
      window.location.href=data.url;return {redirect:true}
    },
    buyCoins(coins){return this.pay({kind:'coins',coins})},
    paySubscription(){return this.pay({kind:'subscription'})},
    async verifyPayment(reference){
      const {data,error}=await sb.functions.invoke('paystack-verify',{body:{reference}})
      if(error||!data?.ok)return {error:data?.error||'We could not confirm that payment yet.'}
      return {ok:true,kind:data.kind}
    },
    async subscription(){
      const {data:{user}}=await sb.auth.getUser()
      const {data}=await sb.from('profiles').select('worker_access_until').eq('id',user.id).maybeSingle()
      if(!data)return null
      const {data:p}=await sb.from('payments').select('id').eq('kind','subscription').eq('status','success').limit(1)
      const until=data?.worker_access_until,left=Math.ceil((new Date(until)-Date.now())/864e5)
      return {accessUntil:until,daysLeft:Math.max(0,left),status:left<=0?'expired':p?.length?'active':'trial'}
    },
    async report(workerId,reason,details){
      const {data:{user}}=await sb.auth.getUser()
      const {error}=await sb.from('reports').insert({worker_id:workerId,reporter_id:user.id,reason,details})
      return error?{error:'Could not send the report.'}:{}
    },
    async adminData(){
      const [w,c,p,r,wal,cn]=await Promise.all([
        sb.from('worker_profiles').select('id,display_name,business_name,state,lga,town,is_active,is_verified,categories(name),profiles!worker_profiles_id_fkey(email,worker_access_until)').order('created_at',{ascending:false}).limit(500),
        sb.from('profiles').select('id,full_name,email,created_at').eq('role','customer').order('created_at',{ascending:false}).limit(500),
        sb.from('payments').select('id,user_id,kind,coins,amount_kobo,status,created_at,profiles(email)').order('created_at',{ascending:false}).limit(500),
        sb.from('reports').select('id,worker_id,reason,details,status,created_at,worker_profiles(display_name,business_name),profiles(email)').order('created_at',{ascending:false}).limit(200),
        sb.from('wallets').select('user_id,balance'),
        sb.from('connections').select('id',{count:'exact',head:true})])
      if(w.error)return null
      const paid=new Set((p.data||[]).filter(x=>x.kind==='subscription'&&x.status==='success').map(x=>x.user_id))
      const bal=Object.fromEntries((wal.data||[]).map(x=>[x.user_id,x.balance]))
      return {
        workers:(w.data||[]).map(x=>({id:x.id,name:x.business_name||x.display_name,email:x.profiles?.email,category:x.categories?.name||'',loc:[x.town,x.lga,x.state].filter(Boolean).join(', '),active:x.is_active,verified:x.is_verified,accessUntil:x.profiles?.worker_access_until,paid:paid.has(x.id)})),
        customers:(c.data||[]).map(x=>({id:x.id,name:x.full_name,email:x.email,at:x.created_at,balance:bal[x.id]||0})),
        payments:(p.data||[]).map(x=>({id:x.id,at:x.created_at,userId:x.user_id,email:x.profiles?.email,kind:x.kind,coins:x.coins,naira:x.amount_kobo/100,status:x.status})),
        reports:(r.data||[]).map(x=>({id:x.id,at:x.created_at,workerId:x.worker_id,workerName:x.worker_profiles?.business_name||x.worker_profiles?.display_name||'Removed profile',reporter:x.profiles?.email,reason:x.reason,details:x.details,status:x.status})),
        connections:cn.count||0}
    },
    async adminSetWorker(id,o){const {error}=await sb.rpc('admin_set_worker',{p_worker:id,p_active:o.active??null,p_verified:o.verified??null});return {error:error?.message}},
    async adminDeleteWorker(id){const {error}=await sb.from('worker_profiles').delete().eq('id',id);return {error:error?.message}},
    async adminCoins(uid,amount,note){const {error}=await sb.rpc('admin_adjust_coins',{p_user:uid,p_amount:amount,p_note:note||''});return {error:error?(error.message.includes('wallets_balance_check')?'Balance cannot go below zero.':error.message):undefined}},
    async adminExtend(uid,days){const {error}=await sb.rpc('admin_extend_days',{p_user:uid,p_days:days});return {error:error?.message}},
    async adminResolve(id){const {error}=await sb.rpc('admin_resolve_report',{p_report:id});return {error:error?.message}},
    async requestReset(email){
      const {error}=await sb.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin+'/'})
      if(error)return {error:/rate|seconds|too many/i.test(error.message)?'Please wait a minute before asking for another link.':'Could not send the link. Check the email address and try again.'}
      return {ok:true} // same answer whether or not the email is registered, so nobody can use this to check who has an account
    },
    async setNewPassword(password){const {error}=await sb.auth.updateUser({password});return {error:error?.message}},
    async favorites(me){const {data}=await sb.from('favorites').select('worker_id').eq('user_id',me);return (data||[]).map(x=>x.worker_id)},
    async toggleFav(me,id){
      const {data}=await sb.from('favorites').select('worker_id').eq('user_id',me).eq('worker_id',id)
      if(data?.length)await sb.from('favorites').delete().eq('user_id',me).eq('worker_id',id)
      else await sb.from('favorites').insert({user_id:me,worker_id:id})
      const {data:all}=await sb.from('favorites').select('worker_id').eq('user_id',me)
      return (all||[]).map(x=>x.worker_id)
    },
    async workersByIds(ids){
      if(!ids.length)return []
      const {data}=await sb.from('worker_profiles').select('id,display_name,business_name,headline,photo_url,services,is_verified,bio,skills,experience_years,starting_price,state,lga,town,street_address,categories(name)').in('id',ids).eq('is_active',true)
      return data||[]
    },
    async updateName(name){
      if(!name)return {error:'Enter your name.'}
      const {data:{user}}=await sb.auth.getUser()
      const {error}=await sb.auth.updateUser({data:{full_name:name}})
      if(error)return {error:error.message}
      const {error:e2}=await sb.from('profiles').update({full_name:name}).eq('id',user.id)
      return {error:e2?.message}
    },
    async changePassword(cur,next){
      if(next.length<6)return {error:'New password must be at least 6 characters.'}
      const {data:{user}}=await sb.auth.getUser()
      const {error:e1}=await sb.auth.signInWithPassword({email:user.email,password:cur})
      if(e1)return {error:'Current password is incorrect.'}
      const {error}=await sb.auth.updateUser({password:next})
      return {error:error?.message}
    },
    async deleteWorker(id){const {error}=await sb.from('worker_profiles').delete().eq('id',id);return {error:error?.message}}
  }
}

// Real backend. Used automatically when .env has your Supabase URL and anon key.
import {createClient} from '@supabase/supabase-js'
export function makeSupabaseApi(){
  const sb=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY)
  return {
    mode:'supabase',
    onAuth(cb){
      sb.auth.getSession().then(({data})=>cb(data.session))
      const {data:{subscription}}=sb.auth.onAuthStateChange((_e,s)=>cb(s))
      return()=>subscription.unsubscribe()
    },
    async signUp({email,password,full_name,role}){const {data,error}=await sb.auth.signUp({email,password,options:{data:{full_name,role}}});return {session:data?.session,error:error?.message}},
    async signIn(email,password){const {error}=await sb.auth.signInWithPassword({email,password});return {error:error?.message}},
    signOut:()=>sb.auth.signOut(),
    async getRole(id){const {data}=await sb.from('profiles').select('role').eq('id',id).single();return data?.role},
    async categories(){const {data}=await sb.from('categories').select('id,name,slug').order('name');return data||[]},
    async search(f){
      let q=sb.from('worker_profiles').select('id,display_name,business_name,headline,photo_url,services,bio,skills,experience_years,starting_price,state,lga,town,street_address,categories(name)').eq('is_active',true)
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
      const {error}=await sb.from('worker_profiles').upsert({...w,id,updated_at:new Date().toISOString()})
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
      const {data}=await sb.from('worker_profiles').select('id,display_name,business_name,headline,photo_url,services,bio,skills,experience_years,starting_price,state,lga,town,street_address,categories(name)').in('id',ids).eq('is_active',true)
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

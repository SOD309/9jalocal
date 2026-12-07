// Demo backend: saved in this browser (localStorage). Login lasts per tab, so two tabs can be two different users.
const K='9ja-local-demo-v2'
const CATS=[['building-plumbing-electrical','Building, Plumbing & Electrical'],['repairs-cleaning-maintenance','Repairs, Cleaning & Maintenance'],['fashion-beauty','Tailoring, Fashion & Beauty'],['driving-logistics','Driving, Delivery & Logistics'],['digital-tech','Digital Services & Tech'],['tutoring-training','Tutoring & Training']].map(([slug,name])=>({id:slug,slug,name}))
const hash=s=>{let h=5381;for(const c of s)h=((h<<5)+h+c.charCodeAt(0))>>>0;return String(h)}
let db={users:[],workers:[],contacts:{},messages:[],favs:{},reads:{},wallets:{},conns:[],tx:[],pay:[],reports:[]}
try{Object.assign(db,JSON.parse(localStorage.getItem(K)||'{}'))}catch{}
let sid=null
try{sid=sessionStorage.getItem(K+'-s')}catch{}
const save=()=>{try{localStorage.setItem(K,JSON.stringify(db));return true}catch{return false}}
const setSid=v=>{sid=v;try{v?sessionStorage.setItem(K+'-s',v):sessionStorage.removeItem(K+'-s')}catch{}}
if(typeof window!=='undefined')window.addEventListener('storage',e=>{if(e.key===K&&e.newValue){try{Object.assign(db,JSON.parse(e.newValue))}catch{}}})
const DAY=864e5,COST=150,MIN=200
const userOf=id=>db.users.find(u=>u.id===id)
const access=id=>{const u=userOf(id);if(!u)return false;if(!u.accessUntil)u.accessUntil=new Date(Date.now()+7*DAY).toISOString();return u.accessUntil>new Date().toISOString()}
const isAdmin=()=>userOf(sid)?.role==='admin'
const hasConn=(c,w)=>db.conns.some(x=>x.customerId===c&&x.workerId===w)
const listeners=new Set()
const sess=()=>{const u=db.users.find(x=>x.id===sid);return u?{user:{id:u.id,email:u.email,user_metadata:{full_name:u.full_name}}}:null}
const emit=()=>listeners.forEach(f=>f(sess()))
export default {
  mode:'local',
  onAuth(cb){listeners.add(cb);cb(sess());return()=>listeners.delete(cb)},
  async signUp({email,password,full_name,role}){
    email=email.trim().toLowerCase()
    if(db.users.some(u=>u.email===email))return {error:'That email already has an account. Log in instead.'}
    const u={id:crypto.randomUUID(),email,pw:hash(password),full_name,role:role==='worker'?'worker':'customer',accessUntil:new Date(Date.now()+7*DAY).toISOString()}
    db.users.push(u);setSid(u.id);save();emit();return {session:sess()}
  },
  async signIn(email,password){
    if(import.meta.env?.DEV&&email.trim().toLowerCase()==='admin@demo.local'&&password==='admin123'&&!db.users.some(u=>u.email==='admin@demo.local')){db.users.push({id:crypto.randomUUID(),email:'admin@demo.local',pw:hash('admin123'),full_name:'Demo Admin',role:'admin'});save()}
    const u=db.users.find(x=>x.email===email.trim().toLowerCase())
    if(!u||u.pw!==hash(password))return {error:'Email or password is incorrect.'}
    setSid(u.id);emit();return {}
  },
  async signOut(){setSid(null);emit()},
  async getRole(id){return db.users.find(u=>u.id===id)?.role},
  async categories(){return CATS},
  async search(f){
    const t=f.town.trim().toLowerCase()
    const rows=db.workers.filter(w=>w.is_active&&access(w.id)&&(!f.cat||w.category_id===f.cat)&&(!f.state||w.state===f.state)&&(!f.lga||w.lga===f.lga)&&(!t||(w.town||'').toLowerCase().includes(t)))
      .slice(0,50).map(w=>({...w,categories:{name:CATS.find(c=>c.id===w.category_id)?.name}}))
    return {rows}
  },
  async contacts(ids){return Object.fromEntries(ids.filter(i=>db.contacts[i]&&(i===sid||hasConn(sid,i))).map(i=>[i,db.contacts[i]]))},
  async getMyWorker(id){const w=db.workers.find(x=>x.id===id);return w&&{...w,whatsapp_number:db.contacts[id]||''}},
  async saveWorker(id,{whatsapp_number,...w}){
    const i=db.workers.findIndex(x=>x.id===id),row={...w,id}
    if(i>=0)db.workers[i]=row;else db.workers.push(row)
    db.contacts[id]=whatsapp_number||'';return save()?{}:{error:'Browser storage is full. Try a smaller photo.'}
  },
  async send({workerId,customerId,workerName,customerName,senderId,body}){
    body=(body||'').trim().slice(0,2000)
    if(!body)return {error:'Message is empty.'}
    if(workerId===customerId||![workerId,customerId].includes(senderId))return {error:'Not allowed.'}
    if(!hasConn(customerId,workerId))return {error:'Connect with this worker first.'}
    db.messages.push({id:crypto.randomUUID(),workerId,customerId,workerName,customerName,senderId,body,at:new Date().toISOString()});save();return {}
  },
  async inbox(me){
    const m=new Map()
    for(const x of db.messages){
      if(x.workerId!==me&&x.customerId!==me)continue
      const k=x.workerId+'|'+x.customerId,p=m.get(k)
      const un=(p?.unread||0)+(x.senderId!==me&&x.at>(db.reads[me+'|'+k]||'')?1:0)
      m.set(k,{workerId:x.workerId,customerId:x.customerId,workerName:x.workerName,customerName:x.customerName,last:x.body,at:x.at,unread:un})
    }
    return [...m.values()].sort((a,b)=>b.at.localeCompare(a.at))
  },
  async thread(w,c,me){
    const k=w+'|'+c,other=me===w?c:w,seen=db.reads[other+'|'+k]||'',mine=db.reads[me+'|'+k]||''
    return db.messages.filter(x=>x.workerId===w&&x.customerId===c).map(x=>({...x,read:x.senderId===me&&x.at<=seen,fresh:!!me&&x.senderId!==me&&x.at>mine}))
  },
  async markRead(me,w,c){db.reads[me+'|'+w+'|'+c]=new Date().toISOString();save();return {}},
  async wallet(){return {balance:db.wallets[sid]||0}},
  async connections(){return db.conns.filter(x=>x.customerId===sid).map(x=>x.workerId)},
  async connect(workerId){
    if(!sid)return {error:'LOGIN_REQUIRED'}
    if(sid===workerId)return {error:'SELF'}
    if(hasConn(sid,workerId))return {ok:true,already:true,balance:db.wallets[sid]||0}
    const w=db.workers.find(x=>x.id===workerId)
    if(!w||!w.is_active||!access(workerId))return {error:'WORKER_UNAVAILABLE'}
    if((db.wallets[sid]||0)<COST)return {error:'INSUFFICIENT_COINS'}
    db.wallets[sid]-=COST;db.conns.push({customerId:sid,workerId,at:new Date().toISOString()})
    db.tx.push({id:crypto.randomUUID(),userId:sid,amount:-COST,type:'connect',note:'Connected with '+(w.business_name||w.display_name),at:new Date().toISOString()})
    save();return {ok:true,balance:db.wallets[sid]}
  },
  async transactions(){return db.tx.filter(x=>x.userId===sid).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,50)},
  async buyCoins(coins){
    coins=Math.floor(Number(coins))
    if(!(coins>=MIN))return {error:'The minimum purchase is '+MIN+' coins.'}
    db.wallets[sid]=(db.wallets[sid]||0)+coins
    db.tx.push({id:crypto.randomUUID(),userId:sid,amount:coins,type:'purchase',note:'Bought '+coins+' coins (demo, no real payment)',at:new Date().toISOString()})
    db.pay.push({id:crypto.randomUUID(),at:new Date().toISOString(),userId:sid,email:userOf(sid)?.email,kind:'coins',coins,naira:coins,status:'success'})
    save();return {done:true}
  },
  async subscription(){
    const u=userOf(sid);if(!u)return null;access(sid)
    const left=Math.ceil((new Date(u.accessUntil)-Date.now())/DAY)
    return {accessUntil:u.accessUntil,daysLeft:Math.max(0,left),status:left<=0?'expired':u.paid?'active':'trial'}
  },
  async paySubscription(){
    const u=userOf(sid);if(!u)return {error:'LOGIN_REQUIRED'}
    access(sid);const base=Math.max(Date.now(),new Date(u.accessUntil).getTime())
    u.accessUntil=new Date(base+30*DAY).toISOString();u.paid=true
    db.pay.push({id:crypto.randomUUID(),at:new Date().toISOString(),userId:sid,email:u.email,kind:'subscription',coins:0,naira:500,status:'success'})
    save();return {done:true}
  },
  async verifyPayment(){return {ok:false}},
  async report(workerId,reason,details){db.reports.push({id:crypto.randomUUID(),workerId,reporterId:sid,reason,details,at:new Date().toISOString(),status:'open'});save();return {}},
  async adminData(){
    if(!isAdmin())return null
    const workers=db.workers.map(w=>{const u=userOf(w.id)||{};access(w.id);return {id:w.id,name:w.business_name||w.display_name,email:u.email,category:CATS.find(c=>c.id===w.category_id)?.name||'',loc:[w.town,w.lga,w.state].filter(Boolean).join(', '),active:!!w.is_active,verified:!!w.is_verified,accessUntil:u.accessUntil,paid:!!u.paid}})
    const customers=db.users.filter(u=>u.role==='customer').map(u=>({id:u.id,name:u.full_name,email:u.email,at:null,balance:db.wallets[u.id]||0}))
    const payments=[...db.pay].sort((a,b)=>b.at.localeCompare(a.at))
    const reports=db.reports.map(r=>({id:r.id,at:r.at,workerId:r.workerId,workerName:db.workers.find(w=>w.id===r.workerId)?.display_name||'Removed profile',reporter:userOf(r.reporterId)?.email||'',reason:r.reason,details:r.details,status:r.status})).sort((a,b)=>b.at.localeCompare(a.at))
    return {workers,customers,payments,reports,connections:db.conns.length}
  },
  async adminSetWorker(id,o){if(!isAdmin())return {error:'Admins only.'};const w=db.workers.find(x=>x.id===id);if(!w)return {error:'Not found.'};if('active' in o)w.is_active=o.active;if('verified' in o)w.is_verified=o.verified;save();return {}},
  async adminDeleteWorker(id){if(!isAdmin())return {error:'Admins only.'};return this.deleteWorker(id)},
  async adminCoins(uid,amount,note){
    if(!isAdmin())return {error:'Admins only.'}
    const cur=db.wallets[uid]||0;if(!amount)return {error:'Enter an amount.'};if(cur+amount<0)return {error:'Balance cannot go below zero.'}
    db.wallets[uid]=cur+amount;db.tx.push({id:crypto.randomUUID(),userId:uid,amount,type:'adjustment',note:note||'Admin adjustment',at:new Date().toISOString()});save();return {}
  },
  async adminExtend(uid,days){if(!isAdmin())return {error:'Admins only.'};const u=userOf(uid);if(!u)return {error:'Not found.'};access(uid);u.accessUntil=new Date(Math.max(Date.now(),new Date(u.accessUntil).getTime())+days*DAY).toISOString();save();return {}},
  async adminResolve(id){if(!isAdmin())return {error:'Admins only.'};const r=db.reports.find(x=>x.id===id);if(r)r.status='resolved';save();return {}},
  async requestReset(email){
    const u=db.users.find(x=>x.email===email.trim().toLowerCase())
    if(!u)return {ok:true}
    const t=crypto.randomUUID();db.resets=db.resets||{};db.resets[t]=u.id;save();return {ok:true,demoToken:t}
  },
  async useResetToken(t){const id=db.resets?.[t];if(!id)return {error:'This link is not valid.'};delete db.resets[t];setSid(id);save();emit();return {ok:true}},
  async setNewPassword(pw){
    const u=userOf(sid);if(!u)return {error:'Your reset link has expired. Please request a new one.'}
    if(pw.length<6)return {error:'Use at least 6 characters.'}
    u.pw=hash(pw);save();return {}
  },
  async favorites(me){return db.favs[me]||[]},
  async toggleFav(me,id){const a=db.favs[me]||[];db.favs[me]=a.includes(id)?a.filter(x=>x!==id):[...a,id];save();return db.favs[me]},
  async workersByIds(ids){return db.workers.filter(w=>w.is_active&&access(w.id)&&ids.includes(w.id)).map(w=>({...w,categories:{name:CATS.find(c=>c.id===w.category_id)?.name}}))},
  async updateName(name){const u=db.users.find(x=>x.id===sid);if(!u||!name)return {error:'Enter your name.'};u.full_name=name;save();emit();return {}},
  async changePassword(cur,next){
    const u=db.users.find(x=>x.id===sid)
    if(!u||u.pw!==hash(cur))return {error:'Current password is incorrect.'}
    if(next.length<6)return {error:'New password must be at least 6 characters.'}
    u.pw=hash(next);save();return {}
  },
  async deleteWorker(id){db.workers=db.workers.filter(x=>x.id!==id);delete db.contacts[id];db.messages=db.messages.filter(x=>x.workerId!==id);save();return {}}
}

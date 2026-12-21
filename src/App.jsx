import {useEffect,useRef,useState} from 'react'
import {api,bootHash} from './api'
import Home from './Home'
import {LOC} from './data'
import ChatBot from './ChatBot'


const waNum=n=>n.replace(/\D/g,'').replace(/^0/,'234')
const grad=n=>{let h=0;for(const c of n)h=(h*31+c.charCodeAt(0))%360;return `linear-gradient(135deg,hsl(${h} 55% 36%),hsl(${(h+45)%360} 60% 50%))`}
const CONNECT_COST=150,COIN_MIN=200,SUB=500
const naira=p=>p?`From ₦${Number(p).toLocaleString()}`:'Ask for price'
function shrink(file,W=600){return new Promise((res,rej)=>{const r=new FileReader();r.onerror=rej;r.onload=()=>{const img=new Image();img.onerror=rej;img.onload=()=>{const sc=Math.min(1,W/img.width),c=document.createElement('canvas');c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);c.getContext('2d').drawImage(img,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.75))};img.src=r.result};r.readAsDataURL(file)})}
const nameOf=u=>u?.user_metadata?.full_name||u?.email||'User'

export default function App(){
  const [session,setSession]=useState(null)
  const [role,setRole]=useState(null)
  const [modal,setModal]=useState(null)
  const [cats,setCats]=useState([])
  const [want,setWant]=useState(false)
  const [chat,setChat]=useState(null)
  const [view,setView]=useState('home')
  const [toast,setToast]=useState('')
  const [recovery,setRecovery]=useState(()=>/type=recovery/.test(bootHash))
  const [payRef]=useState(()=>{const p=new URLSearchParams(window.location.search);return p.get('reference')||p.get('trxref')})
  const verified=useRef(false)
  useEffect(()=>{
    if(!payRef||!session||verified.current)return
    verified.current=true
    api.verifyPayment(payRef).then(r=>{setToast(r.ok?'Payment confirmed. Thank you!':(r.error||'We could not confirm that payment yet.'));if(r.kind==='subscription')setView('dash');setVer(v=>v+1);window.history.replaceState({},'',window.location.pathname)})
  },[payRef,session])
  useEffect(()=>{if(/error_code=|[#&]error=/.test(bootHash)){setToast(/expired|otp_expired/.test(bootHash)?'That link has expired or was already used. Please request a new one.':'That link is not valid. Please request a new one.');window.history.replaceState({},'',window.location.pathname)}},[])
  const [ver,setVer]=useState(0)
  const [f,setF]=useState({cat:'',state:'',lga:'',town:''})
  useEffect(()=>{api.categories().then(setCats)},[])
  useEffect(()=>api.onAuth(setSession,()=>setRecovery(true)),[])
  useEffect(()=>{
    if(!session){setRole(null);return}
    api.getRole(session.user.id).then(setRole)
  },[session])
  useEffect(()=>{if(want&&session&&role){if(role==='worker')setView('dash');setWant(false)}},[want,session,role])
  const startChat=w=>{
    if(!session)return setModal('login')
    setChat({workerId:w.id,customerId:session.user.id,workerName:w.business_name||w.display_name,customerName:nameOf(session.user)});setModal('chat')
  }
  const viewOnSite=w=>{setF({cat:w.category_id||'',state:w.state||'',lga:'',town:''});setView('home');setTimeout(()=>document.getElementById('results')?.scrollIntoView({behavior:'smooth'}),150)}
  const shell=session&&role==='customer'
  const wshell=session&&role==='worker'&&view==='dash'
  const ashell=session&&role==='admin'
  const offer=()=>!session?setModal('join-worker'):role==='worker'?setView('dash'):setModal('notworker')
  return <>
    {!shell&&!wshell&&!ashell&&<header><a className="logo" href="/" onClick={e=>{e.preventDefault();setView('home')}}>9ja<b>Local</b></a>
      <nav>{session?<>
        <span className="meta">{session.user.email}</span>
        <button onClick={()=>setModal('inbox')}>Messages</button>
        <button onClick={()=>setView('dash')}>{role==='worker'?'Dashboard':'My account'}</button>
        <button onClick={()=>{api.signOut();setView('home')}}>Log out</button></>
      :<><button onClick={()=>setModal('login')}>Log in</button><button onClick={()=>setModal('join-customer')}>Register to find workers</button><button className="p" onClick={()=>setModal('join-worker')}>Register as a worker</button></>}</nav></header>}
    {api.mode==='local'&&<div className="demo">Demo mode: data is saved in this browser only. Connect Supabase later to go live.</div>}
    {toast&&<div className="demo toast" role="status" onClick={()=>setToast('')}>{toast}</div>}
    {ashell?<AdminApp user={session.user} logout={()=>{api.signOut();setView('home')}}/>:shell?<CustomerApp user={session.user} cats={cats} ver={ver} onMessage={startChat} openThread={t=>{setChat(t);setModal('chat')}} logout={()=>{api.signOut();setView('home')}}/>:view==='dash'&&session&&role?<Dashboard user={session.user} close={()=>setView('home')} setVer={setVer} viewOnSite={viewOnSite} logout={()=>{api.signOut();setView('home')}}/>:
    <Home cats={cats} setF={setF} openWorker={offer} openCustomer={()=>setModal('join-customer')} openLogin={()=>setModal('login')}><Search session={session} f={f} setF={setF} cats={cats} ver={ver} onMessage={startChat}/></Home>}
    {modal==='profile'&&session?<WorkerForm user={session.user} close={()=>setModal(null)} onSaved={()=>{setF({cat:'',state:'',lga:'',town:''});setVer(v=>v+1);setTimeout(()=>document.getElementById('results')?.scrollIntoView({behavior:'smooth'}),150)}}/>
      :modal==='inbox'&&session?<Inbox me={session.user.id} close={()=>setModal(null)} open={t=>{setChat(t);setModal('chat')}}/>
      :modal==='chat'&&chat&&session?<Chat t={chat} me={session.user.id} close={()=>setModal(null)} back={()=>setModal(view==='dash'||shell?null:'inbox')}/>
      :modal==='notworker'?<Modal close={()=>setModal(null)}><h2 style={{margin:0}}>Worker account needed</h2><p>You are signed in with a customer account. Log out, then sign up with another email and choose “Offer my services”.</p><div className="act"><button onClick={()=>setModal(null)}>OK</button></div></Modal>
      :['login','forgot','join-worker','join-customer'].includes(modal)&&<Auth mode={modal} setMode={setModal} close={()=>setModal(null)} onDone={()=>setWant(true)} onRecovery={()=>setRecovery(true)}/>}
       {recovery&&session&&<ResetPassword onDone={()=>setRecovery(false)} cancel={()=>{api.signOut();setRecovery(false);setView('home')}}/>}
            <ChatBot/>
  </>
}

function MenuBtn(){
  const ref=useRef(null)
  useEffect(()=>{
    const side=ref.current.closest('.cs-side')
    const shut=e=>{if(e.target.closest('nav button'))side.classList.remove('show')}
    side.addEventListener('click',shut)
    return()=>side.removeEventListener('click',shut)
  },[])
  return <button ref={ref} type="button" className="menubtn" onClick={()=>ref.current.closest('.cs-side').classList.toggle('show')}>☰ Menu</button>
}

function Modal({children,close}){return <div className="back" onClick={close}><div className="modal" onClick={e=>e.stopPropagation()}>{children}</div></div>}
const Opts=({list,all})=><>{all&&<option value="">{all}</option>}{list.map(x=><option key={x.id||x} value={x.id||x}>{x.name||x}</option>)}</>

function Search({session,f,setF,cats,ver,onMessage}){
  const [open,setOpen]=useState(null),[rows,setRows]=useState([]),[contacts,setContacts]=useState({}),[busy,setBusy]=useState(true),[err,setErr]=useState('')
  const set=(k,v)=>setF(p=>({...p,[k]:v,...(k==='state'?{lga:''}:{})}))
  useEffect(()=>{
    setBusy(true)
    api.search(f).then(({rows,error})=>{setErr(error||'');setRows(rows);setBusy(false)})
  },[f,ver])
  useEffect(()=>{ // contact numbers are only readable when signed in (enforced by RLS)
    if(!session||!rows.length){setContacts({});return}
    api.contacts(rows.map(r=>r.id)).then(setContacts)
  },[session,rows])
  const wa=n=>n.replace(/\D/g,'').replace(/^0/,'234')
  return <>
    <div className="panel grid">
      <div><label>Service</label><select value={f.cat} onChange={e=>set('cat',e.target.value)}><Opts list={cats} all="Any service"/></select></div>
      <div><label>State</label><select value={f.state} onChange={e=>set('state',e.target.value)}><Opts list={Object.keys(LOC)} all="Any state"/></select></div>
      <div><label>LGA</label><select value={f.lga} onChange={e=>set('lga',e.target.value)}><Opts list={LOC[f.state]||[]} all="Any LGA"/></select></div>
      <div><label>Town or area</label><input value={f.town} onChange={e=>set('town',e.target.value)} placeholder="e.g. Sabon Gari"/></div>
    </div>
    <div className="res gridc">
      {err&&<p className="err">{err}</p>}
      {!busy&&!rows.length&&<div className="empty"><b>No workers match this search yet.</b><br/>Try a wider location or another service.</div>}
      {rows.map(w=>{const nm=w.business_name||w.display_name||'Worker';return <article className="fc" key={w.id}>
        <button className="fimg" onClick={()=>setOpen(w)} aria-label={`View ${nm}`}>{w.photo_url?<img src={w.photo_url} alt="" loading="lazy"/>:<span className="ph" style={{background:grad(nm)}}>{nm[0].toUpperCase()}</span>}</button>
        <div className="fb"><div className="fwho"><span className="av">{nm[0].toUpperCase()}</span><b>{nm}</b><span className="tag">New</span></div>
          <button className="ftitle" onClick={()=>setOpen(w)}>{w.headline||w.bio}</button>
          <div className="meta">{w.categories?.name} · {[w.town,w.lga].filter(Boolean).join(', ')}</div></div>
        <div className="ff">{w.id!==session?.user.id?<button className="p" onClick={()=>onMessage(w)}>Message</button>:<span className="meta">Your card</span>}<span className="price">{naira(w.starting_price)}</span></div></article>})}
    </div>
    {open&&<Detail w={open} session={session} contact={contacts[open.id]} onMessage={onMessage} close={()=>setOpen(null)}/>}</>
}

function Detail({w,session,contact,onMessage,close}){
  const nm=w.business_name||w.display_name
  return <Modal close={close}>
    {w.photo_url&&<img className="dimg" src={w.photo_url} alt=""/>}
    <h2 style={{margin:'10px 0 2px'}}>{nm}{w.is_verified&&<span className="vtick" title="Verified by 9ja Local">✓</span>}</h2>
    {w.headline&&<p style={{margin:0,fontWeight:600}}>{w.headline}</p>}
    <div className="meta" style={{margin:'6px 0'}}><span className="tag">{w.categories?.name}</span>{[w.town,w.lga,w.state].filter(Boolean).join(', ')}{w.street_address&&` · ${w.street_address}`}</div>
    <p>{w.bio}</p><div className="meta">{w.skills}{w.experience_years!=null&&w.experience_years!==''&&` · ${w.experience_years} yrs experience`}</div>
    {(w.services||[]).some(x=>x.is_active!==false)&&<div><h3 style={{margin:'8px 0 4px'}}>Services</h3>{w.services.filter(x=>x.is_active!==false).map(x=><div key={x.id} className="svr">{x.photo_url&&<img src={x.photo_url} alt=""/>}<div><b>{x.title}</b><div className="meta">{x.description}</div></div><span className="price">{x.price?'₦'+Number(x.price).toLocaleString()+'+':''}</span></div>)}</div>}
    <p className="price" style={{margin:'10px 0'}}>{naira(w.starting_price)}</p>
    {session&&w.id!==session.user.id&&<ReportBox w={w}/>}
    <div className="act">{w.id!==session?.user.id&&<button className="p" onClick={()=>{close();onMessage(w)}}>Message</button>}{contact&&<><a className="btn" href={`https://wa.me/${waNum(contact)}`} target="_blank" rel="noreferrer">WhatsApp</a><a className="btn" href={`tel:${contact}`}>Call</a></>}<button onClick={close}>Close</button></div></Modal>
}

function Auth({mode,setMode,close,onDone,onRecovery}){
  const join=mode.startsWith('join'),role=mode==='join-worker'?'worker':'customer'
  const [v,setV]=useState({email:'',password:'',full_name:''}),[msg,setMsg]=useState(''),[err,setErr]=useState('')
  const on=k=>e=>setV({...v,[k]:e.target.value})
  if(mode==='forgot')return <Forgot setMode={setMode} close={close} onRecovery={onRecovery}/>
  async function go(e){
    e.preventDefault();setErr('');setMsg('')
    if(join){
      const {session,error}=await api.signUp({...v,role})
      if(error)return setErr(error)
      if(!session)return setMsg('Account created. Check your email to confirm it, then log in.')
    }else{
      const {error}=await api.signIn(v.email,v.password)
      if(error)return setErr(error)
    }
    onDone?.();close()
  }
  const link=(m,t)=><a href="#" onClick={e=>{e.preventDefault();setMode(m)}}>{t}</a>
  return <Modal close={close}><form onSubmit={go}>
    <h2 style={{margin:0}}>{mode==='login'?'Log in':role==='worker'?'Register as a worker':'Register to find workers'}</h2>
    {join&&<p className="meta" style={{margin:'4px 0 0'}}>{role==='worker'?'Create your profile so customers can find and message you.':'Search for workers and message them directly.'}</p>}
    {join&&<><label>Full name</label><input required value={v.full_name} onChange={on('full_name')}/></>}
    <label>Email</label><input type="email" required value={v.email} onChange={on('email')} autoComplete="email"/>
    <label>Password</label><input type="password" required minLength={6} value={v.password} onChange={on('password')} autoComplete={join?'new-password':'current-password'}/>
    {mode==='login'&&<p className="meta" style={{margin:'6px 0 0'}}>{link('forgot','Forgot your password?')}</p>}
    {err&&<p className="err">{err}</p>}{msg&&<p className="ok">{msg}</p>}
    <div className="act"><button className="p">{join?'Create account':'Log in'}</button></div>
    <p className="meta">{mode==='login'?<>New here? {link('join-worker','Register as a worker')} or {link('join-customer','register to find workers')}.</>:<>Already registered? {link('login','Log in')}.</>}</p>
  </form></Modal>
}

function WorkerForm({user,close,onSaved,page}){
  const [cats,setCats]=useState([]),[err,setErr]=useState(''),[saving,setSaving]=useState(false),[ok,setOk]=useState(false)
  const [d,setD]=useState({display_name:'',business_name:'',headline:'',photo_url:'',category_id:'',bio:'',skills:'',experience_years:'',starting_price:'',state:'',lga:'',town:'',street_address:'',whatsapp_number:'',is_active:true})
  useEffect(()=>{
    api.categories().then(setCats)
    api.getMyWorker(user.id).then(x=>x&&setD(p=>({...p,...x})))
  },[user.id])
  const on=k=>e=>setD({...d,[k]:e.target.type==='checkbox'?e.target.checked:e.target.value,...(k==='state'?{lga:''}:{})})
  async function save(e){
    e.preventDefault();setErr('');setSaving(true)
    const num=x=>x===''||x==null?null:Number(x)
    const {error}=await api.saveWorker(user.id,{...d,category_id:d.category_id||null,experience_years:num(d.experience_years),starting_price:num(d.starting_price)})
    setSaving(false)
    if(error)return setErr(error)
    onSaved?.();if(page)setOk(true);else close()
  }
  async function pick(e){const f=e.target.files[0];if(!f)return;try{const u=await shrink(f);setD(p=>({...p,photo_url:u}))}catch{setErr('Could not read that image.')}}
  const form=<form onSubmit={save}>
    <h2 style={{margin:0}}>Your worker profile</h2>
    <label>Your name (shown publicly)</label><input required value={d.display_name} onChange={on('display_name')}/>
    <label>Business name (optional)</label><input value={d.business_name||''} onChange={on('business_name')}/>
    <label>Headline (what you offer, for example “I will fix leaking pipes in Ibadan”)</label><input maxLength={80} value={d.headline||''} onChange={on('headline')}/>
    <label>Cover photo (shown on your card)</label>
    <div className="photo">{d.photo_url&&<img src={d.photo_url} alt="Cover preview"/>}<input type="file" accept="image/*" onChange={pick}/>{d.photo_url&&<button type="button" onClick={()=>setD({...d,photo_url:''})}>Remove photo</button>}</div>
    <label>Service</label><select required value={d.category_id||''} onChange={on('category_id')}><Opts list={cats} all="Select"/></select>
    <label>Describe your service</label><textarea required rows={3} value={d.bio||''} onChange={on('bio')}/>
    <label>Skills (comma separated)</label><input value={d.skills||''} onChange={on('skills')}/>
    <div className="grid"><div><label>Years of experience</label><input type="number" min="0" value={d.experience_years??''} onChange={on('experience_years')}/></div>
      <div><label>Starting price (₦)</label><input type="number" min="0" value={d.starting_price??''} onChange={on('starting_price')}/></div></div>
    <label>WhatsApp / phone (optional, visible to signed-in users only)</label><input type="tel" value={d.whatsapp_number||''} onChange={on('whatsapp_number')} placeholder="08012345678"/>
    <div className="grid"><div><label>State</label><select required value={d.state} onChange={on('state')}><Opts list={Object.keys(LOC)} all="Select"/></select></div>
      <div><label>LGA</label><select required value={d.lga} onChange={on('lga')}><Opts list={LOC[d.state]||[]} all="Select"/></select></div></div>
    <div className="grid"><div><label>Town or community</label><input required value={d.town||''} onChange={on('town')}/></div>
      <div><label>Street or area (optional)</label><input value={d.street_address||''} onChange={on('street_address')}/></div></div>
    <label style={{display:'flex',gap:8,alignItems:'center'}}><input type="checkbox" style={{width:'auto'}} checked={d.is_active} onChange={on('is_active')}/> Show my profile in search</label>
    {err&&<p className="err">{err}</p>}
    {ok&&<p className="ok">Profile saved.</p>}
    <div className="act"><button className="p" disabled={saving}>{saving?'Saving…':'Save profile'}</button><button type="button" onClick={close}>Close</button></div>
  </form>
  return page?form:<Modal close={close}>{form}</Modal>
}

function Chat({t,me,close,back}){
  const [msgs,setMsgs]=useState([]),[text,setText]=useState(''),[err,setErr]=useState('')
  const box=useRef(null)
  const other=me===t.workerId?t.customerName:t.workerName
  const load=()=>api.thread(t.workerId,t.customerId).then(setMsgs)
  useEffect(()=>{load();const i=setInterval(load,3000);return()=>clearInterval(i)},[t.workerId,t.customerId])
  useEffect(()=>{if(box.current)box.current.scrollTop=box.current.scrollHeight},[msgs.length])
  async function send(e){
    e.preventDefault();const body=text.trim();if(!body)return
    setText('');setErr('')
    const {error}=await api.send({...t,senderId:me,body})
    if(error){setErr(error);setText(body)}else load()
  }
  return <Modal close={close}><div className="chat">
    <div className="chead"><button onClick={back} aria-label="Back to messages">←</button><b>{other||'Chat'}</b></div>
    <div className="cmsgs" ref={box}>{!msgs.length&&<p className="meta">No messages yet. Say hello.</p>}
      {msgs.map(m=><div key={m.id} className={'msg'+(m.senderId===me?' me':'')}>{m.body}<small>{new Date(m.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</small></div>)}</div>
    {err&&<p className="err">{err}</p>}
    <form className="cform" onSubmit={send}><input value={text} onChange={e=>setText(e.target.value)} placeholder="Type a message" maxLength={2000} autoFocus/><button className="p">Send</button></form>
  </div></Modal>
}

function Inbox({me,close,open,inline}){
  const [list,setList]=useState(null)
  useEffect(()=>{const l=()=>api.inbox(me).then(setList);l();const i=setInterval(l,4000);return()=>clearInterval(i)},[me])
  const body=<>
    {!inline&&<h2 style={{margin:0}}>Messages</h2>}
    {list&&!list.length&&<p className="meta">No conversations yet. Customers can message you from your card, and you can message workers from the search results.</p>}
    <div className="inbox">{(list||[]).map(t=><button key={t.workerId+t.customerId} className="thr" onClick={()=>open(t)}><b>{me===t.workerId?t.customerName:t.workerName}</b><span>{t.last}</span></button>)}</div>
    {!inline&&<div className="act"><button onClick={close}>Close</button></div>}</>
  return inline?<div>{body}</div>:<Modal close={close}>{body}</Modal>
}

const FIELDS=['headline','photo_url','display_name','category_id','bio','skills','experience_years','starting_price','town','street_address','whatsapp_number']
const WNAV=[['overview','Dashboard','🏠'],['profile','My Profile','👤'],['services','My Services','🧰'],['orders','Orders & Requests','📋'],['messages','Messages','💬'],['reviews','Reviews & Ratings','⭐'],['earnings','Earnings','👛'],['plan','Subscription','👑'],['settings','Settings','⚙️'],['help','Help & Support','❓']]
const WSOON={orders:['Orders & Requests','Customers sending you job requests, and you accepting them, is coming soon. For now, customers reach you through Messages.'],reviews:['Reviews & Ratings','Verified customer reviews are coming soon, so every rating will come from a real customer.'],earnings:['Earnings','Payments are not part of this version. You and your customer agree on price and payment directly.']}

function SvcCard({s,onEdit,onFlip,onDel}){
  const on=s.is_active!==false
  return <article className="svc"><div className="simg">{s.photo_url?<img src={s.photo_url} alt="" loading="lazy"/>:<span className="ph" style={{background:grad(s.title)}}>{s.title[0].toUpperCase()}</span>}</div>
    <div className="sbody"><b>{s.title}</b><div className="srow"><span className="price">{s.price?'₦'+Number(s.price).toLocaleString()+'+':'Ask for price'}</span>
      <span className={'badge'+(on?'':' off')} style={{margin:0}}>{on?'Active':'Hidden'}</span>
      <details className="kebab"><summary aria-label="Service actions">⋮</summary><div><button onClick={onEdit}>Edit</button><button onClick={onFlip}>{on?'Hide':'Show'}</button><button onClick={onDel}>Delete</button></div></details></div></div></article>
}

function SvcForm({s,onSave,close}){
  const [d,setD]=useState({id:crypto.randomUUID(),title:'',description:'',price:'',photo_url:'',is_active:true,...s}),[err,setErr]=useState('')
  const on=k=>e=>setD({...d,[k]:e.target.type==='checkbox'?e.target.checked:e.target.value})
  async function pick(e){const f=e.target.files[0];if(!f)return;try{const u=await shrink(f,480);setD(p=>({...p,photo_url:u}))}catch{setErr('Could not read that image.')}}
  function submit(e){e.preventDefault();if(!d.title.trim())return setErr('Give the service a title.');onSave({...d,title:d.title.trim(),price:d.price===''?'':Number(d.price)})}
  return <Modal close={close}><form onSubmit={submit}><h2 style={{margin:0}}>{s.id?'Edit service':'Add new service'}</h2>
    <label>Service title (for example, Fan installation)</label><input required maxLength={60} value={d.title} onChange={on('title')}/>
    <label>Description</label><textarea rows={3} maxLength={300} value={d.description} onChange={on('description')}/>
    <label>Starting price (₦)</label><input type="number" min="0" value={d.price} onChange={on('price')}/>
    <label>Photo</label><div className="photo">{d.photo_url&&<img src={d.photo_url} alt="Service preview"/>}<input type="file" accept="image/*" onChange={pick}/>{d.photo_url&&<button type="button" onClick={()=>setD({...d,photo_url:''})}>Remove photo</button>}</div>
    <label style={{display:'flex',gap:8,alignItems:'center',color:'var(--ink)'}}><input type="checkbox" style={{width:'auto'}} checked={d.is_active!==false} onChange={on('is_active')}/> Show this service to customers</label>
    {err&&<p className="err">{err}</p>}<div className="act"><button className="p">Save service</button><button type="button" onClick={close}>Cancel</button></div></form></Modal>
}

function Dashboard({user,close,setVer,viewOnSite,logout}){
  const [tab,setTab]=useState('overview'),[w,setW]=useState(undefined),[n,setN]=useState(0),[dn,setDn]=useState(0),[th,setTh]=useState([])
  const [active,setActive]=useState(null),[svcQ,setSvcQ]=useState(''),[menu,setMenu]=useState(false),[edit,setEdit]=useState(null),[sub,setSub]=useState(null)
  useEffect(()=>{api.getMyWorker(user.id).then(x=>setW(x||null))},[user.id,n])
  useEffect(()=>{api.subscription().then(setSub)},[user.id,n])
  useEffect(()=>{const l=()=>api.inbox(user.id).then(setTh);l();const i=setInterval(l,5000);return()=>clearInterval(i)},[user.id])
  const have=k=>w&&w[k]!==''&&w[k]!=null
  const pct=w?Math.round(FIELDS.filter(have).length/FIELDS.length*100):0
  const nm=w?.business_name||w?.display_name||nameOf(user)
  const first=(nameOf(user)||'').split(' ')[0]
  const svcs=w?.services||[]
  const live=!!w?.is_active&&sub?.status!=='expired'
  const other=t=>t.workerId===user.id?t.customerName:t.workerName
  const go=t=>{setTab(t);setMenu(false);window.scrollTo(0,0)}
  async function toggle(){await api.saveWorker(user.id,{...w,is_active:!w.is_active});setVer(v=>v+1);setN(x=>x+1)}
  async function del(){
    if(!window.confirm('Delete your worker profile? Customers will no longer find you, and your conversations are removed. This cannot be undone.'))return
    await api.deleteWorker(user.id);setVer(v=>v+1);setW(null);setDn(x=>x+1);setN(x=>x+1);setTab('overview')
  }
  async function saveSvcs(list){const r=await api.saveWorker(user.id,{...w,services:list});if(r?.error)return window.alert(r.error);setVer(v=>v+1);setN(x=>x+1)}
  const upsert=async s=>{await saveSvcs(svcs.some(x=>x.id===s.id)?svcs.map(x=>x.id===s.id?s:x):[...svcs,s]);setEdit(null)}
  const flip=id=>saveSvcs(svcs.map(x=>x.id===id?{...x,is_active:x.is_active===false}:x))
  const removeSvc=id=>{if(window.confirm('Delete this service?'))saveSvcs(svcs.filter(x=>x.id!==id))}
  const addSvc=()=>!w?go('profile'):svcs.length>=8?window.alert('You can list up to 8 services.'):setEdit({})
  const cards=list=>list.map(s=><SvcCard key={s.id} s={s} onEdit={()=>setEdit(s)} onFlip={()=>flip(s.id)} onDel={()=>removeSvc(s.id)}/>)
  const q=svcQ.trim().toLowerCase(),fs=svcs.filter(s=>!q||(s.title+' '+(s.description||'')).toLowerCase().includes(q))
  const avatar=w?.photo_url?<img className="bigav" src={w.photo_url} alt=""/>:<span className="bigav ph" style={{background:grad(nm)}}>{nm[0].toUpperCase()}</span>
  const ctaTxt=pct<100?'Finish your profile →':'Add a service →',cta=()=>pct<100?go('profile'):addSvc()
  return <div className="cs">
    <aside className="cs-side">
      <a className="logo" href="/" onClick={e=>{e.preventDefault();go('overview')}}>9ja<b>Local</b></a><div className="meta" style={{marginTop:-4}}>…Get it done locally</div>
            <MenuBtn/>
      <nav aria-label="Worker menu">{WNAV.map(([k,l,ic])=><button key={k} className={tab===k?'on':''} onClick={()=>go(k)}><span aria-hidden="true">{ic}</span>{l}{k==='messages'&&unread(th)>0&&<em>{unread(th)}</em>}{WSOON[k]&&<small>Soon</small>}</button>)}</nav>
      <div className="promo"><b>Grow your business on 9ja Local</b><span>Get more clients, earn more!</span><button className="gold" onClick={cta}>{ctaTxt}</button></div>
      <div className="who"><div><small>Need help?</small><b>Help &amp; Support</b></div><button onClick={()=>go('help')}>Open</button></div>
      <button className="back2" onClick={close}>← Back to site</button>
    </aside>
    <div className="cs-main">
      <div className="cs-top">
        <form className="topsearch" onSubmit={e=>{e.preventDefault();go('services')}}><span aria-hidden="true">🔍</span><input aria-label="Search your services" placeholder="Search your services…" value={svcQ} onChange={e=>setSvcQ(e.target.value)}/></form>
        <button className="bell" onClick={()=>go('messages')} aria-label="Messages">🔔{unread(th)>0&&<em>{unread(th)}</em>}</button>
        <div className="acct"><button className="miniav" onClick={()=>setMenu(v=>!v)} aria-label="Account menu" aria-expanded={menu}>{first[0]?.toUpperCase()}</button>
          {menu&&<div className="amenu"><b>{nameOf(user)}</b><span className="meta">Worker</span><button onClick={()=>go('settings')}>Settings</button><button onClick={logout}>Log out</button></div>}</div>
      </div>
      {tab==='overview'&&(w===undefined?null:!w?
        <div className="panel"><h2 style={{margin:'0 0 6px'}}>Welcome, {first}</h2><p className="meta" style={{marginTop:0}}>Create your worker profile so customers can find and message you.</p><button className="p" onClick={()=>go('profile')}>Create my profile</button></div>
      :<>
        {sub&&sub.status!=='active'&&<div className={'panel banner'+(sub.status==='expired'?' bad':'')}><div><b>{sub.status==='expired'?'Your profile is hidden from customers':`Free trial: ${sub.daysLeft} day${sub.daysLeft===1?'':'s'} left`}</b><div className="meta">{sub.status==='expired'?'Subscribe to appear in search again.':`Then ₦${SUB} per month keeps you visible to customers.`}</div></div><button className="p" onClick={()=>go('plan')}>Subscribe ₦{SUB}/month</button></div>}
        <div className="panel prof">{avatar}
          <div style={{flex:1,minWidth:180}}><h2 style={{margin:0}}>{nm}</h2><div>{w.headline}</div>
            <div className="meta">📍 {[w.town,w.lga,w.state].filter(Boolean).join(', ')} &nbsp;|&nbsp; ⭐ No reviews yet</div>
            <span className={'badge'+(live?'':' off')}>● {live?'Active':'Hidden'}</span></div>
          <div className="vis2"><b>Your profile is {live?'visible':'hidden'}</b><span className="meta">{live?'Customers can find you in search results':sub?.status==='expired'?'Your subscription has ended':'Customers cannot find you right now'}</span>
            <div className="act"><button onClick={()=>viewOnSite(w)}>View profile →</button><button onClick={toggle}>{w.is_active?'Hide profile':'Show profile'}</button></div></div></div>
        <div className="stats">
          <div className="stat w s1"><span className="sic">💬</span><div><b>{th.length}</b><span>Conversations</span></div></div>
          <div className="stat w s2"><span className="sic">🧰</span><div><b>{svcs.length}</b><span>Services listed</span></div></div>
          <div className="stat w s3"><span className="sic">✅</span><div><b>{pct}%</b><span>Profile complete</span></div></div>
          <div className="stat w s4"><span className="sic">👁️</span><div><b>{live?'Visible':'Hidden'}</b><span>In search results</span></div></div></div>
        <div className="cols"><div style={{display:'grid',gap:14,minWidth:0}}>
          <div className="panel"><div className="row2"><h3 style={{margin:0}}>↗ Recent Messages</h3><button className="lnk" onClick={()=>go('messages')}>View All Messages →</button></div>
            {th.length?th.slice(0,4).map(t=><button key={t.workerId+t.customerId} className="rmrow" onClick={()=>{setActive(t);go('messages')}}><Av name={other(t)} size={42}/><div className="mtxt"><b>{other(t)}</b><div className="meta" style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{t.last}</div></div><span className="meta">{listTime(t.at)}</span><span className={'pill2'+(t.unread?' new':'')}>{t.unread?'New':'Read'}</span><span aria-hidden="true">›</span></button>)
              :<p className="meta">No messages yet. Customers will message you from your card.</p>}</div>
          <div className="panel"><div className="row2"><h3 style={{margin:0}}>🧰 Your Services ({svcs.length})</h3><button className="lnk" onClick={()=>go('services')}>Manage Services →</button></div>
            {svcs.length?<div className="svgrid">{cards(svcs.slice(0,3))}</div>:<div className="empty" style={{marginTop:10}}>You have not added any services yet.<br/><button className="p" style={{marginTop:8}} onClick={addSvc}>Add your first service</button></div>}</div>
        </div>
        <aside className="rcol">
          <div className="promo2"><b>{pct<100?`Your profile is ${pct}% complete`:'Your profile is complete!'}</b><span>{pct<100?'Complete profiles get more visibility and more messages.':'Keep your services up to date to stay visible.'}</span><button className="gold" onClick={cta}>{ctaTxt}</button></div>
          <div className="panel"><h3 style={{margin:'0 0 8px'}}>Your card</h3>
            <div className="fc mini"><div className="fimg">{w.photo_url?<img src={w.photo_url} alt=""/>:<span className="ph" style={{background:grad(nm)}}>{nm[0].toUpperCase()}</span>}</div>
              <div className="fb"><b>{nm}</b><div className="ftitle">{w.headline||w.bio}</div></div><div className="ff"><span className="meta">{w.town}</span><span className="price">{naira(w.starting_price)}</span></div></div></div>
          <div className="panel"><h3 style={{margin:'0 0 8px'}}>⚡ Quick Actions</h3><div className="qa"><button onClick={addSvc}>➕ Add New Service</button><button onClick={()=>go('profile')}>✏️ Update Profile</button><button onClick={()=>go('messages')}>💬 View Messages</button><button onClick={()=>go('settings')}>⚙️ Account Settings</button></div></div>
        </aside></div>
      </>)}
      {tab==='profile'&&<>
        <div className="panel"><WorkerForm key={dn} page user={user} close={()=>go('overview')} onSaved={()=>{setVer(v=>v+1);setN(x=>x+1)}}/></div>
        {w&&<div className="panel danger"><h3 style={{margin:'0 0 6px'}}>Delete worker profile</h3><p className="meta" style={{marginTop:0}}>Removes your public profile, services and messages. Your login stays, so you can create a new profile later.</p><button onClick={del}>Delete my profile</button></div>}</>}
      {tab==='services'&&(w===undefined?null:!w
        ?<div className="panel"><h2 style={{margin:'0 0 6px'}}>My Services</h2><p className="meta" style={{marginTop:0}}>Create your worker profile first, then add the services you offer.</p><button className="p" onClick={()=>go('profile')}>Create my profile</button></div>
        :<div className="panel"><div className="row2"><h2 style={{margin:0}}>My Services ({svcs.length})</h2><button className="p" onClick={addSvc}>+ Add New Service</button></div>
          {q&&<p className="meta">Showing results for “{svcQ}”. <button className="lnk" onClick={()=>setSvcQ('')}>Clear</button></p>}
          {fs.length?<div className="svgrid">{cards(fs)}</div>:<div className="empty" style={{marginTop:10}}>{svcs.length?'No services match your search.':'No services yet. Add what you offer, with a photo and a starting price, so customers can see it.'}</div>}</div>)}
      {tab==='messages'&&<MessagesPane me={user.id} active={active} setActive={setActive}/>}
      {tab==='settings'&&<Account user={user}/>}
      {tab==='plan'&&<Subscription sub={sub} onChange={()=>setN(x=>x+1)}/>}
      {WSOON[tab]&&<div className="panel"><h2 style={{margin:'0 0 6px'}}>{WSOON[tab][0]}</h2><p className="meta" style={{marginTop:0}}>{WSOON[tab][1]}</p><button className="p" onClick={()=>go('overview')}>Back to dashboard</button></div>}
      {tab==='help'&&<div className="panel"><h2 style={{margin:'0 0 8px'}}>Help &amp; Support</h2>
        <h3>How do customers find me?</h3><p className="meta">They search by service and location, or browse worker cards. Keep your profile complete, with a photo, headline and services, to stand out.</p>
        <h3>Why can customers not see me?</h3><p className="meta">Check that your profile is set to Active on the Dashboard.</p>
        <h3>Who handles payment?</h3><p className="meta">You and the customer agree on price and payment directly. 9ja Local does not hold money.</p></div>}
    </div>
    {edit&&<SvcForm s={edit} onSave={upsert} close={()=>setEdit(null)}/>}
  </div>
}

function Account({user}){
  const [name,setName]=useState(nameOf(user)),[cur,setCur]=useState(''),[nw,setNw]=useState('')
  const [m1,setM1]=useState(''),[e1,setE1]=useState(''),[m2,setM2]=useState(''),[e2,setE2]=useState('')
  async function saveName(e){e.preventDefault();setM1('');setE1('');const {error}=await api.updateName(name.trim());error?setE1(error):setM1('Name updated.')}
  async function savePw(e){e.preventDefault();setM2('');setE2('');const {error}=await api.changePassword(cur,nw);if(error)return setE2(error);setCur('');setNw('');setM2('Password changed.')}
  return <div style={{display:'grid',gap:14}}>
    <form className="panel" onSubmit={saveName}><h3 style={{margin:0}}>Your details</h3>
      <label>Email</label><input value={user.email} disabled/>
      <label>Full name</label><input required value={name} onChange={e=>setName(e.target.value)}/>
      {e1&&<p className="err">{e1}</p>}{m1&&<p className="ok">{m1}</p>}<div className="act"><button className="p">Save name</button></div></form>
    <form className="panel" onSubmit={savePw}><h3 style={{margin:0}}>Change password</h3>
      <label>Current password</label><input type="password" required value={cur} onChange={e=>setCur(e.target.value)} autoComplete="current-password"/>
      <label>New password (6+ characters)</label><input type="password" required minLength={6} value={nw} onChange={e=>setNw(e.target.value)} autoComplete="new-password"/>
      {e2&&<p className="err">{e2}</p>}{m2&&<p className="ok">{m2}</p>}<div className="act"><button className="p">Change password</button></div></form>
  </div>
}

function useWorkers(load,deps,session,ck){
  const [rows,setRows]=useState([]),[contacts,setContacts]=useState({}),[busy,setBusy]=useState(true),[err,setErr]=useState('')
  useEffect(()=>{setBusy(true);load().then(({rows,error})=>{setErr(error||'');setRows(rows||[]);setBusy(false)})},deps)
  useEffect(()=>{if(!session||!rows.length){setContacts({});return}api.contacts(rows.map(r=>r.id)).then(setContacts)},[session,rows,ck])
  return {rows,contacts,busy,err}
}
const STEM={plumbers:'plumb',electricians:'electric',carpenters:'carpent',painters:'paint',builders:'build',cleaners:'clean',drivers:'driv','it & tech':'tech'}
const POP=[['Plumbers','🚰'],['Electricians','⚡'],['Carpenters','🔨'],['Painters','🖌️'],['Builders','🏗️'],['AC Repair','❄️'],['Cleaners','🧹'],['Drivers','🚗'],['IT & Tech','💻']]
function refine(rows,kw,sort){
  const k=(STEM[kw.trim().toLowerCase()]||kw.trim()).toLowerCase()
  let r=k?rows.filter(w=>[w.business_name,w.display_name,w.headline,w.bio,w.skills,w.categories?.name].join(' ').toLowerCase().includes(k)):[...rows]
  const nm=w=>w.business_name||w.display_name||''
  if(sort==='low')r.sort((a,b)=>(a.starting_price||1e12)-(b.starting_price||1e12))
  if(sort==='high')r.sort((a,b)=>(b.starting_price||0)-(a.starting_price||0))
  if(sort==='az')r.sort((a,b)=>nm(a).localeCompare(nm(b)))
  return r
}
function WCard({w,contact,fav,onFav,onOpen,onMessage,connected,onConnect}){
  const nm=w.business_name||w.display_name||'Worker'
  return <article className="wc">
    <button className="wimg" onClick={()=>onOpen(w)} aria-label={`View ${nm}`}>{w.photo_url?<img src={w.photo_url} alt="" loading="lazy"/>:<span className="ph" style={{background:grad(nm)}}>{nm[0].toUpperCase()}</span>}</button>
    <div className="wb"><h3>{nm}{w.is_verified&&<span className="vtick" title="Verified by 9ja Local">✓</span>}</h3><div className="wocc">{w.headline||w.categories?.name}</div>
      <div className="meta">📍 {[w.town,w.lga].filter(Boolean).join(', ')}</div>
      <div className="wprice">{naira(w.starting_price)}</div><p className="wdesc">{w.bio}</p></div>
    <div className="wact">
      {!connected?<button className="btn wa" onClick={()=>onConnect(w)}>Connect · {CONNECT_COST} coins</button>:contact?<a className="btn wa" href={`https://wa.me/${waNum(contact)}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>:<button className="btn wa" onClick={()=>onMessage(w)}>Message</button>}
      {connected&&contact&&<button className="ib" onClick={()=>onMessage(w)} aria-label="Message in app" title="Message in app">💬</button>}
      <button className={'ib'+(fav?' on':'')} onClick={()=>onFav(w.id)} aria-label={fav?'Remove from favorites':'Save to favorites'} aria-pressed={fav}>{fav?'♥':'♡'}</button></div>
  </article>
}
const NAV=[['home','Home','🏠'],['find','Find Workers','🔍'],['requests','My Requests','📋'],['messages','Messages','💬'],['favs','My Favorites','♡'],['wallet','My Wallet','👛'],['settings','Settings','⚙️'],['help','Help & Support','❓']]
const SOON={requests:['My Requests','Posting a service request and getting replies from workers is coming soon. For now, search for a worker and message them directly.']}
function CustomerApp({user,cats,ver,onMessage,openThread,logout}){
  const [view,setView]=useState('home'),[f,setF]=useState({cat:'',state:'',lga:'',town:''}),[kw,setKw]=useState(''),[sort,setSort]=useState('best')
  const [favs,setFavs]=useState([]),[open,setOpen]=useState(null),[th,setTh]=useState([]),[bal,setBal]=useState(0),[conn,setConn]=useState([]),[pending,setPending]=useState(null)
  const set=(k,v)=>setF(p=>({...p,[k]:v,...(k==='state'?{lga:''}:{})}))
  useEffect(()=>{api.favorites(user.id).then(setFavs)},[user.id])
  const refreshMoney=()=>{api.wallet().then(w=>setBal(w.balance));api.connections().then(setConn)}
  useEffect(refreshMoney,[user.id,ver])
  useEffect(()=>{const l=()=>api.inbox(user.id).then(setTh);l();const i=setInterval(l,5000);return()=>clearInterval(i)},[user.id])
  const all=useWorkers(()=>api.search(f),[f,ver],user,conn.join(','))
  const fv=useWorkers(()=>api.workersByIds(favs).then(rows=>({rows})),[favs.join(',')],user,conn.join(','))
  const list=refine(all.rows,kw,sort),favList=refine(fv.rows,'',sort)
  const go=v=>{setView(v);window.scrollTo(0,0)}
  const [active,setActive]=useState(null)
  const openChat=w=>{setActive({workerId:w.id,customerId:user.id,workerName:w.business_name||w.display_name,customerName:nameOf(user)});go('messages')}
  const msg=w=>conn.includes(w.id)?openChat(w):setPending(w)
  const toggleFav=async id=>setFavs(await api.toggleFav(user.id,id))
  const contacts={...all.contacts,...fv.contacts}
  const grid=(rows,busy,empty)=><div className="wgrid">{!busy&&!rows.length&&<div className="empty">{empty}</div>}{rows.map(w=><WCard key={w.id} w={w} contact={contacts[w.id]} fav={favs.includes(w.id)} onFav={toggleFav} onOpen={setOpen} onMessage={msg} connected={conn.includes(w.id)} onConnect={setPending}/>)}</div>
  const sortSel=<select aria-label="Sort workers" className="sortsel" value={sort} onChange={e=>setSort(e.target.value)}><option value="best">Sort by: Best Match</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="az">Name: A to Z</option></select>
  const first=(nameOf(user)||'').split(' ')[0]
  const svcSel=<select aria-label="Service" value={f.cat} onChange={e=>set('cat',e.target.value)}><option value="">Select Service</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
  const stSel=<select aria-label="State" value={f.state} onChange={e=>set('state',e.target.value)}><option value="">Any state</option>{Object.keys(LOC).map(x=><option key={x}>{x}</option>)}</select>
  const lgSel=<select aria-label="LGA" value={f.lga} onChange={e=>set('lga',e.target.value)}><option value="">Any LGA</option>{(LOC[f.state]||[]).map(x=><option key={x}>{x}</option>)}</select>
  return <div className="cs">
    <aside className="cs-side">
      <a className="logo" href="/" onClick={e=>{e.preventDefault();go('home')}}>9ja<b>Local</b></a><div className="meta" style={{marginTop:-4}}>…Get it done locally</div>
            <MenuBtn/>
      <nav aria-label="Customer menu">{NAV.map(([k,l,ic])=><button key={k} className={view===k?'on':''} onClick={()=>go(k)}><span aria-hidden="true">{ic}</span>{l}{k==='messages'&&unread(th)>0&&<em>{unread(th)}</em>}{SOON[k]&&<small>Soon</small>}</button>)}</nav>
      <div className="promo"><b>Need a trusted worker near you?</b><span>9ja Local got you!</span><button className="gold" onClick={()=>go('find')}>Find a Worker →</button></div>
      <div className="who"><span className="miniav">{first[0]?.toUpperCase()}</span><div><small>Welcome back,</small><b>{first}</b><span className="badge">Customer</span></div><button onClick={logout}>Log out</button></div>
    </aside>
    <div className="cs-main">
      <div className="cs-top">
        <form className="topsearch" onSubmit={e=>{e.preventDefault();go('find')}}><span aria-hidden="true">🔍</span><input aria-label="Search services" placeholder="Search for services (e.g. Plumber, Electrician)…" value={kw} onChange={e=>setKw(e.target.value)}/>{stSel}</form>
        <button className="coinchip" onClick={()=>go('wallet')} aria-label="My coins">🪙 {bal}</button>
        <button className="bell" onClick={()=>go('messages')} aria-label="Messages">🔔{unread(th)>0&&<em>{unread(th)}</em>}</button>
        <button className="miniav" onClick={()=>go('settings')} aria-label="My account">{first[0]?.toUpperCase()}</button>
      </div>
      {view==='home'&&<>
        <section className="hero2"><div><h1>Find Skilled Workers <span>Near You</span> <b>in Nigeria</b></h1><p>Quality services. Trusted professionals. 100% Local.</p>
          <form className="pill" onSubmit={e=>{e.preventDefault();go('find')}}>{svcSel}{stSel}{lgSel}<button className="p">🔍 Search</button></form></div>
          <div className="tag2"><i>9ja Local</i><b>Support Local</b><b>Grow Nigeria</b></div>
          <svg className="sky" viewBox="0 0 600 110" aria-hidden="true"><path d="M0 110V70h30v-20h26v30h22V40h30v50h20V60h28v50zM330 110V50h18V30h20v30h18v50zM440 110V80h26V55h22v30h30V65h26v45z"/><path d="M250 110V20M250 20l-70 90M250 20l70 90M250 20l-35 90M250 20l35 90" stroke="currentColor" fill="none"/></svg></section>
        <section className="pop"><div className="row2"><h2>▦ Popular Services</h2><button className="lnk" onClick={()=>go('find')}>View All Services →</button></div>
          <div className="tiles">{POP.map(([l,ic])=><button key={l} onClick={()=>{setKw(l);go('find')}}><span aria-hidden="true">{ic}</span>{l}</button>)}<button onClick={()=>go('find')}><span aria-hidden="true">⋯</span>More</button></div></section>
        <div className="cols"><section><div className="row2"><h2>👥 Available Workers ({list.length}{list.length>=50?'+':''})</h2>{sortSel}</div>
          {grid(list.slice(0,6),all.busy,'No workers have registered in this area yet.')}
          {list.length>6&&<button className="more" onClick={()=>go('find')}>View all workers →</button>}</section>
          <aside className="rcol"><div className="why"><h3>Why Choose 9ja Local?</h3><ul><li>Real worker profiles</li><li>Chat directly with workers</li><li>Local to your area</li><li>Pay only when you connect</li></ul></div>
            <div className="promo2"><b>Get more done with 9ja Local!</b><span>Find skilled workers in your area and message them directly.</span><button className="gold" onClick={()=>go('find')}>Find Workers →</button></div></aside></div></>}
      {view==='find'&&<section><h2 style={{margin:'0 0 10px'}}>Find Workers</h2>
        <div className="panel grid">{svcSel}{stSel}{lgSel}<input aria-label="Town or area" placeholder="Town or area" value={f.town} onChange={e=>set('town',e.target.value)}/></div>
        <div className="row2" style={{marginTop:14}}><h2>Available Workers ({list.length})</h2>{sortSel}</div>
        {all.err&&<p className="err">{all.err}</p>}{grid(list,all.busy,'No workers match this search yet. Try a wider location or another service.')}</section>}
      {view==='favs'&&<section><h2 style={{margin:'0 0 10px'}}>My Favorites ({favList.length})</h2>{grid(favList,fv.busy,'You have not saved any workers yet. Tap the heart on a worker card to save them here.')}</section>}
      {view==='messages'&&<MessagesPane me={user.id} active={active} setActive={setActive} onNew={()=>go('find')}/>}
      {view==='settings'&&<Account user={user}/>}
      {view==='wallet'&&<Wallet bal={bal} onChange={refreshMoney}/>}
      {SOON[view]&&<div className="panel"><h2 style={{margin:'0 0 6px'}}>{SOON[view][0]}</h2><p className="meta" style={{marginTop:0}}>{SOON[view][1]}</p><button className="p" onClick={()=>go('find')}>Find workers</button></div>}
      {view==='help'&&<div className="panel"><h2 style={{margin:'0 0 8px'}}>Help &amp; Support</h2>
        <h3>How do I contact a worker?</h3><p className="meta">Tap Connect on a worker card. It costs 150 coins, once per worker. After that you can chat in the app and see their WhatsApp number if they added one.</p>
        <h3>Who handles payment?</h3><p className="meta">You and the worker agree on price and payment for the job directly. 9ja Local only charges coins to connect, and does not hold your job payment.</p>
        <h3>A profile looks fake or abusive</h3><p className="meta">Reporting is coming soon. For now, stop contact and do not send money.</p></div>}
    </div>
    {pending&&<ConnectModal w={pending} bal={bal} close={()=>setPending(null)} onDone={w=>{setPending(null);refreshMoney();openChat(w)}} goBuy={()=>{setPending(null);go('wallet')}}/>}
    {open&&<Detail w={open} session={{user}} contact={contacts[open.id]} onMessage={msg} close={()=>setOpen(null)}/>}
  </div>
}

const unread=a=>a.reduce((n,t)=>n+(t.unread||0),0)
const EMO=['👍','🙏','😊','👌','🙌','✅','😂','❤️']
const sameDay=(a,b)=>a.toDateString()===b.toDateString()
const dayLabel=iso=>{const d=new Date(iso),full=d.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'});return sameDay(d,new Date())?`Today, ${full}`:sameDay(d,new Date(Date.now()-864e5))?`Yesterday, ${full}`:d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric',year:'numeric'})}
const listTime=iso=>{if(!iso)return '';const d=new Date(iso);return sameDay(d,new Date())?d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):sameDay(d,new Date(Date.now()-864e5))?'Yesterday':d.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})}
const Av=({name,size})=><span className="mav" style={{background:grad(name||'?'),width:size,height:size,fontSize:size/2.4}}>{(name||'?')[0].toUpperCase()}</span>

function MessagesPane({me,active,setActive,onNew}){
  const [list,setList]=useState([]),[q,setQ]=useState(''),[msgs,setMsgs]=useState([]),[text,setText]=useState(''),[err,setErr]=useState(''),[emo,setEmo]=useState(false)
  const box=useRef(null)
  const key=t=>t.workerId+'|'+t.customerId
  const other=t=>me===t.workerId?t.customerName:t.workerName
  const refresh=()=>api.inbox(me).then(setList)
  useEffect(()=>{refresh();const i=setInterval(refresh,4000);return()=>clearInterval(i)},[me])
  const ak=active?key(active):''
  const load=()=>{if(!active)return;api.thread(active.workerId,active.customerId,me).then(m=>{setMsgs(m);if(m.some(x=>x.fresh))api.markRead(me,active.workerId,active.customerId).then(refresh)})}
  useEffect(()=>{setMsgs([]);setText('');setErr('');setEmo(false);load();if(!active)return;const i=setInterval(load,3000);return()=>clearInterval(i)},[ak])
  useEffect(()=>{if(box.current)box.current.scrollTop=box.current.scrollHeight},[msgs.length,ak])
  const rows=[...list];if(active&&!rows.some(t=>key(t)===ak))rows.unshift({...active,last:'',at:'',unread:0})
  const shown=rows.filter(t=>(other(t)||'').toLowerCase().includes(q.trim().toLowerCase()))
  async function send(e){
    e.preventDefault();const body=text.trim();if(!body)return
    setText('');setErr('');setEmo(false)
    const {error}=await api.send({...active,senderId:me,body})
    if(error){setErr(error);setText(body)}else{load();refresh()}
  }
  let lastDay=''
  return <div className={'mp'+(active?' open':'')}>
    <div className="mlist">
      <div className="mhead"><h2>Messages ({rows.length})</h2>{onNew&&<button className="mnew" onClick={onNew}>✎ New Message</button>}</div>
      <div className="msearch"><span aria-hidden="true">🔍</span><input aria-label="Search conversations" placeholder="Search conversations…" value={q} onChange={e=>setQ(e.target.value)}/></div>
      <div className="mrows">{!shown.length&&<p className="meta" style={{padding:'0 16px'}}>{rows.length?'No matches.':'No conversations yet.'}</p>}
        {shown.map(t=><button key={key(t)} className={'mrow'+(key(t)===ak?' on':'')} onClick={()=>setActive(t)}><Av name={other(t)} size={48}/>
          <div className="mtxt"><div className="mtop"><b>{other(t)}</b><span>{listTime(t.at)}</span></div><div className="mbot"><span>{t.last||'Say hello 👋'}</span>{t.unread>0&&<em>{t.unread}</em>}</div></div></button>)}</div>
    </div>
    {active?<div className="mchat">
      <div className="mchead"><button className="mback" onClick={()=>setActive(null)} aria-label="Back to conversations">←</button><Av name={other(active)} size={46}/><div><b>{other(active)}</b><div className="meta">{me===active.workerId?'Customer':'Worker'}</div></div></div>
      <div className="mmsgs" ref={box}>
        {!msgs.length&&<p className="meta" style={{textAlign:'center'}}>No messages yet. Say hello.</p>}
        {msgs.map(m=>{const d=dayLabel(m.at),head=d!==lastDay;lastDay=d;const mine=m.senderId===me
          return <div key={m.id}>{head&&<div className="mday"><span>{d}</span></div>}
            <div className={'mb '+(mine?'me':'them')}>{!mine&&<Av name={other(active)} size={34}/>}
              <div className="bub">{m.body}<small>{new Date(m.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}{mine&&<i className={m.read?'rd':''}>{m.read?' ✓✓':' ✓'}</i>}</small></div></div></div>})}
      </div>
      {err&&<p className="err" style={{margin:'0 16px'}}>{err}</p>}
      {emo&&<div className="emo">{EMO.map(x=><button type="button" key={x} onClick={()=>setText(t=>t+x)}>{x}</button>)}</div>}
      <form className="mform" onSubmit={send}><button type="button" className="mem" onClick={()=>setEmo(v=>!v)} aria-label="Emoji">😊</button>
        <input value={text} onChange={e=>setText(e.target.value)} placeholder="Type a message…" maxLength={2000} aria-label="Message"/><button className="msend" aria-label="Send">➤</button></form>
    </div>:<div className="mchat mempty"><div><div style={{fontSize:44}}>💬</div><b>Select a conversation</b><p className="meta">{onNew?'Or tap New Message to find a worker to chat with.':'Choose a customer on the left to reply.'}</p></div></div>}
  </div>
}

function Wallet({bal,onChange}){
  const [coins,setCoins]=useState(COIN_MIN),[tx,setTx]=useState([]),[busy,setBusy]=useState(false),[err,setErr]=useState('')
  const load=()=>api.transactions().then(setTx)
  useEffect(()=>{load()},[bal])
  const n=Math.floor(Number(coins))||0
  async function pay(e){
    e.preventDefault();setErr('')
    if(!(n>=COIN_MIN))return setErr(`The minimum purchase is ${COIN_MIN} coins.`)
    setBusy(true);const r=await api.buyCoins(n);setBusy(false)
    if(r.error)return setErr(r.error)
    if(r.done){onChange();load()}
  }
  return <div style={{display:'grid',gap:14}}>
    <div className="panel"><span className="meta">Your balance</span><h2 style={{margin:'4px 0'}}>🪙 {bal} coins</h2><span className="meta">1 coin = ₦1. Connecting with a worker costs {CONNECT_COST} coins, once per worker.</span></div>
    <form className="panel" onSubmit={pay}><h3 style={{margin:0}}>Buy coins</h3>
      <div className="act" style={{marginTop:8}}>{[200,500,1000,2000].map(x=><button type="button" key={x} className={n===x?'p':''} onClick={()=>setCoins(x)}>{x}</button>)}</div>
      <label>Number of coins (minimum {COIN_MIN})</label><input type="number" min={COIN_MIN} step="1" value={coins} onChange={e=>setCoins(e.target.value)}/>
      <p>You pay <b>₦{n.toLocaleString()}</b></p>
      {err&&<p className="err">{err}</p>}
      <button className="p" disabled={busy}>{busy?'Please wait…':api.mode==='local'?`Add ${n} coins (demo)`:`Pay ₦${n.toLocaleString()} with Paystack`}</button>
      {api.mode==='local'&&<p className="meta">Demo mode: no real money is charged.</p>}</form>
    <div className="panel"><h3 style={{margin:'0 0 6px'}}>History</h3>
      {tx.length?tx.map(t=><div key={t.id} className="txr"><span>{t.note} <span className="meta">{new Date(t.at).toLocaleDateString()}</span></span><b className={t.amount>0?'ok':''}>{t.amount>0?'+':''}{t.amount}</b></div>):<p className="meta">No transactions yet.</p>}</div>
  </div>
}

function ConnectModal({w,bal,close,onDone,goBuy}){
  const [busy,setBusy]=useState(false),[err,setErr]=useState('')
  const nm=w.business_name||w.display_name,short=Math.max(0,CONNECT_COST-bal)
  async function go(){
    setBusy(true);setErr('');const r=await api.connect(w.id);setBusy(false)
    if(r.error)return setErr(r.error==='INSUFFICIENT_COINS'?'You do not have enough coins.':r.error==='WORKER_UNAVAILABLE'?'This worker is not available right now.':'Could not connect. Please try again.')
    onDone(w)
  }
  return <Modal close={close}><h2 style={{margin:0}}>Connect with {nm}</h2>
    <p>Pay <b>{CONNECT_COST} coins</b> once to chat with this worker and see their WhatsApp number. You are not charged again for this worker.</p>
    <p className="meta">Your balance: 🪙 {bal} coins</p>
    {err&&<p className="err">{err}</p>}
    {short>0?<><p className="err">You need {short} more coin{short===1?'':'s'}.</p><div className="act"><button className="p" onClick={goBuy}>Buy coins</button><button onClick={close}>Cancel</button></div></>
      :<div className="act"><button className="p" disabled={busy} onClick={go}>{busy?'Connecting…':`Connect for ${CONNECT_COST} coins`}</button><button onClick={close}>Cancel</button></div>}</Modal>
}

function Subscription({sub,onChange}){
  const [busy,setBusy]=useState(false),[err,setErr]=useState('')
  if(!sub)return null
  async function pay(){setErr('');setBusy(true);const r=await api.paySubscription();setBusy(false);if(r.error)return setErr(r.error);if(r.done)onChange()}
  const until=new Date(sub.accessUntil).toLocaleDateString([],{day:'numeric',month:'short',year:'numeric'})
  return <div className="panel"><h2 style={{margin:'0 0 6px'}}>Subscription</h2>
    <p style={{margin:'0 0 4px'}}><b>{sub.status==='trial'?`Free trial: ${sub.daysLeft} day${sub.daysLeft===1?'':'s'} left`:sub.status==='active'?'Active':'Expired'}</b></p>
    <p className="meta" style={{marginTop:0}}>{sub.status==='expired'?'Your profile is hidden from customers.':`Your profile stays visible until ${until}.`}</p>
    <ul className="todo"><li>₦{SUB} per month (30 days)</li><li>Visible in search and on worker cards</li><li>Customers connect with you and message you</li></ul>
    {err&&<p className="err">{err}</p>}
    <button className="p" disabled={busy} onClick={pay}>{busy?'Please wait…':api.mode==='local'?`Add 30 days (demo, ₦${SUB})`:`Pay ₦${SUB} with Paystack`}</button>
    {api.mode==='local'&&<p className="meta">Demo mode: no real money is charged.</p>}</div>
}

function ReportBox({w}){
  const [open,setOpen]=useState(false),[reason,setReason]=useState('Fake profile'),[details,setDetails]=useState(''),[done,setDone]=useState(false),[err,setErr]=useState('')
  async function send(e){e.preventDefault();setErr('');const r=await api.report(w.id,reason,details.trim());if(r?.error)return setErr(r.error);setDone(true)}
  if(done)return <p className="meta">Thank you. We will review this report.</p>
  if(!open)return <button className="lnk" onClick={()=>setOpen(true)}>🚩 Report this profile</button>
  return <form onSubmit={send} style={{marginTop:8}}><label>Why are you reporting this profile?</label>
    <select value={reason} onChange={e=>setReason(e.target.value)}>{['Fake profile','Scam or asking for money','Abusive behaviour','Wrong or misleading information','Other'].map(x=><option key={x}>{x}</option>)}</select>
    <label>Details (optional)</label><textarea rows={2} maxLength={500} value={details} onChange={e=>setDetails(e.target.value)}/>
    {err&&<p className="err">{err}</p>}<div className="act"><button className="p">Send report</button><button type="button" onClick={()=>setOpen(false)}>Cancel</button></div></form>
}

const ANAV=[['overview','Overview','📊'],['workers','Workers','🧰'],['customers','Customers','👥'],['payments','Payments','💳'],['reports','Reports','🚩']]
const money=n=>'₦'+Number(n||0).toLocaleString()
const dt=iso=>iso?new Date(iso).toLocaleDateString([],{day:'numeric',month:'short',year:'numeric'}):'-'
const wStatus=w=>{const left=Math.ceil((new Date(w.accessUntil)-Date.now())/864e5);return left<=0?'Expired':w.paid?'Subscribed':`Trial · ${left}d`}

function CoinsModal({c,onSave,close}){
  const [dir,setDir]=useState('add'),[amt,setAmt]=useState(''),[note,setNote]=useState('')
  return <Modal close={close}><form onSubmit={e=>{e.preventDefault();const n=Math.floor(Number(amt));if(n>0)onSave(dir==='add'?n:-n,note.trim())}}>
    <h2 style={{margin:0}}>Adjust coins</h2><p className="meta" style={{margin:'4px 0 0'}}>{c.name} · {c.email} · balance {c.balance}</p>
    <label>Action</label><select value={dir} onChange={e=>setDir(e.target.value)}><option value="add">Add coins</option><option value="remove">Remove coins</option></select>
    <label>Coins</label><input type="number" min="1" required value={amt} onChange={e=>setAmt(e.target.value)}/>
    <label>Reason (saved in the history)</label><input required maxLength={120} value={note} onChange={e=>setNote(e.target.value)} placeholder="e.g. Refund for failed connection"/>
    <div className="act"><button className="p">Save</button><button type="button" onClick={close}>Cancel</button></div></form></Modal>
}

function AdminApp({user,logout}){
  const [tab,setTab]=useState('overview'),[d,setD]=useState(null),[q,setQ]=useState(''),[coin,setCoin]=useState(null),[err,setErr]=useState(''),[loadErr,setLoadErr]=useState('')
  const load=()=>api.adminData()
    .then(r=>{
      if(r&&r.workers&&r.customers&&r.payments&&r.reports){setD(r);setLoadErr('')}
      else{console.log('adminData returned:',r);setLoadErr('The server returned incomplete data.')}
    })
    .catch(e=>{console.error('adminData failed:',e);setLoadErr(e?.message||String(e))})
  useEffect(()=>{load();const i=setInterval(load,15000);return()=>clearInterval(i)},[])
  const run=async fn=>{setErr('');const r=await fn();if(r?.error)setErr(r.error);load()}
  const ok=d?.payments.filter(p=>p.status==='success')||[]
  const open=d?.reports.filter(r=>r.status==='open')||[]
  const st=d?d.workers.map(wStatus):[]
  const match=x=>!q.trim()||[x.name,x.email,x.category,x.loc].join(' ').toLowerCase().includes(q.trim().toLowerCase())
  const go=t=>{setTab(t);setQ('');setErr('')}
  const delW=w=>{if(window.confirm(`Delete ${w.name}? This removes the profile, services and messages. It cannot be undone.`))run(()=>api.adminDeleteWorker(w.id))}
  return <div className="cs adm">
    <aside className="cs-side"><a className="logo" href="/" onClick={e=>{e.preventDefault();go('overview')}}>9ja<b>Local</b></a><div className="meta" style={{marginTop:-4}}>Admin</div>
           <MenuBtn/>
      <nav aria-label="Admin menu">{ANAV.map(([k,l,ic])=><button key={k} className={tab===k?'on':''} onClick={()=>go(k)}><span aria-hidden="true">{ic}</span>{l}{k==='reports'&&open.length>0&&<em>{open.length}</em>}</button>)}</nav>
      <div className="who"><div><small>Signed in as</small><b>{nameOf(user)}</b><span className="badge">Admin</span></div><button onClick={logout}>Log out</button></div></aside>
    <div className="cs-main">
      {!d?<p className={loadErr?'err':'meta'}>{loadErr?`Could not load admin data: ${loadErr}`:'Loading…'}</p>:<>
      {err&&<p className="err">{err}</p>}
      {tab==='overview'&&<><h2 style={{margin:0}}>Overview</h2><div className="stats">
        <div className="stat s1"><b>{d.workers.length}</b><span>Workers ({d.workers.filter(w=>w.active&&wStatus(w)!=='Expired').length} visible)</span></div>
        <div className="stat s2"><b>{d.customers.length}</b><span>Customers</span></div>
        <div className="stat s3"><b>{money(ok.reduce((a,p)=>a+p.naira,0))}</b><span>Total revenue</span></div>
        <div className="stat s4"><b>{ok.filter(p=>p.kind==='coins').reduce((a,p)=>a+p.coins,0)}</b><span>Coins sold</span></div>
        <div className="stat s1"><b>{d.connections}</b><span>Connections made</span></div>
        <div className="stat s2"><b>{st.filter(x=>x.startsWith('Trial')).length}</b><span>Workers on trial</span></div>
        <div className="stat s3"><b>{st.filter(x=>x==='Subscribed').length}</b><span>Subscribed workers</span></div>
        <div className="stat s4"><b>{open.length}</b><span>Open reports</span></div></div></>}
      {tab==='workers'&&<div className="panel"><div className="row2"><h2>Workers ({d.workers.filter(match).length})</h2><input className="sortsel" placeholder="Search name, email, place…" value={q} onChange={e=>setQ(e.target.value)}/></div>
        <div className="tbl"><table><thead><tr><th>Worker</th><th>Service and place</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {d.workers.filter(match).map(w=><tr key={w.id}><td><b>{w.name}{w.verified&&<span className="vtick">✓</span>}</b><div className="meta">{w.email}</div></td><td>{w.category}<div className="meta">{w.loc}</div></td>
            <td><span className={'badge'+(w.active&&wStatus(w)!=='Expired'?'':' off')}>{w.active?wStatus(w):'Hidden'}</span></td>
            <td><div className="act"><button onClick={()=>run(()=>api.adminSetWorker(w.id,{active:!w.active}))}>{w.active?'Hide':'Show'}</button><button onClick={()=>run(()=>api.adminSetWorker(w.id,{verified:!w.verified}))}>{w.verified?'Unverify':'Verify'}</button><button onClick={()=>run(()=>api.adminExtend(w.id,30))}>+30 days</button><button onClick={()=>delW(w)}>Delete</button></div></td></tr>)}
        </tbody></table>{!d.workers.length&&<p className="meta">No workers yet.</p>}</div></div>}
      {tab==='customers'&&<div className="panel"><div className="row2"><h2>Customers ({d.customers.filter(match).length})</h2><input className="sortsel" placeholder="Search name or email…" value={q} onChange={e=>setQ(e.target.value)}/></div>
        <div className="tbl"><table><thead><tr><th>Customer</th><th>Joined</th><th>Coins</th><th>Actions</th></tr></thead><tbody>
          {d.customers.filter(match).map(c=><tr key={c.id}><td><b>{c.name}</b><div className="meta">{c.email}</div></td><td>{dt(c.at)}</td><td>🪙 {c.balance}</td><td><div className="act"><button onClick={()=>setCoin(c)}>Adjust coins</button></div></td></tr>)}
        </tbody></table>{!d.customers.length&&<p className="meta">No customers yet.</p>}</div></div>}
      {tab==='payments'&&<div className="panel"><h2 style={{margin:'0 0 8px'}}>Payments ({d.payments.length})</h2>
        <div className="tbl"><table><thead><tr><th>Date</th><th>User</th><th>For</th><th>Amount</th><th>Status</th></tr></thead><tbody>
          {d.payments.map(p=><tr key={p.id}><td>{dt(p.at)}</td><td>{p.email}</td><td>{p.kind==='coins'?`${p.coins} coins`:'Worker subscription'}</td><td>{money(p.naira)}</td><td><span className={'badge'+(p.status==='success'?'':' off')}>{p.status}</span></td></tr>)}
        </tbody></table>{!d.payments.length&&<p className="meta">No payments yet.</p>}</div></div>}
      {tab==='reports'&&<div className="panel"><h2 style={{margin:'0 0 8px'}}>Reports ({open.length} open)</h2>
        <div className="tbl"><table><thead><tr><th>Date</th><th>Worker</th><th>Reason</th><th>Reported by</th><th>Actions</th></tr></thead><tbody>
          {d.reports.map(r=><tr key={r.id}><td>{dt(r.at)}</td><td><b>{r.workerName}</b></td><td>{r.reason}<div className="meta">{r.details}</div></td><td>{r.reporter}</td>
            <td>{r.status==='open'?<div className="act"><button onClick={()=>run(async()=>{const a=await api.adminSetWorker(r.workerId,{active:false});return a.error?a:api.adminResolve(r.id)})}>Hide worker and resolve</button><button onClick={()=>run(()=>api.adminResolve(r.id))}>Resolve</button></div>:<span className="badge off">Resolved</span>}</td></tr>)}
        </tbody></table>{!d.reports.length&&<p className="meta">No reports yet.</p>}</div></div>}
      </>}
    </div>
    {coin&&<CoinsModal c={coin} close={()=>setCoin(null)} onSave={async(a,n)=>{await run(()=>api.adminCoins(coin.id,a,n));setCoin(null)}}/>}
  </div>
}

function Forgot({setMode,close,onRecovery}){
  const [email,setEmail]=useState(''),[busy,setBusy]=useState(false),[err,setErr]=useState(''),[sent,setSent]=useState(false),[token,setToken]=useState(null)
  async function go(e){e.preventDefault();setErr('');setBusy(true);const r=await api.requestReset(email);setBusy(false);if(r.error)return setErr(r.error);setToken(r.demoToken||null);setSent(true)}
  async function openDemo(){const r=await api.useResetToken(token);if(r.ok){close();onRecovery()}}
  return <Modal close={close}>{sent?<>
    <h2 style={{margin:0}}>Check your email</h2>
    <p>If an account exists for <b>{email}</b>, we have sent a link to reset your password. The link works once and expires after a short time. Check your spam folder if you do not see it.</p>
    {token&&<div className="panel"><p className="meta" style={{marginTop:0}}>Demo mode: no email is sent. Use this button instead.</p><button className="p" onClick={openDemo}>Open reset link (demo)</button></div>}
    <div className="act"><button onClick={()=>setMode('login')}>Back to log in</button></div></>
  :<form onSubmit={go}><h2 style={{margin:0}}>Forgot your password?</h2>
    <p className="meta" style={{margin:'4px 0 0'}}>Enter the email you registered with. We will send you a link to confirm it is yours, then you can choose a new password.</p>
    <label>Email</label><input type="email" required value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/>
    {err&&<p className="err">{err}</p>}
    <div className="act"><button className="p" disabled={busy}>{busy?'Sending…':'Send reset link'}</button><button type="button" onClick={()=>setMode('login')}>Back to log in</button></div></form>}</Modal>
}

function ResetPassword({onDone,cancel}){
  const [pw,setPw]=useState(''),[pw2,setPw2]=useState(''),[err,setErr]=useState(''),[ok,setOk]=useState(false),[busy,setBusy]=useState(false)
  async function go(e){
    e.preventDefault();setErr('')
    if(pw.length<6)return setErr('Use at least 6 characters.')
    if(pw!==pw2)return setErr('The two passwords do not match.')
    setBusy(true);const r=await api.setNewPassword(pw);setBusy(false)
    if(r.error)return setErr(r.error)
    setOk(true)
  }
  return <Modal close={()=>{}}>{ok?<><h2 style={{margin:0}}>Password changed</h2><p>Your password has been updated and you are logged in.</p><div className="act"><button className="p" onClick={onDone}>Continue</button></div></>
  :<form onSubmit={go}><h2 style={{margin:0}}>Set a new password</h2><p className="meta" style={{margin:'4px 0 0'}}>Your email is confirmed. Choose a new password for your account.</p>
    <label>New password</label><input type="password" required minLength={6} value={pw} onChange={e=>setPw(e.target.value)} autoComplete="new-password"/>
    <label>Confirm new password</label><input type="password" required minLength={6} value={pw2} onChange={e=>setPw2(e.target.value)} autoComplete="new-password"/>
    {err&&<p className="err">{err}</p>}
    <div className="act"><button className="p" disabled={busy}>{busy?'Saving…':'Save new password'}</button><button type="button" onClick={cancel}>Cancel</button></div></form>}</Modal>
}
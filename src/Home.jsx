import {useState} from 'react'
import {LOC} from './data'
const EX={'building-plumbing-electrical':'Plumbers, electricians, carpenters, painters','repairs-cleaning-maintenance':'Repairs, cleaners, installers, handymen','fashion-beauty':'Tailors, makeup artists, barbers, stylists','driving-logistics':'Drivers, dispatch riders, movers','digital-tech':'Developers, designers, IT support','tutoring-training':'Teachers, tutors, coaches'}
const STEPS=[['Search','Pick a service and your state, LGA or town.'],['Compare','Read profiles, skills, experience and starting prices.'],['Connect','Log in and reach the worker on WhatsApp or by phone.']]
const toResults=()=>document.getElementById('results')?.scrollIntoView({behavior:'smooth'})

export default function Home({cats,setF,openWorker,openCustomer,openLogin,children}){
  const [q,setQ]=useState({cat:'',state:''})
  const go=p=>{setF({cat:'',state:'',lga:'',town:'',...p});setTimeout(toResults,50)}
  return <>
    <section className="hero"><div className="wrap hgrid">
      <div>
        <p className="kicker">Local services across Nigeria</p>
        <h1>Find a trusted worker <span>near you.</span></h1>
        <p className="lead">Plumbers, tailors, tutors, developers and more. Search by service and location, then contact them directly.</p>
        <form className="hsearch" onSubmit={e=>{e.preventDefault();go(q)}}>
          <select aria-label="Service" value={q.cat} onChange={e=>setQ({...q,cat:e.target.value})}><option value="">Any service</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select aria-label="State" value={q.state} onChange={e=>setQ({...q,state:e.target.value})}><option value="">Any state</option>{Object.keys(LOC).map(s=><option key={s}>{s}</option>)}</select>
          <button className="p">Search</button>
        </form>
        <div className="trust"><span>Pay only to connect</span><span>Real worker profiles</span><span>Pay the worker directly</span></div>
        <div className="reg"><button className="p" onClick={openWorker}>Register as a worker</button><button onClick={openCustomer}>Register to find workers</button><span className="meta">Already registered? <a href="#" onClick={e=>{e.preventDefault();openLogin()}}>Log in</a></span></div>
      </div>
      <aside className="vis"><h3>Search as specifically as you need</h3>
        <div className="path"><div>State <small>e.g. Oyo</small></div><div>LGA <small>e.g. Ibadan North</small></div><div>Town or community <small>e.g. Bodija</small></div><div>Street or area <small>optional</small></div></div></aside>
    </div></section>
    <section className="wrap sec"><h2>Browse by service</h2>
      <div className="cats">{cats.map(c=><button key={c.id} className="cat" onClick={()=>go({cat:c.id})}><b>{c.name}</b><span>{EX[c.slug]}</span></button>)}</div></section>
    <section className="wrap sec" id="results"><h2>Workers</h2>{children}</section>
    <section className="wrap sec"><h2>How it works</h2>
      <div className="steps">{STEPS.map(([t,d],i)=><div key={t} className="step"><i>{i+1}</i><b>{t}</b><p>{d}</p></div>)}</div></section>
    <section className="wrap sec two">
      <div className="box"><h3>For customers</h3><ul><li>Find workers in your own neighbourhood</li><li>See skills, experience and prices first</li><li>Agree price and payment directly</li></ul></div>
      <div className="box"><h3>For workers</h3><ul><li>Start with a 7-day free trial</li><li>Be found by customers in your area</li><li>Get messages from customers in your inbox</li><li>Hide or show your profile any time</li></ul></div>
    </section>
    <section className="cta"><div className="wrap"><h2>Are you a skilled worker?</h2><p>Create your profile, free for 7 days, and let customers in your area find you.</p><button className="gold" onClick={openWorker}>Offer your service</button></div></section>
    <footer><div className="wrap"><span className="logo">9ja<b>Local</b></span><span className="meta">Customers and workers agree on price and payment directly.</span></div></footer>
  </>
}

import { useEffect, useRef, useState } from "react";

// EDIT THESE: your support contacts (leave "" to hide a button)
const WHATSAPP = ""; // e.g. "2348012345678" (no + sign)
const EMAIL = "";    // e.g. "support@9jalocal.com.ng"

// EDIT THESE: check every answer matches how your site really works
const FAQS = [
  { q: "How do I find a worker?", keys: ["find", "hire", "worker", "need", "artisan"],
    a: "Open the workers list, pick someone whose job matches what you need, then send them a message." },
  { q: "How do I join as a worker?", keys: ["join", "register", "signup", "sign up", "become", "job title"],
    a: "Create an account, choose to join as a worker, and fill in your job title and details." },
  { q: "What is a connect?", keys: ["connect", "free", "message", "pay", "price", "cost", "payment"],
    a: "A connect lets you message a worker. Contact support if you have a question about your connects or a payment." },
  { q: "I can't log in", keys: ["login", "log in", "password", "account", "access"],
    a: "Check your email and password, and your internet connection. If it still fails, contact support." },
  { q: "Report a problem", keys: ["report", "scam", "fraud", "complain", "problem", "bad"],
    a: "Sorry about that. Send support the person's name and what happened. Never share your password or OTP." },
];

const FALLBACK = "I don't have an answer for that yet. Try a question below or contact support.";

function reply(text) {
  const t = text.toLowerCase();
  if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(t))
    return "Hello! What do you need help with?";
  let best = null, score = 0;
  for (const f of FAQS) {
    if (f.q.toLowerCase() === t) return f.a;
    const s = f.keys.filter((k) => new RegExp(`\\b${k}`).test(t)).length;
    if (s > score) { best = f; score = s; }
  }
  return best ? best.a : FALLBACK;
}

const CSS = `
.nl-fab{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:1000;
  background:#0b6b3a;color:#fff;border:0;border-radius:999px;padding:14px 20px;font:600 15px system-ui,sans-serif;cursor:pointer}
.nl-box{position:fixed;right:16px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:1000;
  width:min(360px,calc(100vw - 32px));height:min(520px,calc(100dvh - 100px));display:flex;flex-direction:column;
  background:#fff;color:#14251b;border:1px solid #cfe0d5;border-radius:14px;overflow:hidden;
  box-shadow:0 12px 32px #0003;font:15px/1.45 system-ui,sans-serif}
.nl-head{background:#0b6b3a;color:#fff;padding:12px 16px;font-weight:600}
.nl-log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}
.nl-msg{white-space:pre-wrap;max-width:85%;padding:8px 12px;border-radius:12px;background:#eef4f0;align-self:flex-start;overflow-wrap:anywhere}
.nl-me{background:#0b6b3a;color:#fff;align-self:flex-end}
.nl-chips{display:flex;gap:6px;overflow-x:auto;padding:8px 12px;flex-shrink:0}
.nl-chips button,.nl-chips a{white-space:nowrap;border:1px solid #0b6b3a;background:#fff;color:#0b6b3a;
  border-radius:999px;padding:6px 12px;font-size:13px;text-decoration:none;cursor:pointer}
.nl-form{display:flex;gap:8px;padding:10px;border-top:1px solid #e1ebe4}
.nl-form input{flex:1;min-width:0;font-size:16px;padding:8px 10px;border:1px solid #cfe0d5;border-radius:8px}
.nl-form button{background:#0b6b3a;color:#fff;border:0;border-radius:8px;padding:0 14px;cursor:pointer}
`;

export default function ChatBot() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState([{ me: false, text: "Welcome to 9ja Local. How can I help?" }]);
  const end = useRef(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [msgs, open, busy]);

  async function send(text) {
    const clean = text.trim();
    if (!clean || busy) return;
    const history = [...msgs, { me: true, text: clean }];
    setMsgs(history);
    setInput("");
    setBusy(true);
    let answer;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      if (!res.ok) throw new Error(res.status);
      answer = (await res.json()).reply;
    } catch {
      answer = reply(clean); // AI unavailable: use the built-in answers
    }
    setMsgs((m) => [...m, { me: false, text: answer }]);
    setBusy(false);
  }

  return (
    <>
      <style>{CSS}</style>
      {open && (
        <div className="nl-box" role="dialog" aria-label="9ja Local support chat">
          <div className="nl-head">9ja Local Support</div>
          <div className="nl-log" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={m.me ? "nl-msg nl-me" : "nl-msg"}>{m.text}</div>
            ))}
            {busy && <div className="nl-msg">Typing…</div>}
            <div ref={end} />
          </div>
          <div className="nl-chips">
            {WHATSAPP && <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noreferrer">Chat on WhatsApp</a>}
            {EMAIL && <a href={`mailto:${EMAIL}`}>Email support</a>}
            {FAQS.map((f) => <button key={f.q} type="button" onClick={() => send(f.q)}>{f.q}</button>)}
          </div>
          <form className="nl-form" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type your question" aria-label="Your question" />
            <button type="submit" disabled={busy}>Send</button>
          </form>
        </div>
      )}
      <button className="nl-fab" type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Close chat" : "Help"}
      </button>
    </>
  );
}

// Put this file in: netlify/functions/chat.mjs
// EDIT: correct these facts and add more. The bot relies on them.
const FACTS = `
9ja Local is a web app where customers find local workers in Nigeria and message them.
Customers search by service, state, LGA and town.
To contact a worker, a customer taps Connect, which costs 150 coins, once per worker. After connecting they can chat in the app and see the worker's WhatsApp number if the worker added one.
Coins cost N1 each, with a minimum purchase of 200 coins. Customers buy coins in My Wallet.
Workers register, create a profile with services, photos and prices, and get a free trial. After the trial, a subscription costs N500 per month to stay visible in search.
Customers and workers agree on the job price and pay each other directly. 9ja Local does not hold job payments.
Customers can report a fake, scam or abusive profile using "Report this profile" on the worker's page.
For anything else, such as payment or account problems, the user should contact support.
`;

const SYSTEM = `You are the customer service assistant for 9ja Local.
Answer briefly and politely in the user's language (English or Pidgin is fine).
Use only the facts below for anything about 9ja Local. If the answer is not there, say you don't know and tell them to contact support.
Never invent prices, refunds or policies. Never ask for passwords, OTPs or card details.
FACTS:${FACTS}`;

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  try {
    const { messages } = await req.json();
    const contents = messages.slice(-8).map((m) => ({
      role: m.me ? "user" : "model",
      parts: [{ text: String(m.text).slice(0, 500) }],
    }));
    while (contents[0]?.role === "model") contents.shift();

    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY },
        body: JSON.stringify({ system_instruction: { parts: [{ text: SYSTEM }] }, contents }),
      }
    );
    if (!res.ok) {
      console.error("Gemini error", res.status, await res.text());
      return new Response("AI unavailable", { status: 502 });
    }
    const data = await res.json();
    const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
    if (!reply) return new Response("Empty reply", { status: 502 });
    return Response.json({ reply });
  } catch (e) {
    console.error(e);
    return new Response("Bad request", { status: 400 });
  }
};

export const config = {
  path: "/api/chat",
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
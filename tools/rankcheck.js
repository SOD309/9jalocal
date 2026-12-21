const axios = require('axios');

const DOMAIN = '9jalocal.netlify.app'; // change to your real domain
const KEYWORDS = ['9ja local', 'find workers in Ibadan', 'local artisans Nigeria'];

async function check(q) {
  const { data } = await axios.post(
    'https://google.serper.dev/search',
    { q, gl: 'ng', hl: 'en', num: 100 },
    { headers: { 'X-API-KEY': process.env.SERPER_KEY, 'Content-Type': 'application/json' } }
  );
  const i = data.organic.findIndex(r => r.link.includes(DOMAIN));
  console.log(`${q}: ${i === -1 ? 'not in top 100' : 'position ' + (i + 1)}`);
}

(async () => { for (const q of KEYWORDS) await check(q); })();
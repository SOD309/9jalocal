// Starts a Paystack payment. Called by the app when a user taps Pay.
import { createClient } from 'npm:@supabase/supabase-js@2'

const COIN_MIN = 200          // minimum coins per purchase (1 coin = N1)
const COIN_MAX = 1_000_000
const SUBSCRIPTION_NGN = 500  // worker price per 30 days

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await userClient.auth.getUser()
    if (!user) return json({ error: 'Please log in first.' }, 401)

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: prof, error: profErr } = await admin.from('profiles').select('role').eq('id', user.id).single()
    if (profErr) return json({ error: 'DEBUG profiles lookup: ' + profErr.message }, 500)
    const body = await req.json()

    let kind: 'coins' | 'subscription', coins = 0, naira = 0
    if (body.kind === 'coins') {
      if (prof?.role !== 'customer') return json({ error: 'Only customers can buy coins.' }, 403)
      coins = Math.floor(Number(body.coins))
      if (!(coins >= COIN_MIN) || coins > COIN_MAX) return json({ error: `The minimum purchase is ${COIN_MIN} coins.` }, 400)
      kind = 'coins'; naira = coins
    } else if (body.kind === 'subscription') {
      if (prof?.role !== 'worker') return json({ error: 'Only workers can subscribe.' }, 403)
      kind = 'subscription'; naira = SUBSCRIPTION_NGN
    } else return json({ error: 'Unknown payment type.' }, 400)

    const reference = `9ja_${crypto.randomUUID().replaceAll('-', '')}`
    const { error: insErr } = await admin.from('payments').insert({
      reference, user_id: user.id, kind, coins, amount_kobo: naira * 100, status: 'pending',
    })
    if (insErr) return json({ error: 'DEBUG payments insert: ' + insErr.message }, 500)

    const site = (Deno.env.get('SITE_URL') ?? body.origin ?? '').replace(/\/$/, '')
    const res = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get('PAYSTACK_SECRET_KEY')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: user.email, amount: naira * 100, currency: 'NGN', reference,
        channels: ['card', 'bank_transfer'],
        callback_url: `${site}/`, metadata: { user_id: user.id, kind, coins },
      }),
    })
    const j = await res.json()
    if (!j.status) return json({ error: j.message || 'Paystack could not start the payment.' }, 502)
    return json({ url: j.data.authorization_url, reference })
  } catch (e) {
    return json({ error: 'DEBUG crash: ' + (e instanceof Error ? e.message : String(e)) }, 500)
  }
})
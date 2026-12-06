// Confirms a payment when the customer returns from Paystack (the webhook also does this, whichever comes first wins).
import { createClient } from 'npm:@supabase/supabase-js@2'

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

    const { reference } = await req.json()
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: pay } = await admin.from('payments').select('*').eq('reference', reference).eq('user_id', user.id).maybeSingle()
    if (!pay) return json({ error: 'Payment not found.' }, 404)
    if (pay.status === 'success') return json({ ok: true, kind: pay.kind, already: true })

    const r = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${Deno.env.get('PAYSTACK_SECRET_KEY')}` },
    })
    const j = await r.json()
    if (!j.status || j.data?.status !== 'success') return json({ ok: false, error: 'This payment has not been completed yet.' })

    const { data: res, error } = await admin.rpc('fulfil_payment', { p_reference: reference, p_amount_kobo: j.data.amount })
    if (error || (res !== 'ok' && res !== 'already')) return json({ error: 'Could not apply the payment. Please contact support.' }, 500)
    return json({ ok: true, kind: pay.kind })
  } catch (_e) {
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})

// Paystack calls this after a successful payment. Turn OFF "Verify JWT" for this function.
import { createClient } from 'npm:@supabase/supabase-js@2'

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

Deno.serve(async (req) => {
  const raw = await req.text()
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY')!
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign'])
  const mac = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw)))
  if (mac !== req.headers.get('x-paystack-signature')) return new Response('Invalid signature', { status: 401 })

  const event = JSON.parse(raw)
  if (event.event === 'charge.success' && event.data?.status === 'success') {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    await admin.rpc('fulfil_payment', { p_reference: event.data.reference, p_amount_kobo: event.data.amount })
  }
  return new Response('ok', { status: 200 })
})

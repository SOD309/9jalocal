# Paystack setup (test mode first)

1. Paystack dashboard > Settings > API Keys & Webhooks: copy the TEST secret key (sk_test_...).
2. Supabase > Edge Functions > Secrets: add PAYSTACK_SECRET_KEY (your key) and SITE_URL (http://localhost:5173 for now, your real address later).
3. Supabase > Edge Functions > Deploy a new function > Via Editor. Create three functions, paste the code from supabase/functions/<name>/index.ts:
   paystack-init, paystack-verify, paystack-webhook.
   For paystack-webhook, turn OFF "Verify JWT" in its settings.
4. Paystack > Settings > API Keys & Webhooks > Test Webhook URL:
   https://etmqnnnvidiyakblpasm.supabase.co/functions/v1/paystack-webhook
5. If you already ran setup.sql before, run paystack-migration.sql once in the SQL Editor.
6. Test with Paystack's test card (see Paystack docs). To go live: switch to live keys and update the secret and webhook URL.

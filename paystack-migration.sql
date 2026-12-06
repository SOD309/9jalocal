-- 9ja Local: coins, connections and worker subscriptions (Paystack).
-- Prices: 1 coin = N1 | min purchase 200 coins | connect = 150 coins (once per worker) | worker = N500 per 30 days, 7 days free.
-- To change the connect cost, edit "cost" in connect_with_worker below. Other prices are in the Edge Functions.

ALTER TABLE profiles ADD COLUMN worker_access_until TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days');

CREATE OR REPLACE FUNCTION public.has_access(uid uuid) RETURNS boolean
  LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE
  AS $$ SELECT coalesce((SELECT worker_access_until > now() FROM profiles WHERE id = uid), false) $$;

CREATE TABLE wallets (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  balance INT NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  amount INT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('purchase','connect')),
  note TEXT,
  reference TEXT,
  worker_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  worker_id UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  coins_spent INT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (customer_id, worker_id)
);
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('coins','subscription')),
  coins INT NOT NULL DEFAULT 0,
  amount_kobo BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);
CREATE INDEX idx_coin_tx_user ON coin_transactions (user_id, created_at DESC);

ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own wallet" ON wallets FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Read own coin transactions" ON coin_transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Read own connections" ON connections FOR SELECT USING (auth.uid() IN (customer_id, worker_id));
CREATE POLICY "Read own payments" ON payments FOR SELECT USING (auth.uid() = user_id);
GRANT SELECT ON wallets, coin_transactions, connections, payments TO authenticated;

-- Only workers inside their trial or paid period appear to customers
DROP POLICY IF EXISTS "Active worker profiles are public" ON worker_profiles;
CREATE POLICY "Active paid-up worker profiles are public" ON worker_profiles FOR SELECT USING (is_active = true AND has_access(id));

-- Contact numbers and chat are unlocked by connecting
DROP POLICY IF EXISTS "Signed-in users read contacts of active workers" ON worker_contacts;
CREATE POLICY "Connected customers read contacts" ON worker_contacts FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM connections c WHERE c.worker_id = worker_contacts.worker_id AND c.customer_id = auth.uid()));
DROP POLICY IF EXISTS "Participants send messages" ON messages;
CREATE POLICY "Connected participants send messages" ON messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id AND auth.uid() IN (worker_id, customer_id)
    AND EXISTS (SELECT 1 FROM connections c WHERE c.worker_id = messages.worker_id AND c.customer_id = messages.customer_id));

-- A customer pays coins to connect with a worker (all checks happen on the server)
CREATE OR REPLACE FUNCTION public.connect_with_worker(p_worker uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); cost int := 150; bal int;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'LOGIN_REQUIRED'; END IF;
  IF me = p_worker THEN RAISE EXCEPTION 'SELF'; END IF;
  IF EXISTS (SELECT 1 FROM connections WHERE customer_id = me AND worker_id = p_worker) THEN
    SELECT coalesce(balance, 0) INTO bal FROM wallets WHERE user_id = me;
    RETURN jsonb_build_object('ok', true, 'already', true, 'balance', coalesce(bal, 0));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM worker_profiles w WHERE w.id = p_worker AND w.is_active AND has_access(w.id)) THEN
    RAISE EXCEPTION 'WORKER_UNAVAILABLE';
  END IF;
  UPDATE wallets SET balance = balance - cost, updated_at = now() WHERE user_id = me AND balance >= cost RETURNING balance INTO bal;
  IF NOT FOUND THEN RAISE EXCEPTION 'INSUFFICIENT_COINS'; END IF;
  INSERT INTO connections (customer_id, worker_id, coins_spent) VALUES (me, p_worker, cost);
  INSERT INTO coin_transactions (user_id, amount, type, note, worker_id) VALUES (me, -cost, 'connect', 'Connected with a worker', p_worker);
  RETURN jsonb_build_object('ok', true, 'balance', bal);
END; $$;
GRANT EXECUTE ON FUNCTION public.connect_with_worker(uuid) TO authenticated;

-- Applies a verified Paystack payment (called only by the Edge Functions, safe to call twice)
CREATE OR REPLACE FUNCTION public.fulfil_payment(p_reference text, p_amount_kobo bigint) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pay payments%ROWTYPE;
BEGIN
  SELECT * INTO pay FROM payments WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unknown'; END IF;
  IF pay.status = 'success' THEN RETURN 'already'; END IF;
  IF pay.amount_kobo <> p_amount_kobo THEN UPDATE payments SET status = 'failed' WHERE id = pay.id; RETURN 'amount_mismatch'; END IF;
  IF pay.kind = 'coins' THEN
    INSERT INTO wallets (user_id, balance) VALUES (pay.user_id, pay.coins)
      ON CONFLICT (user_id) DO UPDATE SET balance = wallets.balance + EXCLUDED.balance, updated_at = now();
    INSERT INTO coin_transactions (user_id, amount, type, note, reference) VALUES (pay.user_id, pay.coins, 'purchase', 'Bought ' || pay.coins || ' coins', p_reference);
  ELSE
    UPDATE profiles SET worker_access_until = greatest(worker_access_until, now()) + interval '30 days' WHERE id = pay.user_id;
  END IF;
  UPDATE payments SET status = 'success', paid_at = now() WHERE id = pay.id;
  RETURN 'ok';
END; $$;
REVOKE ALL ON FUNCTION public.fulfil_payment(text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfil_payment(text, bigint) TO service_role;

-- Users must not be able to give themselves coins, trial time, verification or ratings
REVOKE UPDATE ON profiles FROM authenticated;
GRANT UPDATE (full_name, phone_number, avatar_url) ON profiles TO authenticated;
REVOKE INSERT, UPDATE ON worker_profiles FROM authenticated;
GRANT INSERT (id, category_id, business_name, bio, starting_price, state, lga, town, street_address, is_active, display_name, skills, experience_years, headline, photo_url, services, updated_at) ON worker_profiles TO authenticated;
GRANT UPDATE (category_id, business_name, bio, starting_price, state, lga, town, street_address, is_active, display_name, skills, experience_years, headline, photo_url, services, updated_at) ON worker_profiles TO authenticated;

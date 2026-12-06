-- 9ja Local: admin tools and profile reports. Run once in the Supabase SQL Editor (after paystack-migration.sql).

CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users send reports" ON reports FOR INSERT WITH CHECK (auth.uid() = reporter_id);
CREATE POLICY "Read own reports or admin" ON reports FOR SELECT USING (auth.uid() = reporter_id OR is_admin());
GRANT SELECT, INSERT ON reports TO authenticated;

-- Admins can read the money tables
CREATE POLICY "Admins read wallets" ON wallets FOR SELECT USING (is_admin());
CREATE POLICY "Admins read coin transactions" ON coin_transactions FOR SELECT USING (is_admin());
CREATE POLICY "Admins read connections" ON connections FOR SELECT USING (is_admin());
CREATE POLICY "Admins read payments" ON payments FOR SELECT USING (is_admin());

ALTER TABLE coin_transactions DROP CONSTRAINT coin_transactions_type_check;
ALTER TABLE coin_transactions ADD CONSTRAINT coin_transactions_type_check CHECK (type IN ('purchase','connect','adjustment'));

CREATE OR REPLACE FUNCTION public.admin_set_worker(p_worker uuid, p_active boolean, p_verified boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  UPDATE worker_profiles SET is_active = coalesce(p_active, is_active), is_verified = coalesce(p_verified, is_verified) WHERE id = p_worker;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_adjust_coins(p_user uuid, p_amount int, p_note text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int;
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  IF p_amount = 0 THEN RAISE EXCEPTION 'AMOUNT_ZERO'; END IF;
  INSERT INTO wallets (user_id, balance) VALUES (p_user, p_amount)
    ON CONFLICT (user_id) DO UPDATE SET balance = wallets.balance + EXCLUDED.balance, updated_at = now()
    RETURNING balance INTO bal;
  INSERT INTO coin_transactions (user_id, amount, type, note) VALUES (p_user, p_amount, 'adjustment', coalesce(nullif(p_note, ''), 'Admin adjustment'));
  RETURN bal;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_extend_days(p_user uuid, p_days int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  UPDATE profiles SET worker_access_until = greatest(worker_access_until, now()) + make_interval(days => p_days) WHERE id = p_user;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_resolve_report(p_report uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'ADMIN_ONLY'; END IF;
  UPDATE reports SET status = 'resolved' WHERE id = p_report;
END; $$;

GRANT EXECUTE ON FUNCTION public.admin_set_worker(uuid, boolean, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_coins(uuid, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_extend_days(uuid, int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_report(uuid) TO authenticated;
-- To make yourself admin (after registering normally), run:
-- UPDATE profiles SET role = 'admin' WHERE email = 'you@example.com';

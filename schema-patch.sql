-- Run AFTER your original schema. Fixes security holes and adds fields the app needs.

-- 1. Signup trigger: never trust a client-supplied 'admin' role
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER AS $$
DECLARE r text := NEW.raw_user_meta_data->>'role';
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name','New User'), NEW.email,
          CASE WHEN r = 'worker' THEN 'worker'::user_role ELSE 'customer'::user_role END);
  RETURN NEW;
END; $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Users cannot change their own role
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid()));

-- 3. Admin helper + admin access
CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
  LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE
  AS $$ SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') $$;
CREATE POLICY "Admins manage profiles" ON profiles FOR ALL USING (is_admin());
CREATE POLICY "Admins manage worker profiles" ON worker_profiles FOR ALL USING (is_admin());

-- 4. Only users with the worker role can create a worker profile
DROP POLICY IF EXISTS "Workers can insert own worker profile" ON worker_profiles;
CREATE POLICY "Workers can insert own worker profile" ON worker_profiles FOR INSERT
  WITH CHECK (auth.uid() = id AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'worker'));
-- Owners must also see their own hidden (inactive) profile
CREATE POLICY "Workers can view own worker profile" ON worker_profiles FOR SELECT USING (auth.uid() = id);

-- 5. Public display fields (profiles.full_name stays private)
ALTER TABLE worker_profiles ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '';
ALTER TABLE worker_profiles ADD COLUMN IF NOT EXISTS skills text;
ALTER TABLE worker_profiles ADD COLUMN IF NOT EXISTS experience_years int CHECK (experience_years >= 0);

-- 6. Move WhatsApp number out of the public table
CREATE TABLE IF NOT EXISTS worker_contacts (
  worker_id UUID PRIMARY KEY REFERENCES worker_profiles(id) ON DELETE CASCADE,
  whatsapp_number TEXT NOT NULL
);
INSERT INTO worker_contacts (worker_id, whatsapp_number)
  SELECT id, whatsapp_number FROM worker_profiles WHERE whatsapp_number IS NOT NULL
  ON CONFLICT DO NOTHING;
ALTER TABLE worker_profiles DROP COLUMN IF EXISTS whatsapp_number;
ALTER TABLE worker_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages contact" ON worker_contacts FOR ALL
  USING (auth.uid() = worker_id) WITH CHECK (auth.uid() = worker_id);
CREATE POLICY "Signed-in users read contacts of active workers" ON worker_contacts FOR SELECT
  TO authenticated USING (EXISTS (SELECT 1 FROM worker_profiles w WHERE w.id = worker_id AND w.is_active));
CREATE POLICY "Admins manage contacts" ON worker_contacts FOR ALL USING (is_admin());

-- 7. Search performance
CREATE INDEX IF NOT EXISTS idx_workers_search ON worker_profiles (category_id, state, lga) WHERE is_active;

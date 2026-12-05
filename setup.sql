-- 9ja Local: complete database setup. Paste ALL of this into Supabase > SQL Editor > New query, then Run. Run it once.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE TYPE user_role AS ENUM ('customer', 'worker', 'admin');
CREATE TYPE subscription_status AS ENUM ('free_trial', 'active', 'expired', 'canceled');

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone_number TEXT,
  role user_role DEFAULT 'customer',
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE worker_profiles (
  id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  business_name TEXT,
  bio TEXT,
  starting_price NUMERIC(10, 2),
  state TEXT NOT NULL,
  lga TEXT NOT NULL,
  town TEXT,
  street_address TEXT,
  whatsapp_number TEXT,
  is_verified BOOLEAN DEFAULT FALSE,
  is_active BOOLEAN DEFAULT TRUE,
  subscription_status subscription_status DEFAULT 'free_trial',
  rating_avg NUMERIC(3, 2) DEFAULT 0.00,
  rating_count INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO categories (name, slug, icon) VALUES
  ('Building, Plumbing & Electrical', 'building-plumbing-electrical', 'wrench'),
  ('Repairs, Cleaning & Maintenance', 'repairs-cleaning-maintenance', 'brush'),
  ('Tailoring, Fashion & Beauty', 'fashion-beauty', 'scissors'),
  ('Driving, Delivery & Logistics', 'driving-logistics', 'truck'),
  ('Digital Services & Tech', 'digital-tech', 'laptop'),
  ('Tutoring & Training', 'tutoring-training', 'book')
ON CONFLICT (slug) DO NOTHING;

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS TRIGGER AS $$
DECLARE r text := NEW.raw_user_meta_data->>'role';
BEGIN
  INSERT INTO public.profiles (id, full_name, email, role)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name','New User'), NEW.email,
          CASE WHEN r = 'worker' THEN 'worker'::user_role ELSE 'customer'::user_role END);
  RETURN NEW;
END; $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Categories are viewable by everyone" ON categories FOR SELECT USING (true);
CREATE POLICY "Active worker profiles are public" ON worker_profiles FOR SELECT USING (is_active = true);
CREATE POLICY "Users can view own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Workers can update own worker profile" ON worker_profiles FOR UPDATE USING (auth.uid() = id);

-- Security fixes and extra fields
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = (SELECT p.role FROM profiles p WHERE p.id = auth.uid()));

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
  LANGUAGE sql SECURITY DEFINER SET search_path = public STABLE
  AS $$ SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') $$;
CREATE POLICY "Admins manage profiles" ON profiles FOR ALL USING (is_admin());
CREATE POLICY "Admins manage worker profiles" ON worker_profiles FOR ALL USING (is_admin());

CREATE POLICY "Workers can insert own worker profile" ON worker_profiles FOR INSERT
  WITH CHECK (auth.uid() = id AND EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'worker'));
CREATE POLICY "Workers can view own worker profile" ON worker_profiles FOR SELECT USING (auth.uid() = id);

ALTER TABLE worker_profiles ADD COLUMN display_name text NOT NULL DEFAULT '';
ALTER TABLE worker_profiles ADD COLUMN skills text;
ALTER TABLE worker_profiles ADD COLUMN experience_years int CHECK (experience_years >= 0);
ALTER TABLE worker_profiles DROP COLUMN whatsapp_number;

CREATE TABLE worker_contacts (
  worker_id UUID PRIMARY KEY REFERENCES worker_profiles(id) ON DELETE CASCADE,
  whatsapp_number TEXT NOT NULL
);
ALTER TABLE worker_contacts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner manages contact" ON worker_contacts FOR ALL
  USING (auth.uid() = worker_id) WITH CHECK (auth.uid() = worker_id);
CREATE POLICY "Signed-in users read contacts of active workers" ON worker_contacts FOR SELECT
  TO authenticated USING (EXISTS (SELECT 1 FROM worker_profiles w WHERE w.id = worker_id AND w.is_active));
CREATE POLICY "Admins manage contacts" ON worker_contacts FOR ALL USING (is_admin());

CREATE INDEX idx_workers_search ON worker_profiles (category_id, state, lga) WHERE is_active;

-- API permissions (RLS above still decides who can see or change what)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON categories TO anon, authenticated;
GRANT SELECT ON worker_profiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON profiles, worker_profiles, worker_contacts TO authenticated;

-- Chat: messages between a customer and a worker
CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id),
  worker_name TEXT,
  customer_name TEXT,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (sender_id IN (worker_id, customer_id)),
  CHECK (worker_id <> customer_id)
);
CREATE INDEX idx_messages_thread ON messages (worker_id, customer_id, created_at);
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Participants read messages" ON messages FOR SELECT USING (auth.uid() IN (worker_id, customer_id));
CREATE POLICY "Participants send messages" ON messages FOR INSERT WITH CHECK (auth.uid() = sender_id AND auth.uid() IN (worker_id, customer_id));
GRANT SELECT, INSERT ON messages TO authenticated;

CREATE POLICY "Workers can delete own worker profile" ON worker_profiles FOR DELETE USING (auth.uid() = id);

ALTER TABLE worker_profiles ADD COLUMN headline text;
ALTER TABLE worker_profiles ADD COLUMN photo_url text;

CREATE TABLE favorites (
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  worker_id UUID NOT NULL REFERENCES worker_profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (user_id, worker_id)
);
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own favorites" ON favorites FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
GRANT SELECT, INSERT, DELETE ON favorites TO authenticated;

ALTER TABLE messages ADD COLUMN read_at TIMESTAMPTZ;
CREATE POLICY "Participants mark read" ON messages FOR UPDATE USING (auth.uid() IN (worker_id, customer_id)) WITH CHECK (auth.uid() IN (worker_id, customer_id));
GRANT UPDATE (read_at) ON messages TO authenticated;

ALTER TABLE worker_profiles ADD COLUMN services jsonb NOT NULL DEFAULT '[]'::jsonb;

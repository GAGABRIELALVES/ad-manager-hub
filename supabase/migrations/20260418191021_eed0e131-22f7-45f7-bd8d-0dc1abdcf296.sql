-- 1. Estender tabela profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'offline' CHECK (status IN ('online','offline','away','busy')),
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS is_approved BOOLEAN NOT NULL DEFAULT false;

-- Backfill full_name com email para usuários existentes
UPDATE public.profiles SET full_name = COALESCE(full_name, email, 'Usuário') WHERE full_name IS NULL;
UPDATE public.profiles SET is_approved = true WHERE is_approved = false;
UPDATE public.profiles SET is_active = true WHERE is_active IS NULL OR is_active = false;

-- 2. Enum app_role
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin','supervisor','agent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Tabela user_roles
CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'agent',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 4. Função has_role (SECURITY DEFINER, evita recursão RLS)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- 5. Tabela project_config
CREATE TABLE IF NOT EXISTS public.project_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.project_config ENABLE ROW LEVEL SECURITY;

INSERT INTO public.project_config (key, value) VALUES
  ('restrict_signup_by_domain','false'),
  ('allowed_email_domains',''),
  ('require_account_approval','false')
ON CONFLICT (key) DO NOTHING;

-- 6. Backfill user_roles: usuário mais antigo = admin, demais = agent
DO $$
DECLARE
  _first_user UUID;
  _r RECORD;
BEGIN
  SELECT id INTO _first_user FROM public.profiles ORDER BY created_at ASC LIMIT 1;
  IF _first_user IS NOT NULL THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (_first_user, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  FOR _r IN SELECT id FROM public.profiles WHERE id <> COALESCE(_first_user, '00000000-0000-0000-0000-000000000000'::uuid) LOOP
    INSERT INTO public.user_roles (user_id, role) VALUES (_r.id, 'agent')
    ON CONFLICT (user_id, role) DO NOTHING;
  END LOOP;
END $$;

-- 7. RLS profiles — limpar e recriar
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can delete own profile" ON public.profiles;

CREATE POLICY "Users read own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "Admins read all profiles" ON public.profiles FOR SELECT USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update all profiles" ON public.profiles FOR UPDATE USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete profiles" ON public.profiles FOR DELETE USING (public.has_role(auth.uid(),'admin'));

-- 8. RLS user_roles
DROP POLICY IF EXISTS "Users read own role" ON public.user_roles;
DROP POLICY IF EXISTS "Admins manage roles" ON public.user_roles;
CREATE POLICY "Users read own role" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins read all roles" ON public.user_roles FOR SELECT USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins insert roles" ON public.user_roles FOR INSERT WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update roles" ON public.user_roles FOR UPDATE USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins delete roles" ON public.user_roles FOR DELETE USING (public.has_role(auth.uid(),'admin'));

-- 9. RLS project_config
DROP POLICY IF EXISTS "Admins read config" ON public.project_config;
DROP POLICY IF EXISTS "Admins update config" ON public.project_config;
CREATE POLICY "Admins read config" ON public.project_config FOR SELECT USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "Admins update config" ON public.project_config FOR UPDATE USING (public.has_role(auth.uid(),'admin'));

-- 10. Recriar handle_new_user com lógica de primeiro usuário = admin
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_count INTEGER;
  _require_approval BOOLEAN := false;
  _is_first_user BOOLEAN;
BEGIN
  LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;
  SELECT count(*) INTO _user_count FROM public.profiles;
  _is_first_user := (_user_count = 0);

  SELECT (value = 'true') INTO _require_approval
    FROM public.project_config WHERE key = 'require_account_approval';

  INSERT INTO public.profiles (id, email, full_name, is_approved, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1), 'Usuário'),
    CASE
      WHEN _is_first_user THEN true
      WHEN COALESCE(_require_approval,false) THEN false
      ELSE true
    END,
    true
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (
    NEW.id,
    CASE WHEN _is_first_user THEN 'admin'::public.app_role ELSE 'agent'::public.app_role END
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 11. Trigger de validação de domínio
CREATE OR REPLACE FUNCTION public.check_email_domain()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _restrict BOOLEAN := false;
  _domains TEXT;
  _email_domain TEXT;
  _allowed_domain TEXT;
  _is_allowed BOOLEAN := false;
  _user_count INTEGER;
BEGIN
  SELECT count(*) INTO _user_count FROM public.profiles;
  IF _user_count = 0 THEN RETURN NEW; END IF;

  SELECT (value = 'true') INTO _restrict
    FROM public.project_config WHERE key = 'restrict_signup_by_domain';
  IF NOT COALESCE(_restrict,false) THEN RETURN NEW; END IF;

  SELECT value INTO _domains FROM public.project_config WHERE key = 'allowed_email_domains';
  _email_domain := lower(split_part(NEW.email,'@',2));

  FOR _allowed_domain IN
    SELECT lower(trim(unnest(string_to_array(COALESCE(_domains,''),','))))
  LOOP
    IF _allowed_domain = '' THEN CONTINUE; END IF;
    IF _email_domain = _allowed_domain OR _email_domain LIKE '%.' || _allowed_domain THEN
      _is_allowed := true; EXIT;
    END IF;
  END LOOP;

  IF NOT _is_allowed THEN
    RAISE EXCEPTION 'Domínio de email não permitido: %', _email_domain;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS check_domain_before_signup ON auth.users;
CREATE TRIGGER check_domain_before_signup
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.check_email_domain();

-- 12. Trigger updated_at em project_config
DROP TRIGGER IF EXISTS update_project_config_updated_at ON public.project_config;
CREATE TRIGGER update_project_config_updated_at
  BEFORE UPDATE ON public.project_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
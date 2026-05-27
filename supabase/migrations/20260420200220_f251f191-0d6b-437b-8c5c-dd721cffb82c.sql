-- Remover obrigatoriedade de aprovação por administrador
-- 1) Aprovar todos os usuários pendentes existentes
UPDATE public.profiles SET is_approved = true WHERE is_approved = false;

-- 2) Garantir que a flag de configuração nunca exija aprovação
INSERT INTO public.project_config (key, value)
VALUES ('require_account_approval', 'false')
ON CONFLICT (key) DO UPDATE SET value = 'false', updated_at = now();

-- 3) Atualizar handle_new_user para sempre criar perfis aprovados
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _user_count INTEGER;
  _is_first_user BOOLEAN;
BEGIN
  LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;
  SELECT count(*) INTO _user_count FROM public.profiles;
  _is_first_user := (_user_count = 0);

  INSERT INTO public.profiles (id, email, full_name, is_approved, is_active)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email,'@',1), 'Usuário'),
    true,
    true
  );

  INSERT INTO public.user_roles (user_id, role)
  VALUES (
    NEW.id,
    CASE WHEN _is_first_user THEN 'admin'::public.app_role ELSE 'agent'::public.app_role END
  );

  RETURN NEW;
END;
$function$;
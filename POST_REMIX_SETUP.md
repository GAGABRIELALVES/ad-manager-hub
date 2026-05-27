# 🔄 Post-Remix Setup Guide — Ad Manager Hub

> Execute este guia **imediatamente** após fazer o remix do projeto para restaurar toda a infraestrutura backend.

---

## 1. Migration Consolidada (SQL Único)

Após o remix, o novo projeto Lovable Cloud estará vazio. Execute esta migration **completa** que recria toda a estrutura:

```sql
-- ============================================================
-- AD MANAGER HUB — FULL DATABASE SCHEMA
-- Versão: 2026-03-30
-- ============================================================

-- ──────────────────────────────────────────────
-- 1. FUNCTIONS (devem existir antes das tabelas)
-- ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.update_saved_reports_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.update_targeting_templates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.update_business_context_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.update_integrations_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.calculate_next_send(
  p_frequency TEXT,
  p_day_of_week INTEGER,
  p_day_of_month INTEGER,
  p_time_of_day TIME,
  p_timezone TEXT
) RETURNS TIMESTAMPTZ AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_next TIMESTAMPTZ;
BEGIN
  CASE p_frequency
    WHEN 'daily' THEN
      v_next := (v_now AT TIME ZONE p_timezone)::date + p_time_of_day;
      IF v_next <= v_now THEN v_next := v_next + INTERVAL '1 day'; END IF;
    WHEN 'weekly' THEN
      v_next := date_trunc('week', v_now AT TIME ZONE p_timezone)
        + (p_day_of_week || ' days')::INTERVAL + p_time_of_day;
      IF v_next <= v_now THEN v_next := v_next + INTERVAL '1 week'; END IF;
    WHEN 'monthly' THEN
      v_next := date_trunc('month', v_now AT TIME ZONE p_timezone)
        + ((p_day_of_month - 1) || ' days')::INTERVAL + p_time_of_day;
      IF v_next <= v_now THEN v_next := v_next + INTERVAL '1 month'; END IF;
  END CASE;
  RETURN v_next AT TIME ZONE p_timezone;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- ──────────────────────────────────────────────
-- 2. TABLES
-- ──────────────────────────────────────────────

-- 2.1 profiles
CREATE TABLE public.profiles (
  id UUID NOT NULL PRIMARY KEY,
  email TEXT,
  fb_access_token TEXT,
  fb_account_id TEXT,
  fb_account_json JSONB,
  anthropic_api_key TEXT,
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can delete own profile" ON public.profiles FOR DELETE TO authenticated USING (auth.uid() = id);
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2.2 user_tokens
CREATE TABLE public.user_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  fb_access_token TEXT NOT NULL,
  fb_account_id TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.user_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can select own token" ON public.user_tokens FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own token" ON public.user_tokens FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own token" ON public.user_tokens FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own token" ON public.user_tokens FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_user_tokens_user_id ON public.user_tokens(user_id);
CREATE TRIGGER set_user_tokens_updated_at BEFORE UPDATE ON public.user_tokens FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2.3 automated_rules
CREATE TABLE public.automated_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  entity_type TEXT NOT NULL DEFAULT 'campaign',
  condition_metric TEXT NOT NULL,
  condition_operator TEXT NOT NULL,
  condition_value NUMERIC NOT NULL,
  action_type TEXT NOT NULL DEFAULT 'pause',
  date_preset TEXT NOT NULL DEFAULT 'last_7d',
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_run_at TIMESTAMPTZ,
  last_run_result TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.automated_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can select own rules" ON public.automated_rules FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own rules" ON public.automated_rules FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own rules" ON public.automated_rules FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own rules" ON public.automated_rules FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE INDEX idx_automated_rules_user_id ON public.automated_rules(user_id);
CREATE TRIGGER set_automated_rules_updated_at BEFORE UPDATE ON public.automated_rules FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2.4 copy_history
CREATE TABLE public.copy_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  product_description TEXT NOT NULL DEFAULT '',
  target_audience TEXT NOT NULL DEFAULT '',
  tone TEXT NOT NULL DEFAULT '',
  objective TEXT NOT NULL DEFAULT '',
  framework TEXT NOT NULL DEFAULT '',
  variations JSONB NOT NULL DEFAULT '[]'::jsonb,
  variation_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.copy_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own copy history" ON public.copy_history FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own copy history" ON public.copy_history FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own copy history" ON public.copy_history FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- 2.5 saved_reports
CREATE TABLE public.saved_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  config JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.saved_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own reports" ON public.saved_reports FOR ALL USING (auth.uid() = user_id);
CREATE TRIGGER update_saved_reports_updated_at BEFORE UPDATE ON public.saved_reports FOR EACH ROW EXECUTE FUNCTION public.update_saved_reports_updated_at();

-- 2.6 report_schedules
CREATE TABLE public.report_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  report_id UUID NOT NULL REFERENCES public.saved_reports(id) ON DELETE CASCADE,
  frequency TEXT NOT NULL,
  day_of_week INTEGER,
  day_of_month INTEGER,
  time_of_day TIME DEFAULT '08:00',
  timezone TEXT DEFAULT 'America/Sao_Paulo',
  delivery_method TEXT DEFAULT 'email',
  delivery_target TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true,
  last_sent_at TIMESTAMPTZ,
  next_send_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.report_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own schedules" ON public.report_schedules FOR ALL USING (auth.uid() = user_id);
CREATE INDEX idx_report_schedules_next_send ON public.report_schedules(next_send_at) WHERE is_active = true;

-- 2.7 targeting_templates
CREATE TABLE public.targeting_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT DEFAULT 'custom',
  targeting_spec JSONB NOT NULL DEFAULT '{}',
  is_shared BOOLEAN DEFAULT false,
  usage_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.targeting_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own templates" ON public.targeting_templates FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users read shared templates" ON public.targeting_templates FOR SELECT USING (is_shared = true);
CREATE TRIGGER update_targeting_templates_updated_at BEFORE UPDATE ON public.targeting_templates FOR EACH ROW EXECUTE FUNCTION public.update_targeting_templates_updated_at();

-- 2.8 campaign_labels
CREATE TABLE public.campaign_labels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.campaign_labels ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own labels" ON public.campaign_labels FOR ALL USING (auth.uid() = user_id);

-- 2.9 campaign_label_assignments
CREATE TABLE public.campaign_label_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  label_id UUID NOT NULL REFERENCES public.campaign_labels(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.campaign_label_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own assignments" ON public.campaign_label_assignments FOR ALL USING (auth.uid() = user_id);

-- 2.10 user_business_context
CREATE TABLE public.user_business_context (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  min_days_before_scale INTEGER NOT NULL DEFAULT 2,
  min_roas_to_scale NUMERIC(6,2) NOT NULL DEFAULT 2.0,
  min_spend_to_evaluate NUMERIC(10,2) NOT NULL DEFAULT 50.0,
  max_frequency NUMERIC(4,1) NOT NULL DEFAULT 3.5,
  target_roas NUMERIC(6,2),
  max_cpa NUMERIC(10,2),
  max_cpc NUMERIC(10,2),
  average_ticket NUMERIC(10,2),
  business_objective TEXT NOT NULL DEFAULT 'conversions',
  business_segment TEXT NOT NULL DEFAULT '',
  custom_rules TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.user_business_context ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own business context" ON public.user_business_context FOR ALL USING (auth.uid() = user_id);
CREATE TRIGGER trg_business_context_updated_at BEFORE UPDATE ON public.user_business_context FOR EACH ROW EXECUTE FUNCTION public.update_business_context_timestamp();

-- 2.11 user_integrations
CREATE TABLE public.user_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  pipedrive_api_token TEXT,
  pipedrive_is_connected BOOLEAN NOT NULL DEFAULT false,
  pipedrive_utm_campaign_field_key TEXT NOT NULL DEFAULT '',
  pipedrive_utm_source_field_key TEXT NOT NULL DEFAULT '',
  pipedrive_utm_medium_field_key TEXT NOT NULL DEFAULT '',
  pipedrive_default_pipeline_id INTEGER,
  shopify_store_url TEXT,
  shopify_access_token TEXT,
  shopify_is_connected BOOLEAN NOT NULL DEFAULT false,
  shopify_utm_campaign_attribute TEXT NOT NULL DEFAULT 'utm_campaign',
  shopify_utm_source_attribute TEXT NOT NULL DEFAULT 'utm_source',
  shopify_utm_medium_attribute TEXT NOT NULL DEFAULT 'utm_medium',
  hubspot_access_token TEXT,
  hubspot_is_connected BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own integrations" ON public.user_integrations FOR ALL USING (auth.uid() = user_id);
CREATE TRIGGER trg_integrations_updated_at BEFORE UPDATE ON public.user_integrations FOR EACH ROW EXECUTE FUNCTION public.update_integrations_timestamp();

-- ──────────────────────────────────────────────
-- 3. TRIGGER: Auto-create profile on signup
-- ──────────────────────────────────────────────

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

---

## 2. Edge Functions

O projeto possui **2 Edge Functions** que serão deployadas automaticamente (já estão no código):

| Função | Path | JWT | Descrição |
|--------|------|-----|-----------|
| `evaluate-rules` | `supabase/functions/evaluate-rules/index.ts` | `verify_jwt = false` | Executa regras automatizadas contra a Meta API |
| `shopify-proxy` | `supabase/functions/shopify-proxy/index.ts` | default | Proxy CORS para Shopify Admin API |

### Config necessário (`supabase/config.toml`)

```toml
[functions.evaluate-rules]
verify_jwt = false
```

---

## 3. Secrets Necessários

Configurar via Lovable Cloud → Secrets:

| Secret | Obrigatório | Descrição |
|--------|-------------|-----------|
| `SUPABASE_URL` | ✅ Auto | URL do projeto (auto-provisionado) |
| `SUPABASE_ANON_KEY` | ✅ Auto | Chave anon (auto-provisionado) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ Auto | Service role (auto-provisionado) |
| `LOVABLE_API_KEY` | ✅ Auto | API key Lovable AI (auto-provisionado) |

Secrets opcionais (funcionalidades específicas):
| Secret | Para |
|--------|------|
| `DISCORD_WEBHOOK_URL` | Notificações Discord |
| `DISCORD_BOT_TOKEN` | Bot Discord |
| `DISCORD_CHANNEL_ID` | Canal Discord |

---

## 4. Auth Settings

- **Email signup**: habilitado
- **Auto-confirm email**: **desabilitado** (usuários devem verificar email)
- Trigger `on_auth_user_created` cria perfil automaticamente com `onboarding_completed = false`

---

## 5. Checklist Pós-Remix

- [ ] Habilitar Lovable Cloud no novo projeto
- [ ] Executar a migration consolidada (Seção 1) via chat: "Execute esta SQL migration: [colar SQL]"
- [ ] Verificar que as Edge Functions deployaram automaticamente
- [ ] Verificar config.toml tem `[functions.evaluate-rules] verify_jwt = false`
- [ ] Testar signup → verificar que profile é criado com `onboarding_completed = false`
- [ ] Testar fluxo: Login → Onboarding → Dashboard
- [ ] Configurar secrets opcionais se necessário (Discord)

---

## 6. Estrutura Visual (Preservada no Código)

Toda a estrutura visual está no código-fonte e é preservada automaticamente no remix:

- **Design tokens**: `src/index.css` (CSS variables HSL para light/dark)
- **Tailwind config**: `tailwind.config.ts`
- **Componentes UI**: `src/components/ui/` (shadcn/ui)
- **Layout**: `src/components/AppLayout.tsx` + `AppSidebar.tsx`
- **Tema**: `src/components/ThemeProvider.tsx` + `ThemeToggle.tsx`
- **Fontes**: Inter (body), Plus Jakarta Sans (headings), JetBrains Mono (números)
- **40+ páginas**: todas em `src/pages/`
- **30+ hooks**: todos em `src/hooks/`

---

## 7. Stores (Zustand com localStorage)

Dados client-side que se auto-restauram na primeira interação do usuário:

| Store | Arquivo | Persistência |
|-------|---------|-------------|
| Auth (Meta token, conta) | `src/store/useAuthStore.ts` | localStorage |
| Business Context | `src/store/useBusinessContextStore.ts` | localStorage |
| Integrations (Pipedrive/Shopify/HubSpot) | `src/store/useIntegrationsStore.ts` | localStorage |
| Preferences | `src/store/usePreferencesStore.ts` | localStorage |

---

## 8. Dependências Externas (APIs)

Nenhuma API key é armazenada no código. Tudo é inserido pelo usuário via onboarding/settings:

- **Meta/Facebook**: Access Token inserido no onboarding (step Meta)
- **Anthropic (Claude)**: API Key inserida no onboarding (step Claude)
- **Pipedrive**: API Token inserido no onboarding
- **Shopify**: Store URL + Access Token inseridos no onboarding
- **HubSpot**: Access Token inserido no onboarding

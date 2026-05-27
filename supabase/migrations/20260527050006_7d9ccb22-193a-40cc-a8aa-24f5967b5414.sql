
CREATE OR REPLACE FUNCTION public.update_business_context_timestamp()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE OR REPLACE FUNCTION public.update_integrations_timestamp()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql SET search_path = public;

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
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_business_context TO authenticated;
GRANT ALL ON public.user_business_context TO service_role;
ALTER TABLE public.user_business_context ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own business context" ON public.user_business_context FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_business_context_updated_at BEFORE UPDATE ON public.user_business_context FOR EACH ROW EXECUTE FUNCTION public.update_business_context_timestamp();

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
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_integrations TO authenticated;
GRANT ALL ON public.user_integrations TO service_role;
ALTER TABLE public.user_integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own integrations" ON public.user_integrations FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER trg_integrations_updated_at BEFORE UPDATE ON public.user_integrations FOR EACH ROW EXECUTE FUNCTION public.update_integrations_timestamp();

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

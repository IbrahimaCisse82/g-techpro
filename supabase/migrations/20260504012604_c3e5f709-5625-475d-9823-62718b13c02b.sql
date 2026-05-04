
-- =========== P3: PUSH SUBSCRIPTIONS ===========
CREATE TABLE public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  company_id UUID,
  endpoint TEXT NOT NULL UNIQUE,
  keys_p256dh TEXT NOT NULL,
  keys_auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own push subs" ON public.push_subscriptions
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Super admin all push" ON public.push_subscriptions
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role));

CREATE POLICY "restrict_push_subs_tenant" ON public.push_subscriptions
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin'::app_role) OR user_id = auth.uid())
  WITH CHECK (has_role(auth.uid(), 'super_admin'::app_role) OR user_id = auth.uid());

CREATE INDEX idx_push_subs_user ON public.push_subscriptions(user_id);

-- =========== P4: QUOTE REVISIONS ===========
ALTER TYPE document_status ADD VALUE IF NOT EXISTS 'en_revision';

ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS revision_comment TEXT;

CREATE TABLE public.quote_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL,
  company_id UUID NOT NULL,
  version INTEGER NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  requested_by_email TEXT,
  snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.quote_revisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can insert revision via token"
  ON public.quote_revisions FOR INSERT TO anon
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.documents d
            WHERE d.id = quote_revisions.document_id
              AND d.validation_token IS NOT NULL
              AND d.type = 'devis'::document_type)
  );

CREATE POLICY "Users view revisions in company"
  ON public.quote_revisions FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()));

CREATE POLICY "Admins manage revisions"
  ON public.quote_revisions FOR ALL TO authenticated
  USING (company_id = get_user_company_id(auth.uid())
         AND (has_role(auth.uid(),'admin_entreprise'::app_role) OR has_role(auth.uid(),'assistant'::app_role)))
  WITH CHECK (company_id = get_user_company_id(auth.uid())
         AND (has_role(auth.uid(),'admin_entreprise'::app_role) OR has_role(auth.uid(),'assistant'::app_role)));

CREATE POLICY "Super admins manage all revisions"
  ON public.quote_revisions FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'super_admin'::app_role));

CREATE POLICY "restrict_quote_revisions_tenant" ON public.quote_revisions
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin'::app_role) OR company_id = get_user_company_id(auth.uid()))
  WITH CHECK (has_role(auth.uid(),'super_admin'::app_role) OR company_id = get_user_company_id(auth.uid()));

-- =========== P5: TECHNICIAN UNAVAILABILITIES ===========
CREATE TABLE public.technician_unavailabilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  company_id UUID NOT NULL,
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  type TEXT NOT NULL DEFAULT 'conge',
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_period CHECK (end_at > start_at)
);
ALTER TABLE public.technician_unavailabilities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view unavailabilities in company"
  ON public.technician_unavailabilities FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()));

CREATE POLICY "Tech manage own unavailabilities"
  ON public.technician_unavailabilities FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND company_id = get_user_company_id(auth.uid()));

CREATE POLICY "Admins manage unavailabilities"
  ON public.technician_unavailabilities FOR ALL TO authenticated
  USING (company_id = get_user_company_id(auth.uid())
         AND (has_role(auth.uid(),'admin_entreprise'::app_role) OR has_role(auth.uid(),'assistant'::app_role)))
  WITH CHECK (company_id = get_user_company_id(auth.uid())
         AND (has_role(auth.uid(),'admin_entreprise'::app_role) OR has_role(auth.uid(),'assistant'::app_role)));

CREATE POLICY "Super admin all unavailabilities"
  ON public.technician_unavailabilities FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'super_admin'::app_role));

CREATE POLICY "restrict_unavailabilities_tenant" ON public.technician_unavailabilities
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin'::app_role) OR company_id = get_user_company_id(auth.uid()))
  WITH CHECK (has_role(auth.uid(),'super_admin'::app_role) OR company_id = get_user_company_id(auth.uid()));

CREATE INDEX idx_unavail_user_period ON public.technician_unavailabilities(user_id, start_at, end_at);

-- =========== P6: SUBSCRIPTION PLANS ===========
CREATE TABLE public.subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  max_users INTEGER NOT NULL DEFAULT 0,
  max_interventions_per_month INTEGER NOT NULL DEFAULT 0,
  max_storage_gb INTEGER NOT NULL DEFAULT 1,
  price_monthly BIGINT NOT NULL DEFAULT 0,
  price_yearly BIGINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Plans are viewable by all authenticated"
  ON public.subscription_plans FOR SELECT TO authenticated USING (true);
CREATE POLICY "Super admin manage plans"
  ON public.subscription_plans FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin'::app_role))
  WITH CHECK (has_role(auth.uid(),'super_admin'::app_role));

INSERT INTO public.subscription_plans (name, max_users, max_interventions_per_month, max_storage_gb, price_monthly, price_yearly)
VALUES
  ('Starter', 3, 50, 1, 2900, 29000),
  ('Pro', 10, 300, 10, 9900, 99000),
  ('Enterprise', 999999, 999999, 100, 29900, 299000);

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS plan_id UUID,
  ADD COLUMN IF NOT EXISTS subscription_start DATE,
  ADD COLUMN IF NOT EXISTS subscription_end DATE;

UPDATE public.companies SET plan_id = (SELECT id FROM public.subscription_plans WHERE name='Starter')
  WHERE plan_id IS NULL;

-- Quota helper
CREATE OR REPLACE FUNCTION public.check_intervention_quota(_company_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_max INTEGER; v_count INTEGER;
BEGIN
  SELECT sp.max_interventions_per_month INTO v_max
  FROM companies c JOIN subscription_plans sp ON sp.id = c.plan_id
  WHERE c.id = _company_id;
  IF v_max IS NULL THEN RETURN true; END IF;
  SELECT COUNT(*) INTO v_count FROM interventions
  WHERE company_id = _company_id
    AND created_at >= date_trunc('month', now());
  RETURN v_count < v_max;
END $$;

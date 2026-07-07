-- ============ reminder_rules ============
CREATE TABLE IF NOT EXISTS public.reminder_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  days_after_due INTEGER NOT NULL CHECK (days_after_due >= 0 AND days_after_due <= 365),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (company_id, days_after_due)
);

CREATE INDEX IF NOT EXISTS idx_reminder_rules_company ON public.reminder_rules (company_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reminder_rules TO authenticated;
GRANT ALL ON public.reminder_rules TO service_role;

ALTER TABLE public.reminder_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members read rules"
  ON public.reminder_rules FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.get_user_company_id(auth.uid()) = company_id
  );

CREATE POLICY "Admins manage rules"
  ON public.reminder_rules FOR ALL
  TO authenticated
  USING (
    (public.has_role(auth.uid(), 'super_admin')
     OR (public.has_role(auth.uid(), 'admin_entreprise')
         AND public.get_user_company_id(auth.uid()) = company_id))
  )
  WITH CHECK (
    (public.has_role(auth.uid(), 'super_admin')
     OR (public.has_role(auth.uid(), 'admin_entreprise')
         AND public.get_user_company_id(auth.uid()) = company_id))
  );

CREATE TRIGGER trg_reminder_rules_updated
  BEFORE UPDATE ON public.reminder_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ reminder_logs ============
CREATE TABLE IF NOT EXISTS public.reminder_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_id UUID NOT NULL REFERENCES public.documents(id) ON DELETE CASCADE,
  rule_id UUID REFERENCES public.reminder_rules(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent','failed','skipped')),
  provider_message_id TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, rule_id)
);

CREATE INDEX IF NOT EXISTS idx_reminder_logs_company_sent
  ON public.reminder_logs (company_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_reminder_logs_document
  ON public.reminder_logs (document_id);

GRANT SELECT ON public.reminder_logs TO authenticated;
GRANT ALL ON public.reminder_logs TO service_role;

ALTER TABLE public.reminder_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Company members read logs"
  ON public.reminder_logs FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.get_user_company_id(auth.uid()) = company_id
  );

-- Écriture : service_role uniquement (bypass RLS depuis l'edge function).
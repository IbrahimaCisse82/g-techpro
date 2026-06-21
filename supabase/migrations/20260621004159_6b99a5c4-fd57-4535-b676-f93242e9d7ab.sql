
-- 1. CONTRACTS : reconduction tacite
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS renewal_notice_days INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS last_generated_at TIMESTAMPTZ;

-- 2. SIGNATURES
CREATE TABLE IF NOT EXISTS public.signatures (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.documents(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE CASCADE,
  signer_name TEXT NOT NULL,
  signer_email TEXT,
  signature_data TEXT NOT NULL, -- base64 PNG
  signed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (document_id IS NOT NULL OR contract_id IS NOT NULL)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.signatures TO authenticated;
GRANT ALL ON public.signatures TO service_role;
ALTER TABLE public.signatures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "signatures company access"
  ON public.signatures FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_signatures_document ON public.signatures(document_id);
CREATE INDEX IF NOT EXISTS idx_signatures_contract ON public.signatures(contract_id);

-- 3. CLIENT PORTAL ACCESS
CREATE TABLE IF NOT EXISTS public.client_portal_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  last_login_at TIMESTAMPTZ,
  revoked BOOLEAN NOT NULL DEFAULT false,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_portal_access TO authenticated;
GRANT ALL ON public.client_portal_access TO service_role;
ALTER TABLE public.client_portal_access ENABLE ROW LEVEL SECURITY;

CREATE POLICY "portal access company"
  ON public.client_portal_access FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_portal_access_token ON public.client_portal_access(token);
CREATE INDEX IF NOT EXISTS idx_portal_access_client ON public.client_portal_access(client_id);

-- 4. PORTAL MESSAGES
CREATE TABLE IF NOT EXISTS public.portal_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('client','company')),
  subject TEXT,
  body TEXT NOT NULL,
  attachment_url TEXT,
  read_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_messages TO authenticated;
GRANT ALL ON public.portal_messages TO service_role;
ALTER TABLE public.portal_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "portal messages company"
  ON public.portal_messages FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_portal_messages_client ON public.portal_messages(client_id, created_at DESC);

-- 5. PORTAL REQUESTS (demandes d'intervention soumises depuis le portail)
CREATE TABLE IF NOT EXISTS public.portal_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'normale',
  status TEXT NOT NULL DEFAULT 'nouvelle',
  converted_intervention_id UUID REFERENCES public.interventions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.portal_requests TO authenticated;
GRANT ALL ON public.portal_requests TO service_role;
ALTER TABLE public.portal_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "portal requests company"
  ON public.portal_requests FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(), 'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

-- 6. Trigger updated_at
DROP TRIGGER IF EXISTS trg_portal_access_updated ON public.client_portal_access;
CREATE TRIGGER trg_portal_access_updated BEFORE UPDATE ON public.client_portal_access
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
DROP TRIGGER IF EXISTS trg_portal_requests_updated ON public.portal_requests;
CREATE TRIGGER trg_portal_requests_updated BEFORE UPDATE ON public.portal_requests
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 7. FONCTION : exécution périodique des contrats (cron edge function)
CREATE OR REPLACE FUNCTION public.process_due_contracts()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec RECORD;
  new_id UUID;
  count INTEGER := 0;
BEGIN
  FOR rec IN
    SELECT id FROM public.contracts
    WHERE status = 'actif'
      AND next_due_date <= CURRENT_DATE
      AND (last_generated_at IS NULL OR last_generated_at::date < CURRENT_DATE)
  LOOP
    new_id := public.generate_contract_intervention(rec.id);
    IF new_id IS NOT NULL THEN
      UPDATE public.contracts SET last_generated_at = now() WHERE id = rec.id;
      count := count + 1;
    END IF;
  END LOOP;

  -- Reconduction tacite : contrats qui arrivent à échéance avec auto_renew = true
  UPDATE public.contracts
  SET end_date = end_date + INTERVAL '1 year',
      status = 'actif'
  WHERE auto_renew = true
    AND status = 'actif'
    AND end_date IS NOT NULL
    AND end_date <= CURRENT_DATE + (renewal_notice_days || ' days')::INTERVAL;

  RETURN count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.process_due_contracts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_due_contracts() TO service_role;

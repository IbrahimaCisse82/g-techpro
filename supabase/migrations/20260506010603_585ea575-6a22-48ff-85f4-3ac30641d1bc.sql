
-- ENUMS
CREATE TYPE public.treasury_account_type AS ENUM ('caisse', 'banque', 'mobile_money', 'cheque');
CREATE TYPE public.treasury_movement_type AS ENUM ('encaissement', 'decaissement', 'virement');

-- TABLE: treasury_accounts
CREATE TABLE public.treasury_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  name TEXT NOT NULL,
  type public.treasury_account_type NOT NULL DEFAULT 'caisse',
  account_number TEXT NOT NULL DEFAULT '',
  bank_name TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'XOF',
  initial_balance BIGINT NOT NULL DEFAULT 0,
  current_balance BIGINT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.treasury_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view treasury accounts in company" ON public.treasury_accounts
  FOR SELECT TO authenticated USING (company_id = get_user_company_id(auth.uid()));
CREATE POLICY "Admins manage treasury accounts" ON public.treasury_accounts
  FOR ALL TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) AND (has_role(auth.uid(), 'admin_entreprise') OR has_role(auth.uid(), 'assistant')))
  WITH CHECK (company_id = get_user_company_id(auth.uid()) AND (has_role(auth.uid(), 'admin_entreprise') OR has_role(auth.uid(), 'assistant')));
CREATE POLICY "Super admins all treasury accounts" ON public.treasury_accounts
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'super_admin')) WITH CHECK (has_role(auth.uid(), 'super_admin'));
CREATE POLICY "restrict_treasury_accounts_tenant" ON public.treasury_accounts
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin') OR company_id = get_user_company_id(auth.uid()))
  WITH CHECK (has_role(auth.uid(), 'super_admin') OR company_id = get_user_company_id(auth.uid()));

CREATE TRIGGER trg_treasury_accounts_updated BEFORE UPDATE ON public.treasury_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- TABLE: treasury_movements
CREATE TABLE public.treasury_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  account_id UUID NOT NULL REFERENCES public.treasury_accounts(id) ON DELETE CASCADE,
  destination_account_id UUID REFERENCES public.treasury_accounts(id) ON DELETE SET NULL,
  movement_type public.treasury_movement_type NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  movement_date DATE NOT NULL DEFAULT CURRENT_DATE,
  document_id UUID REFERENCES public.documents(id) ON DELETE SET NULL,
  client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
  payment_method TEXT NOT NULL DEFAULT '',
  reference TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.treasury_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view movements in company" ON public.treasury_movements
  FOR SELECT TO authenticated USING (company_id = get_user_company_id(auth.uid()));
CREATE POLICY "Admins manage treasury movements" ON public.treasury_movements
  FOR ALL TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) AND (has_role(auth.uid(), 'admin_entreprise') OR has_role(auth.uid(), 'assistant')))
  WITH CHECK (company_id = get_user_company_id(auth.uid()) AND (has_role(auth.uid(), 'admin_entreprise') OR has_role(auth.uid(), 'assistant')));
CREATE POLICY "Super admins all treasury movements" ON public.treasury_movements
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'super_admin')) WITH CHECK (has_role(auth.uid(), 'super_admin'));
CREATE POLICY "restrict_treasury_movements_tenant" ON public.treasury_movements
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin') OR company_id = get_user_company_id(auth.uid()))
  WITH CHECK (has_role(auth.uid(), 'super_admin') OR company_id = get_user_company_id(auth.uid()));

CREATE INDEX idx_treasury_movements_account ON public.treasury_movements(account_id);
CREATE INDEX idx_treasury_movements_document ON public.treasury_movements(document_id);
CREATE INDEX idx_treasury_movements_company_date ON public.treasury_movements(company_id, movement_date DESC);

-- FUNCTION: appliquer le mouvement sur le solde + rapprochement facture
CREATE OR REPLACE FUNCTION public.apply_treasury_movement()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_total BIGINT; v_paid BIGINT;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.movement_type = 'encaissement' THEN
      UPDATE treasury_accounts SET current_balance = current_balance + NEW.amount, updated_at = now() WHERE id = NEW.account_id;
    ELSIF NEW.movement_type = 'decaissement' THEN
      UPDATE treasury_accounts SET current_balance = current_balance - NEW.amount, updated_at = now() WHERE id = NEW.account_id;
    ELSIF NEW.movement_type = 'virement' AND NEW.destination_account_id IS NOT NULL THEN
      UPDATE treasury_accounts SET current_balance = current_balance - NEW.amount, updated_at = now() WHERE id = NEW.account_id;
      UPDATE treasury_accounts SET current_balance = current_balance + NEW.amount, updated_at = now() WHERE id = NEW.destination_account_id;
    END IF;

    -- Rapprochement facture : si encaissement lié, vérifier si total payé >= total
    IF NEW.movement_type = 'encaissement' AND NEW.document_id IS NOT NULL THEN
      SELECT total INTO v_total FROM documents WHERE id = NEW.document_id;
      SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM treasury_movements
        WHERE document_id = NEW.document_id AND movement_type = 'encaissement';
      IF v_paid >= v_total THEN
        UPDATE documents SET payment_status = 'paye', updated_at = now() WHERE id = NEW.document_id;
      ELSIF v_paid > 0 THEN
        UPDATE documents SET payment_status = 'partiel', updated_at = now() WHERE id = NEW.document_id;
      END IF;
    END IF;
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.movement_type = 'encaissement' THEN
      UPDATE treasury_accounts SET current_balance = current_balance - OLD.amount, updated_at = now() WHERE id = OLD.account_id;
    ELSIF OLD.movement_type = 'decaissement' THEN
      UPDATE treasury_accounts SET current_balance = current_balance + OLD.amount, updated_at = now() WHERE id = OLD.account_id;
    ELSIF OLD.movement_type = 'virement' AND OLD.destination_account_id IS NOT NULL THEN
      UPDATE treasury_accounts SET current_balance = current_balance + OLD.amount WHERE id = OLD.account_id;
      UPDATE treasury_accounts SET current_balance = current_balance - OLD.amount WHERE id = OLD.destination_account_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER trg_apply_treasury_movement
  AFTER INSERT OR DELETE ON public.treasury_movements
  FOR EACH ROW EXECUTE FUNCTION public.apply_treasury_movement();

-- Init solde courant = solde initial à la création
CREATE OR REPLACE FUNCTION public.init_treasury_balance()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.current_balance = 0 AND NEW.initial_balance <> 0 THEN
    NEW.current_balance := NEW.initial_balance;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER trg_init_treasury_balance BEFORE INSERT ON public.treasury_accounts
  FOR EACH ROW EXECUTE FUNCTION public.init_treasury_balance();

-- 1. Intervention terminée => rapport obligatoire
CREATE OR REPLACE FUNCTION public.enforce_intervention_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'terminee'
     AND (NEW.rapport_json IS NULL OR NEW.rapport_json = '{}'::jsonb OR NEW.rapport_json = 'null'::jsonb) THEN
    RAISE EXCEPTION 'Impossible de terminer l''intervention sans rapport d''intervention rempli.';
  END IF;
  IF NEW.status = 'terminee' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := now();
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_intervention_report() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_intervention_report ON public.interventions;
CREATE TRIGGER trg_enforce_intervention_report
BEFORE INSERT OR UPDATE ON public.interventions
FOR EACH ROW EXECUTE FUNCTION public.enforce_intervention_report();

-- 2. Facture liée à une intervention => intervention terminée + rapport
CREATE OR REPLACE FUNCTION public.enforce_invoice_requires_report()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status intervention_status; v_report jsonb;
BEGIN
  IF NEW.type = 'facture' AND NEW.status IN ('envoye','valide') AND NEW.intervention_id IS NOT NULL THEN
    SELECT status, rapport_json INTO v_status, v_report
      FROM public.interventions WHERE id = NEW.intervention_id;
    IF v_status IS DISTINCT FROM 'terminee'
       OR v_report IS NULL OR v_report = '{}'::jsonb OR v_report = 'null'::jsonb THEN
      RAISE EXCEPTION 'Facturation impossible : l''intervention liée doit être terminée avec un rapport rempli.';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_invoice_requires_report() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_invoice_requires_report ON public.documents;
CREATE TRIGGER trg_enforce_invoice_requires_report
BEFORE INSERT OR UPDATE ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.enforce_invoice_requires_report();

-- 3. Dépense payée => compte de trésorerie + date de paiement
CREATE OR REPLACE FUNCTION public.enforce_expense_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'paye' THEN
    IF NEW.treasury_account_id IS NULL THEN
      RAISE EXCEPTION 'Dépense payée : un compte de trésorerie est obligatoire.';
    END IF;
    IF NEW.paid_date IS NULL THEN NEW.paid_date := CURRENT_DATE; END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enforce_expense_payment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_expense_payment ON public.expenses;
CREATE TRIGGER trg_enforce_expense_payment
BEFORE INSERT OR UPDATE ON public.expenses
FOR EACH ROW EXECUTE FUNCTION public.enforce_expense_payment();
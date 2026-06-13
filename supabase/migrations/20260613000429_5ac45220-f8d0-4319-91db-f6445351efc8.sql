-- Catégories
CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text DEFAULT '#6366f1',
  icon text DEFAULT 'tag',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, name)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expense_categories TO authenticated;
GRANT ALL ON public.expense_categories TO service_role;
ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cat company access" ON public.expense_categories FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  contact_name text,
  email text,
  phone text,
  address text,
  siret text,
  iban text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "sup company access" ON public.suppliers FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

CREATE TYPE public.expense_status AS ENUM ('brouillon','a_payer','paye','rejete');
CREATE TYPE public.expense_recurrence AS ENUM ('aucune','mensuelle','trimestrielle','annuelle');

CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  category_id uuid REFERENCES public.expense_categories(id) ON DELETE SET NULL,
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  treasury_account_id uuid REFERENCES public.treasury_accounts(id) ON DELETE SET NULL,
  number text,
  title text NOT NULL,
  description text,
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,
  paid_date date,
  amount_ht bigint NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 20.00,
  tax_amount bigint NOT NULL DEFAULT 0,
  amount_ttc bigint NOT NULL DEFAULT 0,
  status public.expense_status NOT NULL DEFAULT 'brouillon',
  payment_method text,
  receipt_url text,
  recurrence public.expense_recurrence NOT NULL DEFAULT 'aucune',
  recurrence_next_date date,
  parent_expense_id uuid REFERENCES public.expenses(id) ON DELETE SET NULL,
  intervention_id uuid REFERENCES public.interventions(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ocr_raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_expenses_company_date ON public.expenses(company_id, expense_date DESC);
CREATE INDEX idx_expenses_status ON public.expenses(status);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "exp company access" ON public.expenses FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin') OR company_id = public.get_user_company_id(auth.uid()))
  WITH CHECK (public.has_role(auth.uid(),'super_admin') OR company_id = public.get_user_company_id(auth.uid()));

CREATE TRIGGER trg_expenses_uat BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_suppliers_uat BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_cat_uat BEFORE UPDATE ON public.expense_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.create_treasury_for_expense()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'paye' AND NEW.treasury_account_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'paye') THEN
    INSERT INTO public.treasury_movements
      (company_id, account_id, movement_type, amount, movement_date, payment_method, reference, description, created_by)
    VALUES
      (NEW.company_id, NEW.treasury_account_id, 'decaissement', NEW.amount_ttc,
       COALESCE(NEW.paid_date, CURRENT_DATE), COALESCE(NEW.payment_method,'autre'),
       COALESCE(NEW.number, NEW.title), 'Dépense : ' || NEW.title, NEW.created_by);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_expense_treasury AFTER INSERT OR UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.create_treasury_for_expense();

-- Storage policies pour bucket 'receipts'
CREATE POLICY "receipts read own company" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text);
CREATE POLICY "receipts insert own company" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'receipts' AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text);
CREATE POLICY "receipts delete own company" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'receipts' AND (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text);
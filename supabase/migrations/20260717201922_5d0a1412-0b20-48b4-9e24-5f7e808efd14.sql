
-- Ajouter 'bon_commande' à l'enum document_type si absent (pour numérotation)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum WHERE enumlabel = 'bon_commande' AND enumtypid = (SELECT oid FROM pg_type WHERE typname='document_type')) THEN
    ALTER TYPE public.document_type ADD VALUE 'bon_commande';
  END IF;
END $$;

-- Statut BC
DO $$ BEGIN
  CREATE TYPE public.purchase_order_status AS ENUM ('brouillon','envoye','recu_partiel','recu','annule');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  number TEXT NOT NULL,
  status public.purchase_order_status NOT NULL DEFAULT 'brouillon',
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date DATE,
  received_date DATE,
  subtotal BIGINT NOT NULL DEFAULT 0,
  tax_rate NUMERIC(5,2) NOT NULL DEFAULT 20,
  tax_amount BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  expense_id UUID REFERENCES public.expenses(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_orders TO authenticated;
GRANT ALL ON public.purchase_orders TO service_role;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "po_company_read" ON public.purchase_orders FOR SELECT TO authenticated
  USING (has_role(auth.uid(),'super_admin') OR company_id = get_user_company_id(auth.uid()));
CREATE POLICY "po_company_write" ON public.purchase_orders FOR ALL TO authenticated
  USING (has_role(auth.uid(),'super_admin') OR company_id = get_user_company_id(auth.uid()))
  WITH CHECK (has_role(auth.uid(),'super_admin') OR company_id = get_user_company_id(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_po_company ON public.purchase_orders(company_id);
CREATE INDEX IF NOT EXISTS idx_po_supplier ON public.purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_po_status ON public.purchase_orders(status);

CREATE TRIGGER trg_po_updated BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Lignes
CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  stock_item_id UUID REFERENCES public.stock_items(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL DEFAULT 1,
  unit_price BIGINT NOT NULL DEFAULT 0,
  total BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_order_items TO authenticated;
GRANT ALL ON public.purchase_order_items TO service_role;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "poi_via_parent" ON public.purchase_order_items FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = purchase_order_id
    AND (has_role(auth.uid(),'super_admin') OR po.company_id = get_user_company_id(auth.uid()))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.purchase_orders po WHERE po.id = purchase_order_id
    AND (has_role(auth.uid(),'super_admin') OR po.company_id = get_user_company_id(auth.uid()))));

CREATE INDEX IF NOT EXISTS idx_poi_po ON public.purchase_order_items(purchase_order_id);
CREATE INDEX IF NOT EXISTS idx_poi_stock ON public.purchase_order_items(stock_item_id);

-- Fonction : numéro BC
CREATE OR REPLACE FUNCTION public.next_po_number(_company_id UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_year INT := EXTRACT(YEAR FROM CURRENT_DATE)::INT;
        v_next INT;
BEGIN
  IF NOT (has_role(auth.uid(),'super_admin') OR get_user_company_id(auth.uid()) = _company_id) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  INSERT INTO public.invoice_sequences (company_id, doc_type, year, last_number)
    VALUES (_company_id, 'bon_commande', v_year, 1)
    ON CONFLICT (company_id, doc_type, year)
      DO UPDATE SET last_number = invoice_sequences.last_number + 1
    RETURNING last_number INTO v_next;
  RETURN 'BC-' || v_year || '-' || LPAD(v_next::TEXT, 5, '0');
END $$;

-- Fonction : réception d'un BC → stock + dépense
CREATE OR REPLACE FUNCTION public.receive_purchase_order(_po_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  po RECORD;
  it RECORD;
  v_expense_id UUID;
  v_supplier_name TEXT;
BEGIN
  SELECT * INTO po FROM public.purchase_orders WHERE id = _po_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'BC introuvable'; END IF;
  IF NOT (has_role(auth.uid(),'super_admin') OR get_user_company_id(auth.uid()) = po.company_id) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  IF po.status = 'recu' THEN RAISE EXCEPTION 'BC déjà réceptionné'; END IF;

  -- Créer les mouvements de stock pour chaque ligne liée à un article
  FOR it IN SELECT * FROM public.purchase_order_items WHERE purchase_order_id = _po_id AND stock_item_id IS NOT NULL LOOP
    INSERT INTO public.stock_movements (company_id, stock_item_id, user_id, movement_type, quantity, notes)
    VALUES (po.company_id, it.stock_item_id, auth.uid(), 'entree', it.quantity, 'Réception BC ' || po.number);
  END LOOP;

  -- Créer une dépense associée si pas déjà présente
  IF po.expense_id IS NULL THEN
    SELECT name INTO v_supplier_name FROM public.suppliers WHERE id = po.supplier_id;
    INSERT INTO public.expenses (company_id, supplier_id, number, title, expense_date,
      amount_ht, tax_rate, tax_amount, amount_ttc, status, created_by)
    VALUES (po.company_id, po.supplier_id,
      REPLACE(po.number, 'BC-', 'ACH-'),
      'Achat ' || COALESCE(v_supplier_name,'fournisseur') || ' (' || po.number || ')',
      CURRENT_DATE, po.subtotal, po.tax_rate, po.tax_amount, po.total,
      'a_payer', auth.uid())
    RETURNING id INTO v_expense_id;
  ELSE
    v_expense_id := po.expense_id;
  END IF;

  UPDATE public.purchase_orders
    SET status = 'recu', received_date = CURRENT_DATE, expense_id = v_expense_id, updated_at = now()
    WHERE id = _po_id;

  RETURN v_expense_id;
END $$;

REVOKE ALL ON FUNCTION public.receive_purchase_order(UUID) FROM public;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.next_po_number(UUID) FROM public;
GRANT EXECUTE ON FUNCTION public.next_po_number(UUID) TO authenticated;

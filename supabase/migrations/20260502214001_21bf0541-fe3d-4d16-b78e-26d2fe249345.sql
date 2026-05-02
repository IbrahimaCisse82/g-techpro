-- ============ STOCK ============
CREATE TABLE public.stock_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  reference TEXT NOT NULL DEFAULT '',
  designation TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'u',
  quantity NUMERIC NOT NULL DEFAULT 0,
  threshold NUMERIC NOT NULL DEFAULT 5,
  unit_price BIGINT NOT NULL DEFAULT 0,
  supplier TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.stock_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view stock in company" ON public.stock_items FOR SELECT TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()));
CREATE POLICY "Admins manage stock" ON public.stock_items FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()) AND (public.has_role(auth.uid(),'admin_entreprise') OR public.has_role(auth.uid(),'assistant')))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()) AND (public.has_role(auth.uid(),'admin_entreprise') OR public.has_role(auth.uid(),'assistant')));
CREATE POLICY "Super admins manage all stock" ON public.stock_items FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TABLE public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  stock_item_id UUID NOT NULL,
  intervention_id UUID,
  user_id UUID,
  movement_type TEXT NOT NULL DEFAULT 'sortie', -- 'entree' | 'sortie' | 'ajustement'
  quantity NUMERIC NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view movements in company" ON public.stock_movements FOR SELECT TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()));
CREATE POLICY "Staff create movements" ON public.stock_movements FOR INSERT TO authenticated
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()));
CREATE POLICY "Admins manage movements" ON public.stock_movements FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()) AND (public.has_role(auth.uid(),'admin_entreprise') OR public.has_role(auth.uid(),'super_admin')))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()) AND (public.has_role(auth.uid(),'admin_entreprise') OR public.has_role(auth.uid(),'super_admin')));

-- Trigger: update stock quantity on movement
CREATE OR REPLACE FUNCTION public.apply_stock_movement()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_new NUMERIC; v_thr NUMERIC; v_des TEXT; v_co UUID;
BEGIN
  IF NEW.movement_type = 'entree' THEN
    UPDATE public.stock_items SET quantity = quantity + NEW.quantity, updated_at = now()
      WHERE id = NEW.stock_item_id RETURNING quantity, threshold, designation, company_id INTO v_new, v_thr, v_des, v_co;
  ELSIF NEW.movement_type = 'sortie' THEN
    UPDATE public.stock_items SET quantity = quantity - NEW.quantity, updated_at = now()
      WHERE id = NEW.stock_item_id RETURNING quantity, threshold, designation, company_id INTO v_new, v_thr, v_des, v_co;
  ELSE
    UPDATE public.stock_items SET quantity = NEW.quantity, updated_at = now()
      WHERE id = NEW.stock_item_id RETURNING quantity, threshold, designation, company_id INTO v_new, v_thr, v_des, v_co;
  END IF;
  IF v_new IS NOT NULL AND v_new <= v_thr THEN
    INSERT INTO public.notifications (company_id, title, body, type)
    VALUES (v_co, '⚠️ Stock bas : ' || v_des, 'Quantité restante : ' || v_new || ' (seuil ' || v_thr || ')', 'stock');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_stock_movement AFTER INSERT ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.apply_stock_movement();

-- ============ CONTRACTS ============
CREATE TABLE public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL,
  client_id UUID NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  frequency TEXT NOT NULL DEFAULT 'mensuel', -- mensuel|trimestriel|semestriel|annuel
  next_due_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE,
  amount_ht BIGINT NOT NULL DEFAULT 0,
  default_assigned_to UUID,
  intervention_type TEXT NOT NULL DEFAULT 'Maintenance',
  status TEXT NOT NULL DEFAULT 'actif', -- actif|suspendu|termine
  auto_generate BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view contracts in company" ON public.contracts FOR SELECT TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()));
CREATE POLICY "Admins manage contracts" ON public.contracts FOR ALL TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()) AND (public.has_role(auth.uid(),'admin_entreprise') OR public.has_role(auth.uid(),'assistant')))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()) AND (public.has_role(auth.uid(),'admin_entreprise') OR public.has_role(auth.uid(),'assistant')));
CREATE POLICY "Super admins manage all contracts" ON public.contracts FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

CREATE TRIGGER trg_contracts_updated BEFORE UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER trg_stock_items_updated BEFORE UPDATE ON public.stock_items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============ TECHNICIAN LOCATIONS ============
CREATE TABLE public.technician_locations (
  user_id UUID PRIMARY KEY,
  company_id UUID NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  accuracy NUMERIC,
  is_sharing BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.technician_locations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users view locations in company" ON public.technician_locations FOR SELECT TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()));
CREATE POLICY "Tech upserts own location" ON public.technician_locations FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND company_id = public.get_user_company_id(auth.uid()));
CREATE POLICY "Tech updates own location" ON public.technician_locations FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Tech deletes own location" ON public.technician_locations FOR DELETE TO authenticated
  USING (user_id = auth.uid());
CREATE POLICY "Super admins manage all locations" ON public.technician_locations FOR ALL TO authenticated
  USING (public.has_role(auth.uid(),'super_admin')) WITH CHECK (public.has_role(auth.uid(),'super_admin'));

ALTER TABLE public.technician_locations REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.technician_locations;

-- ============ Function: generate next intervention from contract ============
CREATE OR REPLACE FUNCTION public.generate_contract_intervention(_contract_id UUID)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c RECORD; new_id UUID; interval_step INTERVAL;
BEGIN
  SELECT * INTO c FROM public.contracts WHERE id = _contract_id;
  IF NOT FOUND OR c.status <> 'actif' THEN RETURN NULL; END IF;
  INSERT INTO public.interventions (company_id, client_id, assigned_to, title, type, service_type, description, status, scheduled_at)
  VALUES (c.company_id, c.client_id, c.default_assigned_to,
    c.title || ' (contrat ' || c.frequency || ')', c.intervention_type, 'depannage',
    c.description, 'planifiee', c.next_due_date::timestamptz)
  RETURNING id INTO new_id;
  interval_step := CASE c.frequency
    WHEN 'mensuel' THEN INTERVAL '1 month'
    WHEN 'trimestriel' THEN INTERVAL '3 months'
    WHEN 'semestriel' THEN INTERVAL '6 months'
    WHEN 'annuel' THEN INTERVAL '1 year'
    ELSE INTERVAL '1 month' END;
  UPDATE public.contracts SET next_due_date = next_due_date + interval_step,
    status = CASE WHEN end_date IS NOT NULL AND next_due_date + interval_step > end_date THEN 'termine' ELSE 'actif' END
    WHERE id = _contract_id;
  RETURN new_id;
END $$;
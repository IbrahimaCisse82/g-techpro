-- Idempotent P0 hardening — uses DO blocks to skip existing constraints

DO $$ BEGIN
  -- FK manquantes
  BEGIN ALTER TABLE public.contracts ADD CONSTRAINT contracts_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.contracts ADD CONSTRAINT contracts_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE RESTRICT; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.contracts ADD CONSTRAINT contracts_default_assigned_to_fkey FOREIGN KEY (default_assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.quote_revisions ADD CONSTRAINT quote_revisions_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.documents(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.quote_revisions ADD CONSTRAINT quote_revisions_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_items ADD CONSTRAINT stock_items_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_stock_item_id_fkey FOREIGN KEY (stock_item_id) REFERENCES public.stock_items(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_intervention_id_fkey FOREIGN KEY (intervention_id) REFERENCES public.interventions(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_movements ADD CONSTRAINT stock_movements_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.treasury_accounts ADD CONSTRAINT treasury_accounts_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.treasury_movements ADD CONSTRAINT treasury_movements_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.treasury_movements ADD CONSTRAINT treasury_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.activity_logs ADD CONSTRAINT activity_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.activity_logs ADD CONSTRAINT activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_subs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_subs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.technician_locations ADD CONSTRAINT tech_loc_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.technician_locations ADD CONSTRAINT tech_loc_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.technician_unavailabilities ADD CONSTRAINT tech_unav_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.technician_unavailabilities ADD CONSTRAINT tech_unav_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.companies ADD CONSTRAINT companies_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.subscription_plans(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END;

  -- CHECK constraints
  BEGIN ALTER TABLE public.documents ADD CONSTRAINT documents_total_positive CHECK (total >= 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.documents ADD CONSTRAINT documents_subtotal_positive CHECK (subtotal >= 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.documents ADD CONSTRAINT documents_tax_amount_positive CHECK (tax_amount >= 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.documents ADD CONSTRAINT documents_tax_rate_valid CHECK (tax_rate >= 0 AND tax_rate <= 100); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.line_items ADD CONSTRAINT line_items_qty_positive CHECK (quantity > 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.line_items ADD CONSTRAINT line_items_unit_price_positive CHECK (unit_price >= 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.treasury_movements ADD CONSTRAINT treasury_mov_amount_positive CHECK (amount > 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.treasury_movements ADD CONSTRAINT treasury_mov_transfer_dest CHECK (movement_type <> 'virement' OR (destination_account_id IS NOT NULL AND destination_account_id <> account_id)); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_items ADD CONSTRAINT stock_items_qty_positive CHECK (quantity >= 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER TABLE public.stock_items ADD CONSTRAINT stock_items_threshold_positive CHECK (threshold >= 0); EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;

-- Index (idempotent)
CREATE INDEX IF NOT EXISTS idx_clients_company         ON public.clients(company_id);
CREATE INDEX IF NOT EXISTS idx_interventions_company   ON public.interventions(company_id);
CREATE INDEX IF NOT EXISTS idx_interventions_client    ON public.interventions(client_id);
CREATE INDEX IF NOT EXISTS idx_interventions_assigned  ON public.interventions(assigned_to);
CREATE INDEX IF NOT EXISTS idx_interventions_scheduled ON public.interventions(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_documents_company       ON public.documents(company_id);
CREATE INDEX IF NOT EXISTS idx_documents_client        ON public.documents(client_id);
CREATE INDEX IF NOT EXISTS idx_documents_intervention  ON public.documents(intervention_id);
CREATE INDEX IF NOT EXISTS idx_documents_status        ON public.documents(status);
CREATE INDEX IF NOT EXISTS idx_documents_token         ON public.documents(validation_token) WHERE validation_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_line_items_doc          ON public.line_items(document_id);
CREATE INDEX IF NOT EXISTS idx_stock_items_company     ON public.stock_items(company_id);
CREATE INDEX IF NOT EXISTS idx_stock_mov_company       ON public.stock_movements(company_id);
CREATE INDEX IF NOT EXISTS idx_stock_mov_item          ON public.stock_movements(stock_item_id);
CREATE INDEX IF NOT EXISTS idx_treasury_acc_company    ON public.treasury_accounts(company_id);
CREATE INDEX IF NOT EXISTS idx_treasury_mov_company    ON public.treasury_movements(company_id);
CREATE INDEX IF NOT EXISTS idx_treasury_mov_account    ON public.treasury_movements(account_id);
CREATE INDEX IF NOT EXISTS idx_treasury_mov_doc        ON public.treasury_movements(document_id);
CREATE INDEX IF NOT EXISTS idx_treasury_mov_date       ON public.treasury_movements(movement_date DESC);
CREATE INDEX IF NOT EXISTS idx_notif_user              ON public.notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_notif_company           ON public.notifications(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conv           ON public.messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_company        ON public.activity_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contracts_company       ON public.contracts(company_id);
CREATE INDEX IF NOT EXISTS idx_contracts_next_due      ON public.contracts(next_due_date) WHERE status = 'actif';
CREATE INDEX IF NOT EXISTS idx_profiles_company        ON public.profiles(company_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user         ON public.user_roles(user_id);

-- Soft delete documents
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_documents_not_deleted ON public.documents(company_id) WHERE deleted_at IS NULL;

-- Lock emitted invoices
CREATE OR REPLACE FUNCTION public.lock_emitted_invoices()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.type = 'facture' AND OLD.status IN ('envoye','accepte','paye') THEN
    IF NEW.number IS DISTINCT FROM OLD.number OR NEW.total IS DISTINCT FROM OLD.total
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount
       OR NEW.tax_rate IS DISTINCT FROM OLD.tax_rate OR NEW.client_id IS DISTINCT FROM OLD.client_id
       OR NEW.issue_date IS DISTINCT FROM OLD.issue_date OR NEW.type IS DISTINCT FROM OLD.type
    THEN
      RAISE EXCEPTION 'Facture émise verrouillée : seul un avoir peut modifier le montant (facture %)', OLD.number;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_lock_emitted_invoices ON public.documents;
CREATE TRIGGER trg_lock_emitted_invoices BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.lock_emitted_invoices();

CREATE OR REPLACE FUNCTION public.lock_emitted_line_items()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status document_status; v_type document_type;
BEGIN
  SELECT status, type INTO v_status, v_type
    FROM public.documents WHERE id = COALESCE(NEW.document_id, OLD.document_id);
  IF v_type = 'facture' AND v_status IN ('envoye','accepte','paye') THEN
    RAISE EXCEPTION 'Lignes verrouillées : facture déjà émise';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

DROP TRIGGER IF EXISTS trg_lock_line_items ON public.line_items;
CREATE TRIGGER trg_lock_line_items BEFORE INSERT OR UPDATE OR DELETE ON public.line_items
  FOR EACH ROW EXECUTE FUNCTION public.lock_emitted_line_items();

-- Invoice sequences (anti-fraude)
CREATE TABLE IF NOT EXISTS public.invoice_sequences (
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  doc_type   document_type NOT NULL,
  year       INT NOT NULL,
  last_number INT NOT NULL DEFAULT 0,
  PRIMARY KEY (company_id, doc_type, year)
);
GRANT SELECT ON public.invoice_sequences TO authenticated;
GRANT ALL ON public.invoice_sequences TO service_role;
ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view sequences in company" ON public.invoice_sequences;
CREATE POLICY "Users view sequences in company"
  ON public.invoice_sequences FOR SELECT TO authenticated
  USING (company_id = get_user_company_id(auth.uid()) OR has_role(auth.uid(), 'super_admin'));

DROP POLICY IF EXISTS restrict_seq_tenant ON public.invoice_sequences;
CREATE POLICY restrict_seq_tenant ON public.invoice_sequences AS RESTRICTIVE FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'super_admin') OR company_id = get_user_company_id(auth.uid()))
  WITH CHECK (has_role(auth.uid(), 'super_admin') OR company_id = get_user_company_id(auth.uid()));

CREATE OR REPLACE FUNCTION public.next_document_number(_company_id UUID, _type document_type)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_year INT := EXTRACT(YEAR FROM CURRENT_DATE)::INT;
        v_next INT; v_prefix TEXT;
BEGIN
  IF NOT (has_role(auth.uid(), 'super_admin') OR get_user_company_id(auth.uid()) = _company_id) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  INSERT INTO public.invoice_sequences (company_id, doc_type, year, last_number)
    VALUES (_company_id, _type, v_year, 1)
    ON CONFLICT (company_id, doc_type, year)
      DO UPDATE SET last_number = invoice_sequences.last_number + 1
    RETURNING last_number INTO v_next;
  v_prefix := CASE _type WHEN 'facture' THEN 'FAC' WHEN 'devis' THEN 'DEV' WHEN 'avoir' THEN 'AVO' ELSE 'DOC' END;
  RETURN v_prefix || '-' || v_year || '-' || LPAD(v_next::TEXT, 5, '0');
END $$;

REVOKE ALL ON FUNCTION public.next_document_number(UUID, document_type) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.next_document_number(UUID, document_type) TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_invoice_sequences()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.last_number < OLD.last_number THEN
    RAISE EXCEPTION 'Numérotation strictement croissante : régression interdite';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_protect_seq ON public.invoice_sequences;
CREATE TRIGGER trg_protect_seq BEFORE UPDATE ON public.invoice_sequences
  FOR EACH ROW EXECUTE FUNCTION public.protect_invoice_sequences();

-- Expiration des tokens devis
ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS validation_token_expires_at TIMESTAMPTZ;

DROP POLICY IF EXISTS "Anyone can view document by validation token" ON public.documents;
CREATE POLICY "Anyone can view document by validation token"
  ON public.documents FOR SELECT TO anon
  USING (validation_token IS NOT NULL
    AND (validation_token_expires_at IS NULL OR validation_token_expires_at > now()));

DROP POLICY IF EXISTS "Anyone can validate devis by token" ON public.documents;
CREATE POLICY "Anyone can validate devis by token"
  ON public.documents FOR UPDATE TO anon
  USING (validation_token IS NOT NULL AND type = 'devis'
    AND (validation_token_expires_at IS NULL OR validation_token_expires_at > now()))
  WITH CHECK (validation_token IS NOT NULL AND type = 'devis'
    AND (validation_token_expires_at IS NULL OR validation_token_expires_at > now()));

-- =========================================================
-- P1 : RESTRICTIVE policies for cross-tenant isolation
-- These policies are AND-ed with existing PERMISSIVE policies.
-- A row is accessible only if BOTH at least one PERMISSIVE allows
-- AND ALL RESTRICTIVE policies pass.
-- =========================================================

-- Helper already exists: public.get_user_company_id(uuid), public.has_role(uuid, app_role)

-- COMPANIES ---------------------------------------------------------
CREATE POLICY "restrict_companies_tenant"
  ON public.companies AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR id = public.get_user_company_id(auth.uid())
  );

-- PROFILES ----------------------------------------------------------
CREATE POLICY "restrict_profiles_tenant"
  ON public.profiles AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR user_id = auth.uid()
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR user_id = auth.uid()
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- CLIENTS -----------------------------------------------------------
CREATE POLICY "restrict_clients_tenant"
  ON public.clients AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- INTERVENTIONS -----------------------------------------------------
CREATE POLICY "restrict_interventions_tenant"
  ON public.interventions AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- DOCUMENTS ---------------------------------------------------------
-- Authenticated users restricted to their company.
-- Anonymous validation by token is on a separate role (anon), not affected.
CREATE POLICY "restrict_documents_tenant"
  ON public.documents AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- CONTRACTS ---------------------------------------------------------
CREATE POLICY "restrict_contracts_tenant"
  ON public.contracts AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- STOCK_ITEMS -------------------------------------------------------
CREATE POLICY "restrict_stock_items_tenant"
  ON public.stock_items AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- STOCK_MOVEMENTS ---------------------------------------------------
CREATE POLICY "restrict_stock_movements_tenant"
  ON public.stock_movements AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- CONVERSATIONS -----------------------------------------------------
CREATE POLICY "restrict_conversations_tenant"
  ON public.conversations AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- MESSAGES (no company_id column → restrict via parent conversation) -
CREATE POLICY "restrict_messages_tenant"
  ON public.messages AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = messages.conversation_id
        AND c.company_id = public.get_user_company_id(auth.uid())
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR (
      sender_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.conversations c
        WHERE c.id = messages.conversation_id
          AND c.company_id = public.get_user_company_id(auth.uid())
      )
    )
  );

-- NOTIFICATIONS -----------------------------------------------------
CREATE POLICY "restrict_notifications_tenant"
  ON public.notifications AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- ACTIVITY_LOGS -----------------------------------------------------
CREATE POLICY "restrict_activity_logs_tenant"
  ON public.activity_logs AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  );

-- TECHNICIAN_LOCATIONS ---------------------------------------------
CREATE POLICY "restrict_tech_locations_tenant"
  ON public.technician_locations AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR company_id = public.get_user_company_id(auth.uid())
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR (user_id = auth.uid() AND company_id = public.get_user_company_id(auth.uid()))
  );

-- LINE_ITEMS (via parent document) ---------------------------------
CREATE POLICY "restrict_line_items_tenant"
  ON public.line_items AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = line_items.document_id
        AND d.company_id = public.get_user_company_id(auth.uid())
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.documents d
      WHERE d.id = line_items.document_id
        AND d.company_id = public.get_user_company_id(auth.uid())
    )
  );

-- USER_ROLES (one user can only see/touch roles of users in same company) -
CREATE POLICY "restrict_user_roles_tenant"
  ON public.user_roles AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = user_roles.user_id
        AND p.company_id = public.get_user_company_id(auth.uid())
    )
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'super_admin')
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.user_id = user_roles.user_id
        AND p.company_id = public.get_user_company_id(auth.uid())
    )
  );

-- =========================================================
-- Storage bucket for server-side generated PDFs
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('documents-pdf', 'documents-pdf', false)
ON CONFLICT (id) DO NOTHING;

-- Read access: any user from the same company as the file's company_id folder
-- Path convention: {company_id}/{type}/{document_id}.pdf
CREATE POLICY "users_read_company_pdfs"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'documents-pdf'
    AND (
      public.has_role(auth.uid(), 'super_admin')
      OR (storage.foldername(name))[1] = public.get_user_company_id(auth.uid())::text
    )
  );

-- Only the service role (edge function) writes PDFs, so no INSERT/UPDATE policy
-- for authenticated users is needed. Service role bypasses RLS.

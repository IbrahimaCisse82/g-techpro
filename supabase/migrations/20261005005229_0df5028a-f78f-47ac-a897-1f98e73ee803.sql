-- 0. Correction du verrou des factures émises (statuts inexistants 'accepte'/'paye')
CREATE OR REPLACE FUNCTION public.lock_emitted_invoices()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.type = 'facture' AND OLD.status IN ('envoye','valide') THEN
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

-- 1. Le numéro devient nullable (NULL = brouillon non émis)
ALTER TABLE public.documents ALTER COLUMN number DROP NOT NULL;

-- 2. Les brouillons existants perdent leur numéro provisoire
UPDATE public.documents SET number = NULL WHERE status = 'brouillon';

-- 3. Unicité du numéro émis par entreprise
CREATE UNIQUE INDEX IF NOT EXISTS documents_number_unique
  ON public.documents (company_id, number) WHERE number IS NOT NULL;

-- 4. Un numéro attribué ne peut plus être modifié
CREATE OR REPLACE FUNCTION public.lock_document_number()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.number IS NOT NULL AND (NEW.number IS DISTINCT FROM OLD.number) THEN
    RAISE EXCEPTION 'Le numéro d''un document émis est immuable';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_lock_document_number ON public.documents;
CREATE TRIGGER trg_lock_document_number
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.lock_document_number();

-- 5. Émission d'un document : contrôles + attribution du numéro
CREATE OR REPLACE FUNCTION public.emit_document(_document_id UUID)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_doc public.documents%ROWTYPE;
  v_lines INT;
  v_sum BIGINT;
  v_number TEXT;
BEGIN
  SELECT * INTO v_doc FROM public.documents WHERE id = _document_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document introuvable'; END IF;

  IF NOT (
    has_role(auth.uid(), 'super_admin')
    OR (get_user_company_id(auth.uid()) = v_doc.company_id
        AND get_user_role(auth.uid()) IN ('admin_entreprise', 'assistant'))
  ) THEN
    RAISE EXCEPTION 'Seuls le gérant et l''assistant peuvent émettre un document';
  END IF;

  IF v_doc.status <> 'brouillon' THEN
    RAISE EXCEPTION 'Seul un brouillon peut être émis';
  END IF;

  SELECT COUNT(*), COALESCE(SUM(ROUND(quantity * unit_price)), 0)
    INTO v_lines, v_sum
    FROM public.line_items WHERE document_id = _document_id;

  IF v_lines = 0 THEN
    RAISE EXCEPTION 'Impossible d''émettre un document sans ligne';
  END IF;

  IF v_doc.subtotal <> v_sum
     OR v_doc.total <> v_doc.subtotal + v_doc.tax_amount - v_doc.discount_amount THEN
    RAISE EXCEPTION 'Totaux incohérents avec les lignes du document';
  END IF;

  v_number := public.next_document_number(v_doc.company_id, v_doc.type);

  UPDATE public.documents
    SET number = v_number, status = 'envoye', issue_date = CURRENT_DATE, updated_at = now()
    WHERE id = _document_id;

  RETURN v_number;
END $$;

REVOKE ALL ON FUNCTION public.emit_document(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.emit_document(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.emit_document(uuid) TO service_role;
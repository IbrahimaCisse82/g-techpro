CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.documents ADD COLUMN IF NOT EXISTS issued_at timestamptz, ADD COLUMN IF NOT EXISTS content_hash text, ADD COLUMN IF NOT EXISTS chain_hash text, ADD COLUMN IF NOT EXISTS pdf_hash text, ADD COLUMN IF NOT EXISTS original_document_id uuid REFERENCES public.documents(id);
ALTER TABLE public.activity_logs ADD COLUMN IF NOT EXISTS prev_hash text, ADD COLUMN IF NOT EXISTS row_hash text;

CREATE OR REPLACE FUNCTION public.document_canonical(_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT jsonb_build_object(
    'id', d.id, 'company_id', d.company_id, 'client_id', d.client_id, 'number', d.number, 'type', d.type,
    'subtotal', d.subtotal, 'tax_rate', d.tax_rate, 'tax_amount', d.tax_amount, 'discount_amount', d.discount_amount,
    'total', d.total, 'issue_date', d.issue_date, 'issued_at', d.issued_at,
    'lines', COALESCE((SELECT jsonb_agg(to_jsonb(l) - 'created_at' - 'updated_at' ORDER BY l.id) FROM public.line_items l WHERE l.document_id = d.id), '[]'::jsonb)
  )::text FROM public.documents d WHERE d.id = _id
$$;
REVOKE EXECUTE ON FUNCTION public.document_canonical(uuid) FROM PUBLIC, anon, authenticated;

-- Inaltérabilité des documents émis (vaut aussi pour service_role)
CREATE OR REPLACE FUNCTION public.enforce_document_immutability() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE v_locked boolean;
BEGIN
  v_locked := OLD.number IS NOT NULL AND (
    (OLD.type IN ('facture','avoir') AND OLD.status IN ('envoye','valide','annule'))
    OR (OLD.type = 'devis' AND OLD.status = 'valide'));
  IF NOT v_locked THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Document émis inaltérable : émettez un avoir';
  END IF;
  IF NEW.number IS DISTINCT FROM OLD.number OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.company_id IS DISTINCT FROM OLD.company_id OR NEW.client_id IS DISTINCT FROM OLD.client_id
     OR NEW.subtotal IS DISTINCT FROM OLD.subtotal OR NEW.tax_rate IS DISTINCT FROM OLD.tax_rate
     OR NEW.tax_amount IS DISTINCT FROM OLD.tax_amount OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
     OR NEW.total IS DISTINCT FROM OLD.total OR NEW.issue_date IS DISTINCT FROM OLD.issue_date
     OR NEW.issued_at IS DISTINCT FROM OLD.issued_at OR NEW.notes IS DISTINCT FROM OLD.notes
     OR NEW.content_hash IS DISTINCT FROM OLD.content_hash OR NEW.chain_hash IS DISTINCT FROM OLD.chain_hash
     OR (OLD.pdf_hash IS NOT NULL AND NEW.pdf_hash IS DISTINCT FROM OLD.pdf_hash)
     OR NEW.original_document_id IS DISTINCT FROM OLD.original_document_id THEN
    RAISE EXCEPTION 'Document émis inaltérable : émettez un avoir';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_document_immutability ON public.documents;
CREATE TRIGGER trg_enforce_document_immutability BEFORE UPDATE OR DELETE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.enforce_document_immutability();

CREATE OR REPLACE FUNCTION public.lock_emitted_line_items() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v public.documents%ROWTYPE;
BEGIN
  SELECT * INTO v FROM public.documents WHERE id = COALESCE(NEW.document_id, OLD.document_id);
  IF FOUND AND v.number IS NOT NULL AND (
     (v.type IN ('facture','avoir') AND v.status IN ('envoye','valide','annule'))
     OR (v.type = 'devis' AND v.status = 'valide')) THEN
    RAISE EXCEPTION 'Document émis inaltérable : émettez un avoir';
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;

-- Émission : numéro + empreinte + chaînage
CREATE OR REPLACE FUNCTION public.emit_document(_document_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_doc public.documents%ROWTYPE; v_lines int; v_sum bigint; v_number text; v_content text; v_prev text;
BEGIN
  SELECT * INTO v_doc FROM public.documents WHERE id = _document_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document introuvable'; END IF;
  IF NOT (has_role(auth.uid(), 'super_admin') OR (get_user_company_id(auth.uid()) = v_doc.company_id
      AND get_user_role(auth.uid()) IN ('admin_entreprise','assistant'))) THEN
    RAISE EXCEPTION 'Seuls le gérant et l''assistant peuvent émettre un document';
  END IF;
  IF v_doc.status <> 'brouillon' THEN RAISE EXCEPTION 'Seul un brouillon peut être émis'; END IF;
  SELECT COUNT(*), COALESCE(SUM(ROUND(quantity * unit_price)),0) INTO v_lines, v_sum FROM public.line_items WHERE document_id = _document_id;
  IF v_lines = 0 THEN RAISE EXCEPTION 'Impossible d''émettre un document sans ligne'; END IF;
  IF v_doc.subtotal <> v_sum OR v_doc.total <> v_doc.subtotal + v_doc.tax_amount - v_doc.discount_amount THEN
    RAISE EXCEPTION 'Totaux incohérents avec les lignes du document';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('doc_chain_' || v_doc.company_id::text));
  v_number := public.next_document_number(v_doc.company_id, v_doc.type);
  UPDATE public.documents SET number = v_number, issue_date = CURRENT_DATE, issued_at = now() WHERE id = _document_id;
  v_content := encode(extensions.digest(public.document_canonical(_document_id), 'sha256'), 'hex');
  SELECT chain_hash INTO v_prev FROM public.documents
    WHERE company_id = v_doc.company_id AND chain_hash IS NOT NULL AND id <> _document_id
    ORDER BY issued_at DESC, id DESC LIMIT 1;
  UPDATE public.documents SET content_hash = v_content,
    chain_hash = encode(extensions.digest(v_content || COALESCE(v_prev,''), 'sha256'), 'hex'),
    status = 'envoye', updated_at = now()
  WHERE id = _document_id;
  RETURN v_number;
END $$;
REVOKE EXECUTE ON FUNCTION public.emit_document(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.emit_document(uuid) TO authenticated;

-- Journal d'audit chaîné et append-only
CREATE OR REPLACE FUNCTION public.activity_log_hash(_r public.activity_logs, _prev text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT encode(extensions.digest(jsonb_build_object('id',_r.id,'company_id',_r.company_id,'user_id',_r.user_id,
    'action',_r.action,'table_name',_r.table_name,'record_id',_r.record_id,'details',_r.details,
    'created_at',_r.created_at)::text || COALESCE(_prev,''), 'sha256'), 'hex')
$$;

DO $$
DECLARE r public.activity_logs; v_prev text; v_company uuid := '00000000-0000-0000-0000-000000000000';
BEGIN
  FOR r IN SELECT * FROM public.activity_logs ORDER BY company_id NULLS FIRST, created_at, id LOOP
    IF r.company_id IS DISTINCT FROM v_company THEN v_prev := NULL; v_company := r.company_id; END IF;
    UPDATE public.activity_logs SET prev_hash = v_prev, row_hash = public.activity_log_hash(r, v_prev) WHERE id = r.id;
    v_prev := public.activity_log_hash(r, v_prev);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.chain_activity_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('log_chain_' || COALESCE(NEW.company_id::text,'none')));
  IF NEW.created_at IS NULL THEN NEW.created_at := now(); END IF;
  IF NEW.id IS NULL THEN NEW.id := gen_random_uuid(); END IF;
  SELECT row_hash INTO NEW.prev_hash FROM public.activity_logs
    WHERE company_id IS NOT DISTINCT FROM NEW.company_id ORDER BY created_at DESC, id DESC LIMIT 1;
  NEW.row_hash := public.activity_log_hash(NEW, NEW.prev_hash);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_chain_activity_log ON public.activity_logs;
CREATE TRIGGER trg_chain_activity_log BEFORE INSERT ON public.activity_logs FOR EACH ROW EXECUTE FUNCTION public.chain_activity_log();

CREATE OR REPLACE FUNCTION public.forbid_activity_log_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN RAISE EXCEPTION 'Journal d''audit en ajout seul : modification et suppression interdites'; END $$;
DROP TRIGGER IF EXISTS trg_forbid_activity_log_change ON public.activity_logs;
CREATE TRIGGER trg_forbid_activity_log_change BEFORE UPDATE OR DELETE ON public.activity_logs FOR EACH ROW EXECUTE FUNCTION public.forbid_activity_log_change();

-- Vérification de la chaîne
CREATE OR REPLACE FUNCTION public.verify_integrity(_company_id uuid)
RETURNS TABLE(kind text, record_id uuid, label text, ok boolean, detail text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE d record; l public.activity_logs; v_prev text; v_c text; v_ch text;
BEGIN
  IF NOT (has_role(auth.uid(),'super_admin') OR (get_user_company_id(auth.uid()) = _company_id AND get_user_role(auth.uid()) = 'admin_entreprise')) THEN
    RAISE EXCEPTION 'Accès réservé au gérant';
  END IF;
  v_prev := NULL;
  FOR d IN SELECT id, number, content_hash, chain_hash FROM public.documents WHERE company_id = _company_id AND chain_hash IS NOT NULL ORDER BY issued_at, id LOOP
    v_c := encode(extensions.digest(public.document_canonical(d.id),'sha256'),'hex');
    v_ch := encode(extensions.digest(v_c || COALESCE(v_prev,''),'sha256'),'hex');
    kind := 'document'; record_id := d.id; label := d.number;
    ok := (v_c = d.content_hash AND v_ch = d.chain_hash);
    detail := CASE WHEN v_c <> d.content_hash THEN 'Contenu modifié' WHEN v_ch <> d.chain_hash THEN 'Chaînage rompu' ELSE 'OK' END;
    RETURN NEXT; v_prev := d.chain_hash;
  END LOOP;
  v_prev := NULL;
  FOR l IN SELECT * FROM public.activity_logs WHERE company_id = _company_id ORDER BY created_at, id LOOP
    v_ch := public.activity_log_hash(l, v_prev);
    kind := 'journal'; record_id := l.id; label := l.action || ' ' || COALESCE(l.table_name,'');
    ok := (l.prev_hash IS NOT DISTINCT FROM v_prev AND l.row_hash = v_ch);
    detail := CASE WHEN ok THEN 'OK' WHEN l.row_hash <> v_ch THEN 'Entrée altérée' ELSE 'Chaînage rompu' END;
    RETURN NEXT; v_prev := l.row_hash;
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION public.verify_integrity(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_integrity(uuid) TO authenticated;
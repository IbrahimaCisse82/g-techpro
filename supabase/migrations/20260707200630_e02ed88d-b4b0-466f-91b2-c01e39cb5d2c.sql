CREATE OR REPLACE FUNCTION public.notify_new_signature()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_doc_number TEXT;
  v_doc_type TEXT;
  v_contract_title TEXT;
  v_label TEXT;
BEGIN
  IF NEW.document_id IS NOT NULL THEN
    SELECT number, type::text INTO v_doc_number, v_doc_type
      FROM public.documents WHERE id = NEW.document_id;
    v_label := COALESCE(v_doc_type, 'document') || ' ' || COALESCE(v_doc_number, '');
  ELSIF NEW.contract_id IS NOT NULL THEN
    SELECT title INTO v_contract_title FROM public.contracts WHERE id = NEW.contract_id;
    v_label := 'contrat ' || COALESCE(v_contract_title, '');
  ELSE
    v_label := 'document';
  END IF;

  INSERT INTO public.notifications (company_id, title, body, type)
  VALUES (
    NEW.company_id,
    '✍️ Nouvelle signature reçue',
    COALESCE(NEW.signer_name, NEW.signer_email, 'Un client') || ' a signé le ' || v_label,
    'signature'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_new_signature ON public.signatures;
CREATE TRIGGER trg_notify_new_signature
  AFTER INSERT ON public.signatures
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_signature();
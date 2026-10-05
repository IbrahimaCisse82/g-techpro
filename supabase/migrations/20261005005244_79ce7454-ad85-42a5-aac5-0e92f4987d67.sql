CREATE OR REPLACE FUNCTION public.lock_document_number()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF OLD.number IS NOT NULL AND (NEW.number IS DISTINCT FROM OLD.number) THEN
    RAISE EXCEPTION 'Le numéro d''un document émis est immuable';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.protect_invoice_sequences()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.last_number < OLD.last_number THEN
    RAISE EXCEPTION 'Numérotation strictement croissante : régression interdite';
  END IF;
  RETURN NEW;
END $$;
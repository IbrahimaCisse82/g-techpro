-- Function to auto-create notification on new intervention
CREATE OR REPLACE FUNCTION public.notify_new_intervention()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (company_id, title, body, type)
  VALUES (
    NEW.company_id,
    'Nouvelle intervention : ' || NEW.title,
    'Priorité : ' || NEW.priority || ' — Statut : ' || NEW.status,
    'intervention'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_new_intervention
AFTER INSERT ON public.interventions
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_intervention();

-- Function to auto-create notification on new document
CREATE OR REPLACE FUNCTION public.notify_new_document()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (company_id, title, body, type)
  VALUES (
    NEW.company_id,
    'Nouveau ' || NEW.type || ' : ' || NEW.number,
    'Montant total : ' || (NEW.total / 100.0)::text || ' €',
    'financier'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notify_new_document
AFTER INSERT ON public.documents
FOR EACH ROW
EXECUTE FUNCTION public.notify_new_document();
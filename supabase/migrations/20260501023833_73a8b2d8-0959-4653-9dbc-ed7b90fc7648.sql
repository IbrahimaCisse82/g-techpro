
-- 1. Adresse client pour itinéraire
ALTER TABLE public.clients ADD COLUMN IF NOT EXISTS address TEXT;

-- 2. Trigger : notifier le technicien lors d'une assignation
CREATE OR REPLACE FUNCTION public.notify_intervention_assigned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_name TEXT;
BEGIN
  IF NEW.assigned_to IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to) THEN
    SELECT raison_sociale INTO v_client_name FROM public.clients WHERE id = NEW.client_id;
    INSERT INTO public.notifications (user_id, company_id, title, message, type, link)
    VALUES (
      NEW.assigned_to,
      NEW.company_id,
      '🔧 Nouvelle intervention assignée',
      'Intervention "' || NEW.title || '"' || COALESCE(' chez ' || v_client_name, '') ||
        CASE WHEN NEW.scheduled_at IS NOT NULL THEN ' le ' || to_char(NEW.scheduled_at, 'DD/MM/YYYY HH24:MI') ELSE '' END,
      'intervention',
      '/interventions'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_intervention_assigned ON public.interventions;
CREATE TRIGGER trg_notify_intervention_assigned
AFTER INSERT OR UPDATE OF assigned_to ON public.interventions
FOR EACH ROW EXECUTE FUNCTION public.notify_intervention_assigned();

-- 3. Trigger : notifier sur validation/refus de devis ou facture payée
CREATE OR REPLACE FUNCTION public.notify_document_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client_name TEXT;
  v_target UUID;
BEGIN
  SELECT raison_sociale INTO v_client_name FROM public.clients WHERE id = NEW.client_id;
  v_target := COALESCE(NEW.created_by, NEW.assigned_to);

  -- Devis accepté
  IF NEW.type = 'devis' AND NEW.status = 'accepte'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    IF v_target IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, company_id, title, message, type, link)
      VALUES (v_target, NEW.company_id, '✅ Devis accepté',
        'Le devis ' || NEW.number || COALESCE(' (' || v_client_name || ')', '') || ' a été accepté.',
        'document', '/documents');
    END IF;
  END IF;

  -- Devis refusé
  IF NEW.type = 'devis' AND NEW.status = 'refuse'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    IF v_target IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, company_id, title, message, type, link)
      VALUES (v_target, NEW.company_id, '❌ Devis refusé',
        'Le devis ' || NEW.number || COALESCE(' (' || v_client_name || ')', '') || ' a été refusé.',
        'document', '/documents');
    END IF;
  END IF;

  -- Facture payée
  IF NEW.type = 'facture' AND NEW.status = 'paye'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status) THEN
    IF v_target IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, company_id, title, message, type, link)
      VALUES (v_target, NEW.company_id, '💰 Facture encaissée',
        'La facture ' || NEW.number || COALESCE(' (' || v_client_name || ')', '') || ' est maintenant payée.',
        'finance', '/finance');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_document_status_change ON public.documents;
CREATE TRIGGER trg_notify_document_status_change
AFTER INSERT OR UPDATE OF status ON public.documents
FOR EACH ROW EXECUTE FUNCTION public.notify_document_status_change();

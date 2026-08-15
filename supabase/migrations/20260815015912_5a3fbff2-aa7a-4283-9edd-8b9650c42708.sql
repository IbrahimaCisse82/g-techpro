-- 1. Correctif critique : les helpers RLS doivent être exécutables par les utilisateurs connectés
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_company_id(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO authenticated;

-- 2. Actions backoffice réservées au super admin
CREATE OR REPLACE FUNCTION public.admin_apply_subscription_event(
  _company_id uuid,
  _event text,
  _plan_id uuid DEFAULT NULL,
  _period billing_period DEFAULT 'mensuel',
  _period_end date DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Accès refusé : réservé au super administrateur.';
  END IF;
  IF _event NOT IN ('paiement','renouvellement','annulation','echec_paiement','retrogradation') THEN
    RAISE EXCEPTION 'Évènement invalide : %', _event;
  END IF;
  PERFORM public.apply_subscription_event(_company_id, _event, _plan_id, _period, _period_end);
END $$;

CREATE OR REPLACE FUNCTION public.admin_run_subscription_expiries()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_count integer;
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Accès refusé : réservé au super administrateur.';
  END IF;
  SELECT public.process_subscription_expiries() INTO v_count;
  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_company_plan(_company_id uuid, _plan_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Accès refusé : réservé au super administrateur.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE id = _plan_id AND is_active) THEN
    RAISE EXCEPTION 'Offre introuvable ou inactive.';
  END IF;
  UPDATE public.companies SET plan_id = _plan_id, updated_at = now() WHERE id = _company_id;
END $$;

REVOKE ALL ON FUNCTION public.admin_apply_subscription_event(uuid, text, uuid, billing_period, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_run_subscription_expiries() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_company_plan(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_apply_subscription_event(uuid, text, uuid, billing_period, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_run_subscription_expiries() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_company_plan(uuid, uuid) TO authenticated;
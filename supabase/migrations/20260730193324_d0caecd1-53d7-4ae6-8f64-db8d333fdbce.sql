
CREATE TABLE public.plan_change_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  previous_plan_id uuid REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  new_plan_id uuid REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  previous_plan_name text,
  new_plan_name text,
  change_type text NOT NULL,
  actor_id uuid,
  actor_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_plan_change_logs_company ON public.plan_change_logs(company_id, created_at DESC);

GRANT SELECT ON public.plan_change_logs TO authenticated;
GRANT ALL ON public.plan_change_logs TO service_role;

ALTER TABLE public.plan_change_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "plan_change_logs_select_admin" ON public.plan_change_logs
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'super_admin')
  OR (public.has_role(auth.uid(), 'admin_entreprise') AND company_id = public.get_user_company_id(auth.uid()))
);

CREATE OR REPLACE FUNCTION public.log_plan_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prev_name text; v_new_name text; v_type text; v_email text; v_prev uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.plan_id IS NULL THEN RETURN NEW; END IF;
    v_prev := NULL;
    v_type := 'creation';
  ELSE
    IF NEW.plan_id IS NOT DISTINCT FROM OLD.plan_id THEN RETURN NEW; END IF;
    v_prev := OLD.plan_id;
    v_type := CASE WHEN OLD.plan_id IS NULL THEN 'backfill' ELSE 'modification' END;
  END IF;

  SELECT name INTO v_prev_name FROM public.subscription_plans WHERE id = v_prev;
  SELECT name INTO v_new_name FROM public.subscription_plans WHERE id = NEW.plan_id;
  SELECT email INTO v_email FROM public.profiles WHERE user_id = auth.uid() LIMIT 1;

  INSERT INTO public.plan_change_logs
    (company_id, previous_plan_id, new_plan_id, previous_plan_name, new_plan_name, change_type, actor_id, actor_email)
  VALUES (NEW.id, v_prev, NEW.plan_id, v_prev_name, v_new_name, v_type, auth.uid(), v_email);

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_log_plan_change ON public.companies;
CREATE TRIGGER trg_log_plan_change
AFTER INSERT OR UPDATE OF plan_id ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.log_plan_change();

CREATE OR REPLACE FUNCTION public.notify_quota_threshold(_company_id uuid, _kind text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_max int; v_used bigint; v_plan text; v_ratio numeric; v_title text; v_body text;
BEGIN
  IF _company_id IS NULL THEN RETURN; END IF;

  SELECT sp.name,
         CASE WHEN _kind = 'users' THEN sp.max_users ELSE sp.max_interventions_per_month END
    INTO v_plan, v_max
  FROM public.companies c JOIN public.subscription_plans sp ON sp.id = c.plan_id
  WHERE c.id = _company_id;

  IF v_max IS NULL OR v_max >= 999999 OR v_max <= 0 THEN RETURN; END IF;

  IF _kind = 'users' THEN
    SELECT COUNT(*) INTO v_used FROM public.profiles WHERE company_id = _company_id;
    v_title := '⚠️ Quota utilisateurs bientôt atteint';
  ELSE
    SELECT COUNT(*) INTO v_used FROM public.interventions
      WHERE company_id = _company_id AND created_at >= date_trunc('month', now());
    v_title := '⚠️ Quota interventions bientôt atteint';
  END IF;

  v_ratio := v_used::numeric / v_max::numeric;
  IF v_ratio < 0.8 THEN RETURN; END IF;

  v_body := 'Offre ' || COALESCE(v_plan,'') || ' : ' || v_used || '/' || v_max
            || ' (' || ROUND(v_ratio * 100) || '%). Pensez à passer à une offre supérieure.';

  IF EXISTS (
    SELECT 1 FROM public.notifications
    WHERE company_id = _company_id AND type = 'quota' AND title = v_title
      AND created_at >= now() - INTERVAL '24 hours'
  ) THEN RETURN; END IF;

  INSERT INTO public.notifications (company_id, title, body, type)
  VALUES (_company_id, v_title, v_body, 'quota');
END $$;

CREATE OR REPLACE FUNCTION public.trg_notify_user_quota()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_quota_threshold(NEW.company_id, 'users');
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.trg_notify_intervention_quota()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_quota_threshold(NEW.company_id, 'interventions');
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_quota_alert_profiles ON public.profiles;
CREATE TRIGGER trg_quota_alert_profiles
AFTER INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.trg_notify_user_quota();

DROP TRIGGER IF EXISTS trg_quota_alert_interventions ON public.interventions;
CREATE TRIGGER trg_quota_alert_interventions
AFTER INSERT ON public.interventions
FOR EACH ROW EXECUTE FUNCTION public.trg_notify_intervention_quota();

REVOKE EXECUTE ON FUNCTION public.notify_quota_threshold(uuid, text) FROM PUBLIC, anon, authenticated;

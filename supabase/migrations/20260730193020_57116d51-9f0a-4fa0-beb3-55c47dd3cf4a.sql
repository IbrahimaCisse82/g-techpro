-- 1. Offre Gratuit
INSERT INTO public.subscription_plans (name, max_users, max_interventions_per_month, max_storage_gb, price_monthly, price_yearly, is_active)
SELECT 'Gratuit', 5, 100, 2, 0, 0, true
WHERE NOT EXISTS (SELECT 1 FROM public.subscription_plans WHERE name = 'Gratuit');

-- 2. Rattachement automatique
CREATE OR REPLACE FUNCTION public.assign_default_plan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.plan_id IS NULL THEN
    SELECT id INTO NEW.plan_id FROM public.subscription_plans
      WHERE name = 'Gratuit' AND is_active ORDER BY created_at LIMIT 1;
    IF NEW.subscription_start IS NULL THEN NEW.subscription_start := CURRENT_DATE; END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_assign_default_plan ON public.companies;
CREATE TRIGGER trg_assign_default_plan
BEFORE INSERT ON public.companies
FOR EACH ROW EXECUTE FUNCTION public.assign_default_plan();

-- 3. Backfill
UPDATE public.companies
SET plan_id = (SELECT id FROM public.subscription_plans WHERE name = 'Gratuit' LIMIT 1)
WHERE plan_id IS NULL;

-- 4. Contrôle d'accès : quota utilisateurs
CREATE OR REPLACE FUNCTION public.check_user_quota(_company_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT COUNT(*) FROM public.profiles p WHERE p.company_id = _company_id)
      < (SELECT sp.max_users FROM public.companies c JOIN public.subscription_plans sp ON sp.id = c.plan_id WHERE c.id = _company_id),
    true)
$$;

CREATE OR REPLACE FUNCTION public.enforce_plan_user_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.company_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.company_id IS DISTINCT FROM OLD.company_id)
     AND NOT public.check_user_quota(NEW.company_id) THEN
    RAISE EXCEPTION 'Quota utilisateurs atteint pour l''offre de cette entreprise. Passez à une offre supérieure.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_plan_user_quota ON public.profiles;
CREATE TRIGGER trg_enforce_plan_user_quota
BEFORE INSERT OR UPDATE OF company_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_user_quota();

-- 5. Contrôle d'accès : quota interventions
CREATE OR REPLACE FUNCTION public.enforce_plan_intervention_quota()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.check_intervention_quota(NEW.company_id) THEN
    RAISE EXCEPTION 'Quota mensuel d''interventions atteint pour l''offre de cette entreprise.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_plan_intervention_quota ON public.interventions;
CREATE TRIGGER trg_enforce_plan_intervention_quota
BEFORE INSERT ON public.interventions
FOR EACH ROW EXECUTE FUNCTION public.enforce_plan_intervention_quota();

-- 6. Lecture de l'offre courante par l'app
CREATE OR REPLACE FUNCTION public.get_my_plan()
RETURNS TABLE (
  plan_id uuid, plan_name text,
  max_users integer, max_interventions_per_month integer, max_storage_gb integer,
  used_users bigint, used_interventions bigint
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sp.id, sp.name, sp.max_users, sp.max_interventions_per_month, sp.max_storage_gb,
    (SELECT COUNT(*) FROM public.profiles p WHERE p.company_id = c.id),
    (SELECT COUNT(*) FROM public.interventions i WHERE i.company_id = c.id AND i.created_at >= date_trunc('month', now()))
  FROM public.companies c
  JOIN public.subscription_plans sp ON sp.id = c.plan_id
  WHERE c.id = public.get_user_company_id(auth.uid())
$$;

REVOKE EXECUTE ON FUNCTION public.assign_default_plan() FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.enforce_plan_user_quota() FROM authenticated, anon;
REVOKE EXECUTE ON FUNCTION public.enforce_plan_intervention_quota() FROM authenticated, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan() TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_user_quota(uuid) TO authenticated;
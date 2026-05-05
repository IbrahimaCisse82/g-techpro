
-- Fix existing orphan profile
UPDATE public.profiles
SET company_id = 'a0000000-0000-0000-0000-000000000001'
WHERE user_id = '98aa7d3c-a9b6-44b5-9ee0-a338dddfbc94' AND company_id IS NULL;

-- Trigger: enforce company_id for non super-admin profiles
CREATE OR REPLACE FUNCTION public.enforce_profile_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.company_id IS NULL
     AND NOT EXISTS (
       SELECT 1 FROM public.user_roles
       WHERE user_id = NEW.user_id AND role = 'super_admin'
     )
  THEN
    RAISE EXCEPTION 'Tout utilisateur (hors super_admin) doit être rattaché à une entreprise.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_profile_company ON public.profiles;
CREATE TRIGGER trg_enforce_profile_company
BEFORE INSERT OR UPDATE OF company_id ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_company();

ALTER TABLE public.clients
  ADD COLUMN IF NOT EXISTS latitude double precision,
  ADD COLUMN IF NOT EXISTS longitude double precision;

CREATE TABLE IF NOT EXISTS public.intervention_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  intervention_id uuid NOT NULL UNIQUE REFERENCES public.interventions(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  comment text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_intervention_ratings_company ON public.intervention_ratings(company_id);
CREATE INDEX IF NOT EXISTS idx_intervention_ratings_client ON public.intervention_ratings(client_id);
CREATE INDEX IF NOT EXISTS idx_intervention_ratings_submitted ON public.intervention_ratings(submitted_at);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.intervention_ratings TO authenticated;
GRANT ALL ON public.intervention_ratings TO service_role;

ALTER TABLE public.intervention_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ratings_select_company" ON public.intervention_ratings
  FOR SELECT TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "ratings_insert_company" ON public.intervention_ratings
  FOR INSERT TO authenticated
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "ratings_update_company" ON public.intervention_ratings
  FOR UPDATE TO authenticated
  USING (company_id = public.get_user_company_id(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'))
  WITH CHECK (company_id = public.get_user_company_id(auth.uid()) OR public.has_role(auth.uid(), 'super_admin'));

CREATE POLICY "ratings_delete_company" ON public.intervention_ratings
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'super_admin'));

CREATE TRIGGER trg_intervention_ratings_updated_at
  BEFORE UPDATE ON public.intervention_ratings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.create_rating_on_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'terminee' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.intervention_ratings (company_id, intervention_id, client_id)
    VALUES (NEW.company_id, NEW.id, NEW.client_id)
    ON CONFLICT (intervention_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_create_rating_on_completion ON public.interventions;
CREATE TRIGGER trg_create_rating_on_completion
  AFTER UPDATE ON public.interventions
  FOR EACH ROW EXECUTE FUNCTION public.create_rating_on_completion();

REVOKE EXECUTE ON FUNCTION public.create_rating_on_completion() FROM PUBLIC, anon, authenticated;
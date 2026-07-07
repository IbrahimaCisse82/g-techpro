-- 1) Table de logs
CREATE TABLE IF NOT EXISTS public.cron_run_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success','failure','running')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  duration_ms INTEGER,
  http_status INTEGER,
  error_message TEXT,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cron_run_logs_job_started
  ON public.cron_run_logs (job_name, started_at DESC);

-- 2) GRANTs
GRANT SELECT ON public.cron_run_logs TO authenticated;
GRANT ALL ON public.cron_run_logs TO service_role;

-- 3) RLS
ALTER TABLE public.cron_run_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can read cron logs"
  ON public.cron_run_logs FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'super_admin')
    OR public.has_role(auth.uid(), 'admin_entreprise')
  );

-- Aucune policy INSERT/UPDATE/DELETE : seul service_role (bypass RLS) peut écrire.

-- 4) Fonction d'alerte : notifie les admins si 2 échecs consécutifs
CREATE OR REPLACE FUNCTION public.check_cron_failures()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_recent_failures INTEGER;
  v_admin RECORD;
BEGIN
  IF NEW.status <> 'failure' THEN RETURN NEW; END IF;

  SELECT COUNT(*) INTO v_recent_failures
  FROM public.cron_run_logs
  WHERE job_name = NEW.job_name
    AND status = 'failure'
    AND started_at >= now() - INTERVAL '48 hours';

  IF v_recent_failures >= 2 THEN
    FOR v_admin IN
      SELECT ur.user_id, p.company_id
      FROM public.user_roles ur
      JOIN public.profiles p ON p.user_id = ur.user_id
      WHERE ur.role IN ('super_admin','admin_entreprise')
        AND p.company_id IS NOT NULL
    LOOP
      INSERT INTO public.notifications (user_id, company_id, title, body, type)
      VALUES (
        v_admin.user_id,
        v_admin.company_id,
        '⚠️ Tâche automatique en échec',
        'La tâche "' || NEW.job_name || '" a échoué ' || v_recent_failures || ' fois ces 48 dernières heures.'
          || COALESCE(' Dernière erreur : ' || NEW.error_message, ''),
        'system'
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.check_cron_failures() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_check_cron_failures ON public.cron_run_logs;
CREATE TRIGGER trg_check_cron_failures
  AFTER INSERT ON public.cron_run_logs
  FOR EACH ROW EXECUTE FUNCTION public.check_cron_failures();
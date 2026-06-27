
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Remove existing schedule if any (idempotent)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cron-contracts-daily') THEN
    PERFORM cron.unschedule('cron-contracts-daily');
  END IF;
END $$;

-- Schedule daily at 06:00 UTC: invoke the cron-contracts edge function
SELECT cron.schedule(
  'cron-contracts-daily',
  '0 6 * * *',
  $$
  SELECT net.http_post(
    url := 'https://putlyqmxgmefnaenqfiw.supabase.co/functions/v1/cron-contracts',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB1dGx5cW14Z21lZm5hZW5xZml3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI3NDgwMDMsImV4cCI6MjA4ODMyNDAwM30.ESWCwppZuaykO9IMHLB5kwz7pCdE8gHmiOTFzGKo7Tc'
    ),
    body := jsonb_build_object('triggered_at', now())
  ) AS request_id;
  $$
);

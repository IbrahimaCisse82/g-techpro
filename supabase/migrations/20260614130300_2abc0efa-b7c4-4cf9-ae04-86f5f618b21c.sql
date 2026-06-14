REVOKE USAGE ON SCHEMA graphql_public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA graphql_public FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.init_treasury_balance()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.current_balance = 0 AND NEW.initial_balance <> 0 THEN
    NEW.current_balance := NEW.initial_balance;
  END IF;
  RETURN NEW;
END $function$;
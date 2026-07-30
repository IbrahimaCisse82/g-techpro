
REVOKE EXECUTE ON FUNCTION public.log_plan_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_notify_user_quota() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trg_notify_intervention_quota() FROM PUBLIC, anon, authenticated;

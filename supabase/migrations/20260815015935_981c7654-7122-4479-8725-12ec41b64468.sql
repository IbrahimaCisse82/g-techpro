REVOKE EXECUTE ON FUNCTION public.admin_apply_subscription_event(uuid, text, uuid, billing_period, date) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_run_subscription_expiries() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_set_company_plan(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_apply_subscription_event(uuid, text, uuid, billing_period, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_run_subscription_expiries() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_company_plan(uuid, uuid) TO authenticated;
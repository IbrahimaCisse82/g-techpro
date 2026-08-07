-- Reset all execute privileges on sensitive public SECURITY DEFINER functions
REVOKE ALL ON FUNCTION public.apply_subscription_event(uuid, text, uuid, billing_period, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_intervention_quota(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_user_quota(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_contract_intervention(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_my_plan() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_user_company_id(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_user_role(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.next_document_number(uuid, document_type) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.next_po_number(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_quota_threshold(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_due_contracts() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.process_subscription_expiries() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.receive_purchase_order(uuid) FROM PUBLIC, anon, authenticated;

-- Re-grant only what the authenticated app actually calls
GRANT EXECUTE ON FUNCTION public.check_intervention_quota(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.check_user_quota(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_plan() TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_number(uuid, document_type) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_po_number(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_contract_intervention(uuid) TO authenticated;

-- Server-side only
GRANT EXECUTE ON FUNCTION public.apply_subscription_event(uuid, text, uuid, billing_period, date) TO service_role;
GRANT EXECUTE ON FUNCTION public.notify_quota_threshold(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.process_due_contracts() TO service_role;
GRANT EXECUTE ON FUNCTION public.process_subscription_expiries() TO service_role;
GRANT EXECUTE ON FUNCTION public.get_user_company_id(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_user_role(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO service_role;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.next_document_number(uuid, document_type) TO service_role;
GRANT EXECUTE ON FUNCTION public.next_po_number(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_contract_intervention(uuid) TO service_role;
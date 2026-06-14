-- Revoke execute from anon on all public functions (anon never needs to call SECURITY DEFINER helpers).
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon;

-- Revoke execute from authenticated on internal trigger/helper functions.
REVOKE EXECUTE ON FUNCTION public.notify_intervention_assigned() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_document_status_change() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_new_intervention() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.notify_new_document() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.init_treasury_balance() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_profile_company() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.create_treasury_for_expense() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_treasury_movement() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.lock_emitted_invoices() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.lock_emitted_line_items() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_invoice_sequences() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.log_activity() FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM authenticated;

-- Helpers used inside RLS policies: RLS evaluation uses the function owner's
-- privileges via SECURITY DEFINER, so we can safely revoke direct EXECUTE.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_user_company_id(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.get_user_role(uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.check_intervention_quota(uuid) FROM authenticated;

-- Keep EXECUTE for functions called explicitly from the client.
GRANT EXECUTE ON FUNCTION public.generate_contract_intervention(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_number(uuid, document_type) TO authenticated;
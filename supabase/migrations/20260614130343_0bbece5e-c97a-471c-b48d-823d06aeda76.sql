REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generate_contract_intervention(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_document_number(uuid, document_type) TO authenticated;
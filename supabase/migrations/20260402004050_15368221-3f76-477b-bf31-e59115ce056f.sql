-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Allow admins to delete notifications in their company
CREATE POLICY "Admins can delete notifications in their company"
ON public.notifications
FOR DELETE
TO authenticated
USING (
  (company_id = get_user_company_id(auth.uid()))
  AND (has_role(auth.uid(), 'admin_entreprise'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
);

-- Allow admins to delete clients
CREATE POLICY "Admins can delete clients in their company"
ON public.clients
FOR DELETE
TO authenticated
USING (
  (company_id = get_user_company_id(auth.uid()))
  AND (has_role(auth.uid(), 'admin_entreprise'::app_role) OR has_role(auth.uid(), 'super_admin'::app_role))
);
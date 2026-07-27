GRANT SELECT ON public.subscription_plans TO anon;
DROP POLICY IF EXISTS "Active plans are publicly viewable" ON public.subscription_plans;
CREATE POLICY "Active plans are publicly viewable"
ON public.subscription_plans
FOR SELECT
TO anon
USING (is_active = true);
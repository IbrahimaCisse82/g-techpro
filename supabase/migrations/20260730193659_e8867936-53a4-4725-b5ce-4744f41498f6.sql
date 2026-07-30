
DROP POLICY IF EXISTS "Anyone can view active companies for signup" ON public.companies;
REVOKE SELECT ON public.companies FROM anon;

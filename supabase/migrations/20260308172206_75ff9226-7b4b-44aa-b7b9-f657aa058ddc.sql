
INSERT INTO public.profiles (user_id, email, first_name, last_name, company_id)
SELECT 
  'b80c7041-b33c-492d-bddb-e8adeb0195be',
  'ibrahima.cisse82@gmail.com',
  'Ibrahima',
  'Cisse',
  NULL
WHERE NOT EXISTS (
  SELECT 1 FROM public.profiles WHERE user_id = 'b80c7041-b33c-492d-bddb-e8adeb0195be'
);

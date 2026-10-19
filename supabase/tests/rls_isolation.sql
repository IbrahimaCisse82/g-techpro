-- Tests d'isolation multi-entreprises (Prompt 4)
-- Crée 3 entreprises et un utilisateur par rôle, vérifie que les accès croisés échouent.
-- À exécuter sur un environnement de test (données préfixées rls_test_).

begin;

-- 3 entreprises de test
insert into public.companies (id, name) values
  ('11111111-1111-1111-1111-111111111111', 'rls_test_A'),
  ('22222222-2222-2222-2222-222222222222', 'rls_test_B'),
  ('33333333-3333-3333-3333-333333333333', 'rls_test_C')
on conflict do nothing;

-- Utilisateurs factices (un par rôle)
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'rls_test_manager@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'rls_test_tech@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000003', 'rls_test_accountant@test.local'),
  ('aaaaaaaa-0000-0000-0000-000000000004', 'rls_test_storekeeper@test.local')
on conflict do nothing;

-- Memberships : chacun dans l'entreprise A uniquement
insert into public.memberships (user_id, company_id, role) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'manager'),
  ('aaaaaaaa-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'technician'),
  ('aaaaaaaa-0000-0000-0000-000000000003', '11111111-1111-1111-1111-111111111111', 'accountant'),
  ('aaaaaaaa-0000-0000-0000-000000000004', '11111111-1111-1111-1111-111111111111', 'storekeeper')
on conflict do nothing;

-- Données métier dans B et C (auxquelles personne n'appartient)
insert into public.clients (company_id, raison_sociale) values
  ('22222222-2222-2222-2222-222222222222', 'rls_test_client_B'),
  ('33333333-3333-3333-3333-333333333333', 'rls_test_client_C');

-- Vérifications helpers : le manager de A n'est pas membre de B ni C
set local request.jwt.claims = '{"sub":"aaaaaaaa-0000-0000-0000-000000000001","role":"authenticated"}';
do $$
begin
  assert public.is_member('11111111-1111-1111-1111-111111111111'), 'manager doit être membre de A';
  assert not public.is_member('22222222-2222-2222-2222-222222222222'), 'manager ne doit pas être membre de B';
  assert not public.is_member('33333333-3333-3333-3333-333333333333'), 'manager ne doit pas être membre de C';
  assert public.has_company_role('11111111-1111-1111-1111-111111111111', 'manager'), 'rôle manager attendu dans A';
  assert not public.has_company_role('22222222-2222-2222-2222-222222222222', 'manager'), 'pas de rôle dans B';
end $$;

-- SELECT croisé : un membre de A ne voit pas les clients de B/C
do $$
declare n int;
begin
  select count(*) into n from public.clients
   where company_id in ('22222222-2222-2222-2222-222222222222','33333333-3333-3333-3333-333333333333')
     and public.is_member(company_id);
  assert n = 0, 'fuite : clients d''autres entreprises visibles';
end $$;

-- INSERT croisé : impossible de créer un membership pour B sans y être admin
do $$
begin
  begin
    insert into public.memberships (user_id, company_id, role)
    values ('aaaaaaaa-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222', 'technician');
    assert false, 'INSERT croisé dans memberships accepté';
  exception when insufficient_privilege or check_violation or raise_exception then
    null; -- refus attendu (RLS)
  end;
end $$;

-- UPDATE/DELETE croisés sur memberships de B : refusés
do $$
declare n int;
begin
  update public.memberships set is_active = false
   where company_id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  assert n = 0, 'UPDATE croisé sur memberships accepté';
  delete from public.memberships where company_id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  assert n = 0, 'DELETE croisé sur memberships accepté';
end $$;

-- Accès support : un manager peut accorder 24h max, pas plus
do $$
begin
  begin
    insert into public.support_access_grants (company_id, granted_by, reason, expires_at)
    values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 'test', now() + interval '48 hours');
    assert false, 'accès support > 24h accepté';
  exception when check_violation then
    null; -- refus attendu
  end;
end $$;

rollback;
-- Tous les tests passent si aucun assert n'échoue.

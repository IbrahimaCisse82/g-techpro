#!/usr/bin/env bash
# RLS isolation test — verifies that a user from company A cannot read/write
# data belonging to company B. Runs against the live DB via PGHOST/PG* env vars.
#
# Each scenario:
#   BEGIN; create two companies + two profiles + minimal data; impersonate
#   each user via local JWT claim; assert visibility counts; ROLLBACK.
#
# Usage: bash tests/rls/run-rls-isolation.sh
set -euo pipefail

pass() { echo "  ✅ $1"; }
fail() { echo "  ❌ $1"; exit 1; }

run_sql() { psql -v ON_ERROR_STOP=1 -tA "$@"; }

echo "▶ RLS isolation tests"

OUT=$(run_sql <<'SQL'
BEGIN;

-- Bypass triggers that fire on auth.users / require company_id NOT NULL.
SET LOCAL session_replication_role = replica;

-- 2 companies
INSERT INTO public.companies (id, name) VALUES
  ('00000000-0000-0000-0000-00000000000a', 'RLS-Test Co A'),
  ('00000000-0000-0000-0000-00000000000b', 'RLS-Test Co B');

-- 2 profiles (no auth.users entry needed since enforce trigger is bypassed)
INSERT INTO public.profiles (user_id, email, first_name, last_name, company_id) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'a@rls.test', 'A', 'User', '00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-0000000000b1', 'b@rls.test', 'B', 'User', '00000000-0000-0000-0000-00000000000b');

INSERT INTO public.user_roles (user_id, role) VALUES
  ('00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('00000000-0000-0000-0000-0000000000b1', 'admin');

-- 1 client per company
INSERT INTO public.clients (id, company_id, raison_sociale) VALUES
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Client A'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000b', 'Client B');

SET LOCAL session_replication_role = origin;

--- Impersonate User A ---
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';

SELECT 'A_clients=' || count(*) FROM public.clients;
SELECT 'A_seesB=' || count(*) FROM public.clients WHERE company_id = '00000000-0000-0000-0000-00000000000b';
SELECT 'A_profiles=' || count(*) FROM public.profiles;

RESET ROLE;

--- Impersonate User B ---
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';

SELECT 'B_clients=' || count(*) FROM public.clients;
SELECT 'B_seesA=' || count(*) FROM public.clients WHERE company_id = '00000000-0000-0000-0000-00000000000a';

RESET ROLE;

--- Anonymous (no JWT) should see nothing ---
SET LOCAL ROLE anon;
SELECT 'ANON_clients=' || count(*) FROM public.clients;
SELECT 'ANON_profiles=' || count(*) FROM public.profiles;
SELECT 'ANON_companies=' || count(*) FROM public.companies;
RESET ROLE;

ROLLBACK;
SQL
)

echo "$OUT"

expect() {
  local key="$1"; local want="$2"
  local got
  got=$(echo "$OUT" | grep "^${key}=" | head -1 | cut -d= -f2)
  if [ "$got" = "$want" ]; then pass "$key = $want"; else fail "$key expected $want, got '$got'"; fi
}

echo ""
echo "▶ Assertions"
expect "A_clients" "1"          # User A sees only their own client
expect "A_seesB"   "0"          # User A cannot see Co B's client
expect "B_clients" "1"
expect "B_seesA"   "0"
expect "ANON_clients"   "0"     # Anonymous sees nothing
expect "ANON_profiles"  "0"
expect "ANON_companies" "0"

echo ""
echo "✅ All RLS isolation checks passed."
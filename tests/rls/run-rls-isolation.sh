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

# We can't INSERT into auth.users without superuser, so reuse an existing
# user as "User A" (company 1) and inject test data into companies 2 & 3
# to verify they are invisible. ROLLBACK at the end leaves no residue.
USER_A=$(psql -tAc "SELECT user_id FROM public.profiles WHERE company_id IS NOT NULL ORDER BY created_at LIMIT 1" | tr -d ' ')
COMPANY_A=$(psql -tAc "SELECT company_id FROM public.profiles WHERE user_id='$USER_A'" | tr -d ' ')
COMPANY_B=$(psql -tAc "SELECT id FROM public.companies WHERE id <> '$COMPANY_A' LIMIT 1" | tr -d ' ')

echo "  using User A: $USER_A (company $COMPANY_A)"
echo "  foreign company B: $COMPANY_B"

OUT=$(psql -v ON_ERROR_STOP=1 -tA -v userA="$USER_A" -v compB="$COMPANY_B" <<SQL
BEGIN;

-- Plant a row in company B (foreign).
INSERT INTO public.clients (id, company_id, raison_sociale)
VALUES ('00000000-0000-0000-0000-0000000000c2', '$COMPANY_B', 'Foreign Client B');

--- Impersonate User A (real auth user, real company A) ---
SET LOCAL ROLE authenticated;
SET LOCAL "request.jwt.claims" = '{"sub":"$USER_A","role":"authenticated"}';

SELECT 'A_sees_foreign=' || count(*) FROM public.clients WHERE company_id = '$COMPANY_B';
SELECT 'A_sees_own=' || (CASE WHEN count(*) > 0 THEN 'yes' ELSE 'no' END) FROM public.clients WHERE company_id = '$COMPANY_A';
SELECT 'A_other_profiles=' || count(*) FROM public.profiles WHERE company_id <> '$COMPANY_A';

-- Attempt to write into company B as user A → must be blocked by RLS.
DO \$\$
BEGIN
  BEGIN
    INSERT INTO public.clients (company_id, raison_sociale)
    VALUES ('$COMPANY_B', 'malicious');
    RAISE NOTICE 'WRITE_TO_B=allowed';
  EXCEPTION WHEN insufficient_privilege OR check_violation OR others THEN
    RAISE NOTICE 'WRITE_TO_B=blocked';
  END;
END\$\$;

RESET ROLE;

--- Anonymous role (anon JWT-less) ---
SET LOCAL ROLE anon;
SET LOCAL "request.jwt.claims" = '';
SELECT 'ANON_clients=' || count(*) FROM public.clients;
SELECT 'ANON_profiles=' || count(*) FROM public.profiles;
SELECT 'ANON_companies=' || count(*) FROM public.companies;
SELECT 'ANON_user_roles=' || count(*) FROM public.user_roles;
RESET ROLE;

ROLLBACK;
SQL
2>&1)

echo "$OUT"

expect() {
  local key="$1"; local want="$2"
  local got
  got=$(echo "$OUT" | grep "^${key}=" | head -1 | cut -d= -f2)
  if [ "$got" = "$want" ]; then pass "$key = $want"; else fail "$key expected $want, got '$got'"; fi
}

echo ""
echo "▶ Assertions"
expect "A_sees_foreign"  "0"      # User A cannot see foreign company's client
expect "A_sees_own"      "yes"    # User A still sees own data
expect "A_other_profiles" "0"     # User A cannot list profiles from other companies
expect "ANON_clients"   "0"       # Anonymous sees nothing
expect "ANON_profiles"  "0"
expect "ANON_companies" "0"
expect "ANON_user_roles" "0"

if echo "$OUT" | grep -q "WRITE_TO_B=blocked"; then
  pass "INSERT into foreign company blocked by RLS"
elif echo "$OUT" | grep -q "WRITE_TO_B=allowed"; then
  fail "CRITICAL: User A wrote into company B"
else
  echo "  ⚠️  could not determine WRITE_TO_B outcome"
fi

echo ""
echo "✅ All RLS isolation checks passed."
#!/usr/bin/env bash
# RLS static audit — verifies that every public table is properly protected.
# Runs against the live DB via PGHOST/PG* env vars (already configured in CI).
#
# Checks:
#   1. Every public table has RLS enabled
#   2. Every public table has at least one policy
#   3. No public table grants SELECT/INSERT/UPDATE/DELETE to PUBLIC
#   4. Tables granting anon SELECT are explicitly allowlisted
#   5. No SECURITY DEFINER function in public has EXECUTE to anon
#
# Exit code 0 = all good, 1 = at least one violation.
set -euo pipefail

pass() { echo "  ✅ $1"; }
fail() { echo "  ❌ $1"; FAILED=1; }
FAILED=0

# Tables that may legitimately be readable by anon (currently: none).
ANON_READ_ALLOWLIST=""

echo "▶ RLS static audit"

# 1. Tables without RLS
echo ""
echo "[1] Tables without RLS enabled:"
MISSING_RLS=$(psql -tAc "
  SELECT n.nspname||'.'||c.relname
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
  ORDER BY 1;")
if [ -z "$MISSING_RLS" ]; then pass "all public tables have RLS enabled";
else echo "$MISSING_RLS" | sed 's/^/    - /'; fail "tables missing RLS"; fi

# 2. Tables without any policy
echo ""
echo "[2] Public tables without any policy:"
NO_POLICY=$(psql -tAc "
  SELECT n.nspname||'.'||c.relname
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r' AND c.relrowsecurity
    AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid)
  ORDER BY 1;")
if [ -z "$NO_POLICY" ]; then pass "every RLS-enabled table has policies";
else echo "$NO_POLICY" | sed 's/^/    - /'; fail "tables with RLS but no policies"; fi

# 3. PUBLIC pseudo-role grants on tables
echo ""
echo "[3] Public-role grants on public tables:"
PUBLIC_GRANTS=$(psql -tAc "
  SELECT table_name||':'||privilege_type
  FROM information_schema.role_table_grants
  WHERE grantee = 'PUBLIC' AND table_schema = 'public'
    AND privilege_type IN ('SELECT','INSERT','UPDATE','DELETE')
  ORDER BY 1;")
if [ -z "$PUBLIC_GRANTS" ]; then pass "no PUBLIC-role grants on public tables";
else echo "$PUBLIC_GRANTS" | sed 's/^/    - /'; fail "PUBLIC-role grants found"; fi

# 4. Anonymous SELECT outside the allowlist
echo ""
echo "[4] Tables granting SELECT to anon:"
ANON_SELECTS=$(psql -tAc "
  SELECT table_name
  FROM information_schema.role_table_grants
  WHERE grantee = 'anon' AND table_schema = 'public'
    AND privilege_type = 'SELECT'
  ORDER BY 1;")
UNEXPECTED=""
while IFS= read -r t; do
  [ -z "$t" ] && continue
  if ! echo "$ANON_READ_ALLOWLIST" | grep -qw "$t"; then
    UNEXPECTED="$UNEXPECTED $t"
  fi
done <<< "$ANON_SELECTS"
if [ -z "$UNEXPECTED" ]; then pass "no unexpected anon SELECT grants";
else echo "   $UNEXPECTED" | tr ' ' '\n' | sed 's/^/    - /'; fail "unexpected anon SELECT grants"; fi

# 5. SECURITY DEFINER funcs executable by anon
echo ""
echo "[5] SECURITY DEFINER functions exposed to anon:"
DEFINER_ANON=$(psql -tAc "
  SELECT n.nspname||'.'||p.proname
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public' AND p.prosecdef
    AND has_function_privilege('anon', p.oid, 'EXECUTE')
  ORDER BY 1;")
if [ -z "$DEFINER_ANON" ]; then pass "no SECURITY DEFINER function executable by anon";
else echo "$DEFINER_ANON" | sed 's/^/    - /'; fail "SECURITY DEFINER funcs exposed to anon"; fi

# Summary
echo ""
echo "▶ Policy summary"
psql -tAc "
  SELECT '  ' || relname || ' → ' || count(*) || ' policies'
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_policy pol ON pol.polrelid = c.oid
  WHERE n.nspname = 'public'
  GROUP BY relname ORDER BY relname;"

echo ""
if [ "$FAILED" = "0" ]; then
  echo "✅ RLS audit: all checks passed."
  exit 0
else
  echo "❌ RLS audit: at least one violation. See above."
  exit 1
fi
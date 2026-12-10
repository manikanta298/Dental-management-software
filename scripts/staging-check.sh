#!/usr/bin/env bash
# Curl-only smoke test of a running DentalERP (no browser needed).
#   scripts/staging-check.sh [base-url]        default http://localhost:3000
# Checks the things the Express + Vite migration changed: the page guard, the
# loaders, the locale injection, static assets, the API and its headers.
# Exits non-zero if any check fails.
set -u
BASE="${1:-${BASE_URL:-http://localhost:3000}}"
BASE="${BASE%/}"
pass=0; fail=0

# check <name> <expected-status> <path> [required-substring-in-headers+body]
check() {
  local name="$1" want="$2" path="$3" needle="${4:-}" out status
  out=$(curl -sS -m 15 -D - -o /tmp/staging-body.$$ -w '%{http_code}' "$BASE$path" 2>&1) || { echo "FAIL  $name (no response)"; fail=$((fail+1)); return; }
  status="${out##*$'\n'}"; status="${status: -3}"
  if [ "$status" != "$want" ]; then echo "FAIL  $name: $path -> $status (wanted $want)"; fail=$((fail+1)); return; fi
  if [ -n "$needle" ] && ! { printf '%s' "$out"; cat /tmp/staging-body.$$; } | grep -qiE -- "$needle"; then
    echo "FAIL  $name: $path -> $status but missing /$needle/"; fail=$((fail+1)); return
  fi
  echo "ok    $name"; pass=$((pass+1))
}

echo "Checking $BASE"
check "liveness"                      200 /api/health
check "readiness (database reachable)" 200 /api/ready
check "login page + locale boot data" 200 /login 'window\.__BOOT__=\{"locale":"[a-z]{2}-[A-Z]{2}"'
check "security headers on pages"     200 /login 'x-frame-options: SAMEORIGIN'
check "patient portal is public"      200 /portal/login
check "public pay page is public"     200 /pay/not-a-real-token
check "dashboard needs a session"     307 /dashboard 'location: .*/login\?callbackUrl=%2Fdashboard'
check "role-gated area needs a session" 307 /settings/billing 'location: .*/login\?callbackUrl='
check "root loader sends visitors to /login" 200 /api/loaders/root '"redirect":"/login"'
check "dashboard loader sends visitors to /login" 200 /api/loaders/dashboard-layout '"redirect":"/login"'
check "portal loader sends visitors to /portal/login" 200 /api/loaders/portal-layout '"redirect":"/portal/login"'
check "pay loader 404s an unknown link" 200 /api/loaders/pay/not-a-real-token '"notFound":true'
check "API refuses anonymous reads"   401 /api/patients
check "API has CORS headers"          401 /api/patients 'access-control-allow-origin: \*'
check "unknown API path is a 404"     404 /api/definitely-not-a-route

asset=$(curl -sS -m 15 "$BASE/login" | grep -oE '/assets/[^"]+\.js' | head -1)
if [ -n "$asset" ]; then check "hashed asset is cacheable forever" 200 "$asset" 'cache-control: .*immutable'
else echo "FAIL  no /assets/*.js referenced by the login page"; fail=$((fail+1)); fi
check "missing asset is a 404"        404 /assets/not-there.js

rm -f /tmp/staging-body.$$
echo; echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]

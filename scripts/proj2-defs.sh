#!/bin/bash
# Read-only: how the API project pulls its snapshot. Keys are redacted before printing.
R2=inufnxvilubbsrcusakt
red() { sed -E 's/eyJ[A-Za-z0-9_.-]{20,}/<redacted-jwt>/g; s/sb_(secret|publishable)_[A-Za-z0-9_-]+/<redacted-key>/g'; }
q2() { curl -s -m 60 -X POST "https://api.supabase.com/v1/projects/$R2/database/query" -H "Authorization: Bearer $T" -H "Content-Type: application/json" -d "$(python3 -c 'import json,sys;print(json.dumps({"query":sys.argv[1]}))' "$1")"; echo; }
echo "## cron command"; q2 "select command from cron.job where jobname='api-pull-snapshot'" | red | cut -c1-900
echo "## functions mentioning snapshot"
q2 "select n.nspname||'.'||p.proname fn, pg_get_functiondef(p.oid) def from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','private') and (p.prosrc ilike '%snapshot%') limit 4" | red | python3 -c 'import sys,json
t=sys.stdin.read(); d=json.loads(t[t.find("["):])
for r in d: print("-----", r["fn"]); print(r["def"][:2500])'
echo "## vault secret names"; q2 "select name from vault.secrets order by 1"
echo "## snapshot table shape"; q2 "select pg_size_pretty(pg_column_size(s.*)::bigint) row_size, left(s::text, 300) head from private.snapshot s limit 1" | red | cut -c1-600

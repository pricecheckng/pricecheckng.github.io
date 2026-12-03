#!/bin/bash
# Read-only look at the second Supabase project. Prints no keys. Needs T (the Supabase access token).
R2=inufnxvilubbsrcusakt
echo "## projects"
curl -s -m 30 -H "Authorization: Bearer $T" "https://api.supabase.com/v1/projects" | python3 -c 'import sys,json
for p in json.load(sys.stdin): print(p["name"], p["id"], p.get("region"), p.get("status"))'
q2() { curl -s -m 60 -X POST "https://api.supabase.com/v1/projects/$R2/database/query" -H "Authorization: Bearer $T" -H "Content-Type: application/json" -d "$(python3 -c 'import json,sys;print(json.dumps({"query":sys.argv[1]}))' "$1")"; echo; }
echo "## p2 size";       q2 "select pg_size_pretty(pg_database_size(current_database())) db, pg_postmaster_start_time() started" | cut -c1-300
echo "## p2 tables";     q2 "select schemaname||'.'||relname t, n_live_tup rows, pg_size_pretty(pg_total_relation_size(relid)) sz from pg_stat_user_tables order by pg_total_relation_size(relid) desc limit 15" | cut -c1-1500
echo "## p2 extensions"; q2 "select string_agg(extname, ', ' order by extname) from pg_extension" | cut -c1-500
echo "## p2 cron jobs";  q2 "select jobname, schedule, active from cron.job order by 1 limit 20" | cut -c1-900
echo "## p2 settings";   q2 "select name, setting, unit from pg_settings where name in ('shared_buffers','max_connections','work_mem')" | cut -c1-400
echo "## p2 functions";  curl -s -m 30 -H "Authorization: Bearer $T" "https://api.supabase.com/v1/projects/$R2/functions" | python3 -c 'import sys,json
d=json.load(sys.stdin); print([f.get("slug") for f in d] if isinstance(d,list) else str(d)[:200])'
KEY2=$(curl -s -H "Authorization: Bearer $T" "https://api.supabase.com/v1/projects/$R2/api-keys?reveal=true" | python3 -c 'import sys,json
d=json.load(sys.stdin); print(next((k["api_key"] for k in d if k.get("name")=="service_role"),""))')
echo "::add-mask::$KEY2"
echo "## p2 memory"
curl -s -m 40 -u "service_role:$KEY2" "https://$R2.supabase.co/customer/v1/privileged/metrics" | grep -E "^node_memory_(MemTotal|MemAvailable|SwapTotal|SwapFree)_bytes|^node_vmstat_pswp(in|out)" | python3 -c 'import sys
seen=set()
for l in sys.stdin:
    n=l.split("{")[0]; v=float(l.split()[-1])
    if n in seen: continue
    seen.add(n); print(n, round(v/1048576) if "bytes" in n else v, "MB" if "bytes" in n else "")'

#!/bin/bash
# Runs one SQL file (or a query string) on the SECOND project via the management API. Needs T. Prints only the result.
R2=inufnxvilubbsrcusakt
if [ -f "$1" ]; then Q="$(cat "$1")"; else Q="$1"; fi
curl -s -m 120 -X POST "https://api.supabase.com/v1/projects/$R2/database/query" -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -d "$(python3 -c 'import json,sys;print(json.dumps({"query":sys.argv[1]}))' "$Q")" | sed -E 's/eyJ[A-Za-z0-9_.-]{20,}/<redacted>/g' | cut -c1-1500
echo

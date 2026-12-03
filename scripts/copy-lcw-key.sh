#!/bin/bash
# Copies the Live Coin Watch key from main's vault into the second project's vault. The key is never printed.
RM=lbkpdepqymfjgmoouafv; R2=inufnxvilubbsrcusakt
python3 - <<'PY'
import os, json, urllib.request
T = os.environ["T"]
def q(ref, sql):
    r = urllib.request.Request(f"https://api.supabase.com/v1/projects/{ref}/database/query", data=json.dumps({"query": sql}).encode(), headers={"Authorization": "Bearer " + T, "Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(r, timeout=60))
k = q("lbkpdepqymfjgmoouafv", "select decrypted_secret s from vault.decrypted_secrets where name='lcw_api_key' limit 1")
if not k or not k[0]["s"]:
    print("no key in main"); raise SystemExit
have = q("inufnxvilubbsrcusakt", "select count(*) n from vault.secrets where name='lcw_api_key'")[0]["n"]
if have:
    print("second project already has the key")
else:
    safe = k[0]["s"].replace("'", "''")
    q("inufnxvilubbsrcusakt", f"select vault.create_secret('{safe}', 'lcw_api_key')")
    print("key copied (not shown)")
PY

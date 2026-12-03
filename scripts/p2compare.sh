#!/bin/bash
# Compares the shadow roll-up (second project) with the live one (main project). Read-only, prints numbers only.
MAIN=lbkpdepqymfjgmoouafv; R2=inufnxvilubbsrcusakt
Q="select id, price_med::float8 p, volume_usd::float8 v, exchanges e from private.own_stats where price_med > 0"
get() { curl -s -m 120 -X POST "https://api.supabase.com/v1/projects/$1/database/query" -H "Authorization: Bearer $T" -H "Content-Type: application/json" -d "$(python3 -c 'import json,sys;print(json.dumps({"query":sys.argv[1]}))' "$Q")" > "$2"; }
get $MAIN /tmp/cmp_main.json; get $R2 /tmp/cmp_p2.json
python3 - <<'PY'
import json,statistics as st
a={r["id"]:r for r in json.load(open("/tmp/cmp_main.json"))}
b={r["id"]:r for r in json.load(open("/tmp/cmp_p2.json"))}
both=[i for i in a if i in b]
print("main coins:",len(a),"| second project coins:",len(b),"| in both:",len(both))
if both:
    dp=[abs(b[i]["p"]/a[i]["p"]-1) for i in both]
    print("price within 0.5%:",round(100*sum(d<=0.005 for d in dp)/len(both),1),"% | within 2%:",round(100*sum(d<=0.02 for d in dp)/len(both),1),"%")
    vr=[b[i]["v"]/a[i]["v"] for i in both if a[i]["v"] and b[i]["v"]]
    if vr: print("volume ratio (second/main) median:",round(st.median(vr),2),"| within 30%:",round(100*sum(0.7<=x<=1.3 for x in vr)/len(vr),1),"%")
    top=sorted(both,key=lambda i:-(a[i]["v"] or 0))[:200]
    d2=[abs(b[i]["p"]/a[i]["p"]-1) for i in top]
    print("top-200 by volume: price within 0.5%:",round(100*sum(d<=0.005 for d in d2)/len(top),1),"%")
    worst=sorted(both,key=lambda i:-abs(b[i]["p"]/a[i]["p"]-1))[:5]
    print("largest price gaps:",[(i,round(100*(b[i]["p"]/a[i]["p"]-1),1)) for i in worst])
PY
rm -f /tmp/cmp_main.json /tmp/cmp_p2.json

# Compare our top-250 coin prices with CoinGecko (read-only, public data).
import re, json, time, statistics, urllib.request, urllib.error, datetime
cfg = open("config.js").read()
URL = re.search(r'SUPABASE_URL\s*=\s*"([^"]+)"', cfg).group(1)
KEY = re.search(r'SUPABASE_KEY\s*=\s*"([^"]+)"', cfg).group(1)
def get(url, h=None):
    for i in range(4):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 pcn-compare", **(h or {})}), timeout=30))
        except urllib.error.HTTPError as e:
            if e.code == 429 and i < 3: time.sleep(40); continue
            raise
ours = get(f"{URL}/rest/v1/coins?select=id,symbol,price_usd,change_24h_pct,last_updated,market_cap_rank&market_cap_rank=lte.750&order=market_cap_rank.asc&limit=1000", {"apikey": KEY, "Authorization": "Bearer " + KEY})
cg = {}
for page in (1, 2, 3):
    for c in get(f"https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page={page}&price_change_percentage=24h"):
        cg[c["id"]] = c
    time.sleep(15)
now = datetime.datetime.now(datetime.timezone.utc)
rows = []
for o in ours:
    c = cg.get(o["id"])
    if not c or not o["price_usd"] or not c["current_price"]: continue
    d = 100 * (float(o["price_usd"]) - c["current_price"]) / c["current_price"]
    age = (now - datetime.datetime.fromisoformat(o["last_updated"].replace("Z", "+00:00"))).total_seconds() / 60 if o.get("last_updated") else None
    ch = (float(o["change_24h_pct"]) - (c.get("price_change_percentage_24h") or 0)) if o.get("change_24h_pct") is not None else None
    rows.append((o["market_cap_rank"], o["id"], o["symbol"], float(o["price_usd"]), c["current_price"], d, age, ch))
print(f"coins compared: {len(rows)} of {len(ours)} (ours) / {len(cg)} (CoinGecko)")
ds = [r[5] for r in rows]; ab = [abs(x) for x in ds]
print(f"price difference ours vs CoinGecko: mean {statistics.mean(ds):+.3f}%  median {statistics.median(ds):+.3f}%  mean abs {statistics.mean(ab):.3f}%")
print(f"ours HIGHER: {sum(1 for x in ds if x > 0.05)}   ours LOWER: {sum(1 for x in ds if x < -0.05)}   within 0.05%: {sum(1 for x in ds if abs(x) <= 0.05)}")
for lim in (0.2, 0.5, 1, 2, 5, 20):
    print(f"  off by more than {lim}%: {sum(1 for x in ab if x > lim)}")
ages = [r[6] for r in rows if r[6] is not None]
print(f"our data age (minutes): median {statistics.median(ages):.1f}  p90 {sorted(ages)[int(len(ages)*.9)]:.1f}  older than 10 min: {sum(1 for a in ages if a > 10)}")
chs = [abs(r[7]) for r in rows if r[7] is not None]
if chs: print(f"24h change difference (percentage points): median {statistics.median(chs):.2f}  over 2 pts: {sum(1 for x in chs if x > 2)}")
print("\nbiggest differences (rank symbol ours coingecko diff% age_min):")
for r in sorted(rows, key=lambda r: -abs(r[5]))[:40]:
    print(f"{r[0]:>4} {r[2].upper():<8} {r[3]:<14.8g} {r[4]:<14.8g} {r[5]:+7.2f}% {('%.0f' % r[6]) if r[6] is not None else '-':>5}")

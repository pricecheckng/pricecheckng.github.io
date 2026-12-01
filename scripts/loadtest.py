# Load test: fake visitors do what the app does on first load + one coin page. Read-only. Stops early if slow/failing or over the data cap.
import asyncio, aiohttp, random, re, time, sys, json, statistics
cfg = open("config.js").read()
URL = re.search(r'SUPABASE_URL\s*=\s*"([^"]+)"', cfg).group(1)
KEY = re.search(r'SUPABASE_KEY\s*=\s*"([^"]+)"', cfg).group(1)
H = {"apikey": KEY, "Authorization": "Bearer " + KEY}
COLS = "id,symbol,name,image_url,market_cap_rank,price_usd,price_ngn,market_cap_usd,volume_24h_usd,change_24h_pct,tier,last_updated,kind"
STAGES = [(10, 40), (25, 40), (50, 40), (100, 40), (200, 40)]
P95_MAX, ERR_MAX, BYTES_CAP = 3000, 0.05, 1.2e9
lat, errs, nbytes, visits = [], 0, 0, 0
top = []

async def req(s, method, path, **kw):
    global errs, nbytes
    t = time.perf_counter()
    try:
        async with s.request(method, URL + path, headers={**H, **kw.pop("h", {})}, timeout=aiohttp.ClientTimeout(total=20), **kw) as r:
            b = await r.read()
            nbytes += len(b)
            ok = r.status < 400
            lat.append((time.perf_counter() - t) * 1000)
            if not ok: errs += 1
            return json.loads(b) if ok and b else None
    except Exception:
        errs += 1; lat.append(20000); return None

async def visit():
    global visits, top
    async with aiohttp.ClientSession() as s:
        await asyncio.gather(
            req(s, "GET", "/rest/v1/fx_rates?select=currency,per_usd"),
            req(s, "GET", f"/rest/v1/network_logos?select=net,name,url&order=sort.asc&limit=80"),
            req(s, "POST", "/rest/v1/rpc/live_sources_map", json={}),
        )
        rows = await req(s, "GET", f"/rest/v1/coins?select={COLS}&order=market_cap_rank.asc.nullslast&limit=100", h={"Prefer": "count=exact"})
        if rows: top = [r["id"] for r in rows]
        cid = random.choice(top or ["bitcoin"])
        await asyncio.gather(
            req(s, "GET", f"/rest/v1/coins?select=*&id=eq.{cid}"),
            req(s, "POST", "/rest/v1/rpc/coin_markets", json={"p_id": cid}),
            req(s, "GET", f"/rest/v1/price_points?select=ts,price&coin_id=eq.{cid}&order=ts.asc&limit=1500"),
        )
        visits += 1

async def worker(stop):
    await asyncio.sleep(random.random() * 2)
    while time.time() < stop:
        await visit()
        await asyncio.sleep(random.uniform(1.5, 3))

def pct(a, p):
    a = sorted(a); return a[min(len(a) - 1, int(len(a) * p))] if a else 0

async def main():
    global lat, errs, visits
    print(f"{'users':>5} {'visits':>6} {'req':>6} {'p50ms':>6} {'p95ms':>6} {'p99ms':>6} {'err%':>5} {'MB total':>8}")
    for users, secs in STAGES:
        lat, errs, visits = [], 0, 0
        stop = time.time() + secs
        await asyncio.gather(*[worker(stop) for _ in range(users)])
        n = len(lat); e = errs / n if n else 1
        p95 = pct(lat, .95)
        print(f"{users:>5} {visits:>6} {n:>6} {pct(lat,.5):>6.0f} {p95:>6.0f} {pct(lat,.99):>6.0f} {e*100:>5.1f} {nbytes/1e6:>8.0f}", flush=True)
        if p95 > P95_MAX or e > ERR_MAX:
            print(f"STOP: slow or failing at {users} users (limit p95 {P95_MAX} ms, errors {ERR_MAX*100:.0f}%)"); return
        if nbytes > BYTES_CAP:
            print("STOP: data cap reached, limits not hit"); return
        await asyncio.sleep(15)
    print("DONE: all stages passed")
asyncio.run(main())

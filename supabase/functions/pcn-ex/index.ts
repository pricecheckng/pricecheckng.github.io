// PriceCheck NG - pcn-ex: lets the chart read exchanges through our own server
// when the user's network blocks them. Only these exchange hosts are allowed.
// Good answers are kept in memory for a few seconds so many people opening the same pair cost the exchange one call.
const ALLOW = new Set([
  "www.okx.com",
  "aws.okx.com",
  "api.mexc.com",
  "contract.mexc.com",
  "www.mexc.com",
  "api.upbit.com",
  "fapi.binance.com",
  "eapi.binance.com",
  "fapi.asterdex.com",
  "api.bybit.com",
  "api.gateio.ws",
  "api.bitget.com",
]);
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
};
const cache = new Map<string, { t: number; body: string }>();
const inflight = new Map<string, Promise<{ ok: boolean; status: number; body: string }>>();
const ttl = (u: URL) => /ticker|price/i.test(u.pathname) ? 4000 : /kline|candle|history/i.test(u.pathname) ? 15000 : 60000;
const J = { "content-type": "application/json" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const u = new URL(new URL(req.url).searchParams.get("u") || "");
    if (u.protocol !== "https:" || !ALLOW.has(u.hostname)) {
      return new Response(JSON.stringify({ error: "host not allowed" }), { status: 400, headers: { ...CORS, ...J } });
    }
    const key = u.toString(), now = Date.now(), t = ttl(u);
    const hit = cache.get(key);
    if (hit && now - hit.t < t) return new Response(hit.body, { status: 200, headers: { ...CORS, ...J, "x-cache": "hit" } });
    let p = inflight.get(key);
    if (!p) {
      p = (async () => {
        const r = await fetch(key, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 PriceCheckNG" }, signal: AbortSignal.timeout(9000) });
        return { ok: r.ok, status: r.status, body: await r.text() };
      })().finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    const r = await p;
    if (r.ok && r.body.length > 2 && r.body !== "[]") {
      cache.set(key, { t: Date.now(), body: r.body });
      if (cache.size > 300) for (const [k, v] of cache) if (Date.now() - v.t > 60000) cache.delete(k);
    }
    return new Response(r.body, { status: r.status, headers: { ...CORS, ...J } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 502, headers: { ...CORS, ...J } });
  }
});

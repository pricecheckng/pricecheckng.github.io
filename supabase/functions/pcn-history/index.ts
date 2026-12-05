// PCN history reader: the page asks this function for old daily history. The Turso token never reaches the browser.
// Only fixed questions are allowed, answers are cached, and each visitor is rate limited.
const TURSO = (Deno.env.get("TURSO_URL") || "").replace(/^libsql:\/\//, "https://");
const TOKEN = Deno.env.get("TURSO_READ_TOKEN") || Deno.env.get("TURSO_WRITE_TOKEN") || "";
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info" };
const J = { "content-type": "application/json" };

const cache = new Map<string, { t: number; body: string }>();
const hits = new Map<string, { t: number; n: number }>();
const TTL = 10 * 60 * 1000, LIMIT = 60;   // 60 requests a minute per visitor

async function q(sql: string, args: { type: string; value?: string }[]): Promise<unknown[][]> {
  const r = await fetch(TURSO + "/v2/pipeline", {
    method: "POST", headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ requests: [{ type: "execute", stmt: { sql, args } }, { type: "close" }] }), signal: AbortSignal.timeout(15000),
  });
  const j = await r.json();
  const x = j?.results?.[0];
  if (!r.ok || x?.type === "error") throw new Error("turso " + JSON.stringify(x?.error || j).slice(0, 160));
  const rows = x?.response?.result?.rows || [];
  return rows.map((row: { type: string; value?: string }[]) => row.map((c) => c.type === "null" ? null : c.type === "text" ? c.value : Number(c.value)));
}
const txt = (v: string) => ({ type: "text", value: v });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const ip = (req.headers.get("x-forwarded-for") || "x").split(",")[0].trim(), now = Date.now();
    const h = hits.get(ip);
    if (h && now - h.t < 60000) { if (++h.n > LIMIT) return new Response(JSON.stringify({ error: "slow down" }), { status: 429, headers: { ...CORS, ...J } }); } else hits.set(ip, { t: now, n: 1 });
    if (hits.size > 5000) for (const [k, v] of hits) if (now - v.t > 60000) hits.delete(k);

    const u = new URL(req.url).searchParams;
    const type = u.get("type") || "", days = Math.min(Math.max(parseInt(u.get("days") || "365") || 365, 1), 800);
    const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
    const key = type + "|" + (u.get("id") || "") + "|" + (u.get("cur") || "") + "|" + (u.get("source") || "") + "|" + (u.get("side") || "") + "|" + days;
    const hit = cache.get(key);
    if (hit && now - hit.t < TTL) return new Response(hit.body, { headers: { ...CORS, ...J, "x-cache": "hit", "cache-control": "public, max-age=300" } });

    let cols: string[], rows: unknown[][];
    if (type === "coin") {
      const id = u.get("id") || ""; if (!/^[a-z0-9._-]{1,80}$/i.test(id)) return new Response(JSON.stringify({ error: "bad id" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["day", "price_usd", "price_ngn", "market_cap_usd", "volume_24h_usd", "rank"];
      rows = await q("select day, price_usd, price_ngn, market_cap_usd, volume_24h_usd, rank from coins_daily where coin_id = ? and day >= ? order by day", [txt(id), txt(since)]);
    } else if (type === "points") {
      const id = u.get("id") || ""; if (!/^[a-z0-9._-]{1,80}$/i.test(id)) return new Response(JSON.stringify({ error: "bad id" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["ts", "price"];
      rows = await q("select ts, price from points_4h where coin_id = ? and ts >= ? order by ts", [txt(id), { type: "integer", value: String(Math.floor(Date.now() / 1000) - days * 86400) }]);
    } else if (type === "fx") {
      const cur = (u.get("cur") || "").toUpperCase(); if (!/^[A-Z]{3,5}$/.test(cur)) return new Response(JSON.stringify({ error: "bad currency" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["day", "per_usd"];
      rows = await q("select day, per_usd from fx_daily where currency = ? and day >= ? order by day", [txt(cur), txt(since)]);
    } else if (type === "p2p") {
      const cur = (u.get("cur") || "").toUpperCase(), source = u.get("source") || "", side = (u.get("side") || "").toLowerCase();
      if (!/^[A-Z]{3,5}$/.test(cur) || !/^[a-z0-9_-]{1,30}$/i.test(source) || !/^(buy|sell)$/.test(side)) return new Response(JSON.stringify({ error: "bad p2p query" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["day", "typical", "samples"];
      rows = await q("select day, typical, samples from p2p_daily where currency = ? and source = ? and side = ? and day >= ? order by day", [txt(cur), txt(source), txt(side), txt(since)]);
    } else if (type === "funding") {
      cols = ["day", "avg", "btc", "eth"];
      rows = await q("select day, avg, btc, eth from funding_daily where day >= ? order by day", [txt(since)]);
    } else if (type === "chain") {
      const id = u.get("id") || "_total"; if (!/^[A-Za-z0-9 ._-]{1,40}$/.test(id)) return new Response(JSON.stringify({ error: "bad chain" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["day", "tvl", "v7"];
      rows = await q("select day, tvl, v7 from chain_daily where chain = ? and day >= ? order by day", [txt(id), txt(since)]);
    } else if (type === "mentions") {
      const id = (u.get("id") || "_total").toUpperCase().replace(/^_TOTAL$/, "_total"); if (!/^[A-Za-z0-9_.-]{1,20}$/.test(id)) return new Response(JSON.stringify({ error: "bad coin" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["day", "n"];
      rows = await q("select day, n from mentions_daily where coin = ? and day >= ? order by day", [txt(id), txt(since)]);
    } else if (type === "treasury") {
      const id = (u.get("id") || "btc").toLowerCase(); if (!/^(btc|bnb)$/.test(id)) return new Response(JSON.stringify({ error: "bad asset" }), { status: 400, headers: { ...CORS, ...J } });
      cols = ["day", "total", "companies", "top_hold", "value_usd"];
      rows = await q("select day, total, companies, top_hold, value_usd from treasury_daily where asset = ? and day >= ? order by day", [txt(id), txt(since)]);
    } else if (type === "oi") {
      cols = ["day", "perp", "fut"];
      rows = await q("select day, perp, fut from oi_daily where day >= ? order by day", [txt(since)]);
    } else if (type === "alt") {
      cols = ["day", "idx"];
      rows = await q("select day, idx from alt_daily where day >= ? order by day", [txt(since)]);
    } else {
      return new Response(JSON.stringify({ error: "type must be coin, points, fx, p2p, funding, chain, mentions, treasury, oi or alt" }), { status: 400, headers: { ...CORS, ...J } });
    }
    const body = JSON.stringify({ cols, rows });
    if (rows.length) cache.set(key, { t: now, body });
    if (cache.size > 400) for (const [k, v] of cache) if (now - v.t > TTL) cache.delete(k);
    return new Response(body, { headers: { ...CORS, ...J, "cache-control": "public, max-age=300" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e).slice(0, 200) }), { status: 502, headers: { ...CORS, ...J } });
  }
});

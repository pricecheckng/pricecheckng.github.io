// PCN Binance prices: downloads the Binance 24h ticker list OUTSIDE the database and saves only the USDT pairs with one RPC.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function getJson(u: string, ms = 12000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(u, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" } });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  const urls = [
    "https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI",
    "https://api.binance.com/api/v3/ticker/24hr?type=MINI",
  ];
  let list: any[] | null = null;
  for (const u of urls) { try { const j = await getJson(u); if (Array.isArray(j) && j.length) { list = j; break; } } catch (_) { /* next */ } }
  if (!list) return Response.json({ ok: false, err: "binance unreachable" }, { status: 502 });
  const rows: [string, number, number][] = [];
  for (const e of list) {
    const s = String(e?.symbol || "");
    if (!s.endsWith("USDT")) continue;
    const px = Number(e.lastPrice), op = Number(e.openPrice);
    if (!(px > 0)) continue;
    rows.push([s, px, op > 0 ? op : 0]);
  }
  const { data, error } = await sb.rpc("feed_binance_apply", { p: rows });
  if (error) return Response.json({ ok: false, err: error.message }, { status: 500 });
  return Response.json({ ok: true, pairs: rows.length, saved: Number(data) || 0 });
});

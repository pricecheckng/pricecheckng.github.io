// PCN sparklines: fetches 4h candles OUTSIDE the database (Binance, then Bybit, then OKX) and saves them with one RPC.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

async function getJson(u: string, ms = 10000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(u, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" } });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const closes = (list: any[], rev: boolean): number[] => {
  const a = (Array.isArray(list) ? list : []).map((x) => Number(x?.[4])).filter((v) => isFinite(v));
  return rev ? a.reverse() : a;
};
const r8 = (v: number) => Math.round(v * 1e8) / 1e8;

async function sparkFor(sym: string): Promise<{ pts: number[]; src: string } | null> {
  const S = sym.toUpperCase();
  const tries: [string, () => Promise<number[]>][] = [
    ["bn", async () => closes(await getJson(`https://data-api.binance.vision/api/v3/klines?symbol=${S}USDT&interval=4h&limit=42`), false)],
    ["by", async () => closes((await getJson(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${S}USDT&interval=240&limit=42`))?.result?.list, true)],
    ["okx", async () => closes((await getJson(`https://www.okx.com/api/v5/market/candles?instId=${S}-USDT&bar=4H&limit=42`))?.data, true)],
  ];
  for (const [src, f] of tries) {
    try { const pts = await f(); if (pts.length >= 20) return { pts: pts.map(r8), src }; } catch (_) { /* next source */ }
  }
  return null;
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const apply = body?.apply !== false;
  const batch = Number.isInteger(body?.batch) ? body.batch : ((Math.floor(Date.now() / 1000 / 900)) % 7);
  const { data: list, error } = await sb.rpc("feed_spark_list", { p_batch: batch });
  if (error) return Response.json({ ok: false, err: error.message }, { status: 500 });
  const coins = (list || []) as { id: string; symbol: string; price_usd: number }[];
  const res = await Promise.all(coins.map(async (c) => ({ c, s: await sparkFor(c.symbol) })));
  const cnt: Record<string, number> = { bn: 0, by: 0, okx: 0 }; let skipped = 0;
  const rows: [string, number[]][] = [];
  for (const { c, s } of res) {
    if (!s) { skipped++; continue; }
    const last = s.pts[s.pts.length - 1];
    if (!(last > 0) || last < c.price_usd * 0.5 || last > c.price_usd * 2) { skipped++; continue; }
    rows.push([c.id, s.pts]); cnt[s.src]++;
  }
  let saved = 0;
  if (apply && rows.length) {
    const { data, error: e2 } = await sb.rpc("feed_spark_apply", { p: rows });
    if (e2) return Response.json({ ok: false, err: e2.message }, { status: 500 });
    saved = Number(data) || 0;
  }
  return Response.json({ ok: true, batch, coins: coins.length, rows: rows.length, saved, skipped, ...cnt, apply });
});

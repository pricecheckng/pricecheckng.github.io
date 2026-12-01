// PCN world P2P: fetches P2P adverts OUTSIDE the database (Bybit, OKX, Bitget, MEXC); the database keeps the same cleaning/saving SQL.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const H = { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" };

async function call(url: string, body?: unknown, ms = 15000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { method: body ? "POST" : "GET", signal: ctl.signal, headers: body ? { ...H, "Content-Type": "application/json" } : H, body: body ? JSON.stringify(body) : undefined });
    return await r.json();
  } finally { clearTimeout(t); }
}
const n = (v: unknown) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Number(v));
type Row = [string, string, number | null, number | null];
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const first = (a: unknown, b: unknown) => (a !== null && a !== undefined && a !== "" ? a : b);

async function forCurrency(c: string): Promise<Row[]> {
  const jobs: Promise<Row[]>[] = [];
  for (const s of ["1", "0"]) jobs.push(call("https://api2.bybit.com/fiat/otc/item/online", { tokenId: "USDT", currencyId: c, payment: [], side: s, size: "20", page: "1", amount: "", authMaker: false, canTrade: false })
    .then((j) => arr(j?.result?.items).map((x): Row => ["bybit", s, n(x.price), n(first(x.lastQuantity, x.quantity))])).catch(() => []));
  for (const s of ["sell", "buy"]) jobs.push(call(`https://www.okx.com/v3/c2c/tradingOrders/books?quoteCurrency=${c}&baseCurrency=USDT&side=${s}&paymentMethod=all&userType=all&showTrade=false&showFollow=false&showAlreadyTraded=false&isAbleFilter=false`)
    .then((j) => arr(j?.data?.[s]).map((x): Row => ["okx", s, n(x.price), n(x.availableAmount)])).catch(() => []));
  for (const s of ["1", "2"]) jobs.push(call("https://www.bitget.com/v1/p2p/pub/adv/queryAdvList", { side: Number(s), pageNo: 1, pageSize: 20, coinCode: "USDT", fiatCode: c, languageType: 0 })
    .then((j) => arr(j?.data?.dataList).map((x): Row => ["bitget", s, n(x.price), n(first(x.lastAmount, x.amount))])).catch(() => []));
  for (const s of ["BUY", "SELL"]) jobs.push(call(`https://p2p.mexc.com/api/market?allowTrade=false&blockTrade=false&coinId=128f589271cb4951b03e71e6323eb7be&countryCode=&currency=${c}&follow=false&haveTrade=false&page=1&payMethod=&tradeType=${s}`)
    .then((j) => arr(j?.data).map((x): Row => ["mexc", s, n(x.price), n(x.availableQuantity)])).catch(() => []));
  return (await Promise.all(jobs)).flat();
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const apply = body?.apply !== false;
  const { data: bt, error } = await sb.rpc("feed_p2p_batch", { p_batch: Number.isInteger(body?.batch) ? body.batch : null, p_apply: apply });
  if (error) return Response.json({ ok: false, err: error.message }, { status: 500 });
  const cur: string[] = bt?.currencies || [];
  const out = await Promise.all(cur.map(async (c) => {
    const rows = await forCurrency(c);
    const { data, error: e2 } = await sb.rpc("feed_p2p_apply", { p_cur: c, p_rows: rows, p_apply: apply });
    const by: Record<string, number> = {}; for (const r of rows) by[r[0]] = (by[r[0]] || 0) + 1;
    return e2 ? c + ":ERR " + e2.message : `${c}:${data}(${JSON.stringify(by)})`;
  }));
  return Response.json({ ok: true, batch: bt?.batch, of: bt?.nb, apply, result: out });
});

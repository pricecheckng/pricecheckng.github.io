// PCN collector (test phase): fetches exchange tickers OUTSIDE the database, cleans them and sends one batch per exchange.
// It writes only to private.feed_markets_test through feed_apply, so nothing the site reads is touched yet.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type Row = [string, number, number];
const num = (v: unknown) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? NaN : Number(v));
const endsWith = (s: unknown, suf: string) => typeof s === "string" && s.toUpperCase().endsWith(suf.toUpperCase());
const cut = (s: string, n: number) => s.slice(0, s.length - n).toUpperCase();
const part = (s: string, sep: string, i: number) => (s.split(sep)[i] || "").toUpperCase();

const SRC: Record<string, { url: string; parse: (j: any) => Row[] }> = {
  binance: { url: "https://data-api.binance.vision/api/v3/ticker/24hr?type=MINI", parse: (j) => (j || []).filter((x: any) => endsWith(x.symbol, "USDT")).map((x: any) => [cut(x.symbol, 4), num(x.lastPrice), num(x.quoteVolume)]) },
  bybit: { url: "https://api.bybit.com/v5/market/tickers?category=spot", parse: (j) => (j?.result?.list || []).filter((x: any) => endsWith(x.symbol, "USDT")).map((x: any) => [cut(x.symbol, 4), num(x.lastPrice), num(x.turnover24h)]) },
  okx: { url: "https://www.okx.com/api/v5/market/tickers?instType=SPOT", parse: (j) => (j?.data || []).filter((x: any) => endsWith(x.instId, "-USDT")).map((x: any) => [part(x.instId, "-", 0), num(x.last), num(x.volCcy24h)]) },
  kucoin: { url: "https://api.kucoin.com/api/v1/market/allTickers", parse: (j) => (j?.data?.ticker || []).filter((x: any) => endsWith(x.symbol, "-USDT")).map((x: any) => [part(x.symbol, "-", 0), num(x.last), num(x.volValue)]) },
  gate: { url: "https://api.gateio.ws/api/v4/spot/tickers", parse: (j) => (j || []).filter((x: any) => { const p = String(x.currency_pair || "").split("_"); return p.length === 2 && p[1] === "USDT"; }).map((x: any) => [part(x.currency_pair, "_", 0), num(x.last), num(x.quote_volume)]) },
  mexc: { url: "https://api.mexc.com/api/v3/ticker/24hr", parse: (j) => (j || []).filter((x: any) => endsWith(x.symbol, "USDT")).map((x: any) => [cut(x.symbol, 4), num(x.lastPrice), num(x.quoteVolume)]) },
  bitget: { url: "https://api.bitget.com/api/v2/spot/market/tickers", parse: (j) => (j?.data || []).filter((x: any) => endsWith(x.symbol, "USDT")).map((x: any) => [cut(x.symbol, 4), num(x.lastPr ?? x.close ?? x.last), num(x.usdtVolume ?? x.quoteVolume)]) },
  htx: { url: "https://api.huobi.pro/market/tickers", parse: (j) => (j?.data || []).filter((x: any) => String(x.symbol || "").endsWith("usdt")).map((x: any) => [cut(x.symbol, 4), num(x.close), num(x.vol)]) },
  cryptocom: { url: "https://api.crypto.com/exchange/v1/public/get-tickers", parse: (j) => (j?.result?.data || []).filter((x: any) => endsWith(x.i, "_USDT")).map((x: any) => [part(x.i, "_", 0), num(x.a), isFinite(num(x.vv)) ? num(x.vv) : num(x.v) * num(x.a)]) },
  lbank: { url: "https://api.lbkex.com/v2/ticker/24hr.do?symbol=all", parse: (j) => (j?.data || []).filter((x: any) => String(x.symbol || "").endsWith("_usdt")).map((x: any) => [part(x.symbol, "_", 0), num(x.ticker?.latest), num(x.ticker?.turnover)]) },
  whitebit: { url: "https://whitebit.com/api/v4/public/ticker", parse: (j) => Object.entries(j || {}).filter(([k]) => k.endsWith("_USDT")).map(([k, v]: [string, any]) => [part(k, "_", 0), num(v.last_price), num(v.quote_volume)]) },
  bitmart: { url: "https://api-cloud.bitmart.com/spot/quotation/v3/tickers", parse: (j) => (j?.data || []).filter((x: any) => String(x[0] || "").endsWith("_USDT")).map((x: any) => [part(x[0], "_", 0), num(x[1]), num(x[3])]) },
  coinex: { url: "https://api.coinex.com/v2/spot/ticker", parse: (j) => (j?.data || []).filter((x: any) => endsWith(x.market, "USDT")).map((x: any) => [cut(x.market, 4), num(x.last), num(x.value)]) },
  poloniex: { url: "https://api.poloniex.com/markets/ticker24h", parse: (j) => (j || []).filter((x: any) => String(x.symbol || "").endsWith("_USDT")).map((x: any) => [part(x.symbol, "_", 0), num(x.close), num(x.amount)]) },
  digifinex: { url: "https://openapi.digifinex.com/v3/ticker", parse: (j) => (j?.ticker || []).filter((x: any) => String(x.symbol || "").endsWith("_usdt")).map((x: any) => [part(x.symbol, "_", 0), num(x.last), num(x.base_vol)]) },
  xt: { url: "https://sapi.xt.com/v4/public/ticker/24h", parse: (j) => (j?.result || []).filter((x: any) => String(x.s || "").endsWith("_usdt")).map((x: any) => [part(x.s, "_", 0), num(x.c), num(x.v)]) },
};

// Keep only usable rows (>= $50,000 daily volume, sane price); one row per symbol: price of the biggest market, volumes added.
function finish(rows: Row[]): Row[] {
  const m = new Map<string, { px: number; best: number; vol: number }>();
  for (const [sym, px, vol] of rows) {
    if (!sym || !(px > 0) || px > 1e9 || !(vol >= 0)) continue;
    const o = m.get(sym);
    if (!o) m.set(sym, { px, best: vol, vol });
    else { o.vol += vol; if (vol > o.best) { o.best = vol; o.px = px; } }
  }
  const out: Row[] = [];
  for (const [sym, o] of m) if (o.vol >= 50000) out.push([sym, o.px, Math.round(o.vol)]);
  return out;
}

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  const { data: due } = await sb.rpc("feed_due", { n: 8 });
  const list = ((due || []) as { exchange: string }[]).map((d) => d.exchange).filter((e) => SRC[e]);
  const ran = await Promise.all(list.map(async (ex) => {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 25000);
      const r = await fetch(SRC[ex].url, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" } });
      clearTimeout(t);
      if (!r.ok) throw new Error("http " + r.status);
      const rows = finish(SRC[ex].parse(await r.json()));
      const { data, error } = await sb.rpc("feed_apply", { p: { ex, ok: true, rows } });
      if (error) throw new Error(error.message);
      return { ex, sent: rows.length, ...(data as object) };
    } catch (e) {
      const err = String((e as Error)?.message || e).slice(0, 100);
      await sb.rpc("feed_apply", { p: { ex, ok: false, err } });
      return { ex, err };
    }
  }));
  return new Response(JSON.stringify({ ran }), { headers: { "Content-Type": "application/json" } });
});

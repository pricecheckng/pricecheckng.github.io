// PCN spreads: fetches best bid/ask from 34 exchanges OUTSIDE the database, in 3 groups (one call each, to stay inside the CPU limit).
// The database keeps the original update SQL (feed_spread_apply).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const H = { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" };
async function getJson(u: string, ms = 20000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(u, { signal: ctl.signal, headers: H }); if (!r.ok) throw new Error("http " + r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
type R = [string, number | null, number | null]; // sym, bid, ask
const n = (v: unknown) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? null : Number(v));
const A = (v: any): any[] => (Array.isArray(v) ? v : []);
const O = (v: any): [string, any][] => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []);
const up = (s: string) => s.toUpperCase();
const ends = (s: any, suf: string) => typeof s === "string" && s.endsWith(suf);
const cut = (s: string, k: number) => up(s.slice(0, s.length - k));
const sp = (s: string, sep: string, i: number) => up((s.split(sep)[i] || ""));
const first = (a: unknown, b: unknown) => (n(a) !== null ? a : b);

const SRC: [string, string | (() => string), (j: any) => R[]][] = [
  ["binance", "https://data-api.binance.vision/api/v3/ticker/bookTicker", (j) => A(j).filter((x) => ends(x.symbol, "USDT")).map((x): R => [cut(x.symbol, 4), n(x.bidPrice), n(x.askPrice)])],
  ["mexc", "https://api.mexc.com/api/v3/ticker/bookTicker", (j) => A(j).filter((x) => ends(x.symbol, "USDT")).map((x): R => [cut(x.symbol, 4), n(x.bidPrice), n(x.askPrice)])],
  ["bybit", "https://api.bybit.com/v5/market/tickers?category=spot", (j) => A(j?.result?.list).filter((x) => ends(x.symbol, "USDT")).map((x): R => [cut(x.symbol, 4), n(x.bid1Price), n(x.ask1Price)])],
  ["okx", "https://www.okx.com/api/v5/market/tickers?instType=SPOT", (j) => A(j?.data).filter((x) => ends(x.instId, "-USDT")).map((x): R => [sp(x.instId, "-", 0), n(x.bidPx), n(x.askPx)])],
  ["kucoin", "https://api.kucoin.com/api/v1/market/allTickers", (j) => A(j?.data?.ticker).filter((x) => ends(x.symbol, "-USDT")).map((x): R => [sp(x.symbol, "-", 0), n(x.buy), n(x.sell)])],
  ["gate", "https://api.gateio.ws/api/v4/spot/tickers", (j) => A(j).filter((x) => ends(x.currency_pair, "_USDT")).map((x): R => [sp(x.currency_pair, "_", 0), n(x.highest_bid), n(x.lowest_ask)])],
  ["bitget", "https://api.bitget.com/api/v2/spot/market/tickers", (j) => A(j?.data).filter((x) => ends(x.symbol, "USDT")).map((x): R => [cut(x.symbol, 4), n(x.bidPr), n(x.askPr)])],
  ["htx", "https://api.huobi.pro/market/tickers", (j) => A(j?.data).filter((x) => ends(x.symbol, "usdt")).map((x): R => [cut(x.symbol, 4), n(x.bid), n(x.ask)])],
  ["bitstamp", "https://www.bitstamp.net/api/v2/ticker/", (j) => A(j).filter((x) => ends(x.pair, "/USD")).map((x): R => [sp(x.pair, "/", 0), n(x.bid), n(x.ask)])],
  ["bitvavo", "https://api.bitvavo.com/v2/ticker/book", (j) => A(j).filter((x) => ends(x.market, "-EUR")).map((x): R => [sp(x.market, "-", 0), n(x.bid), n(x.ask)])],
  ["digifinex", "https://openapi.digifinex.com/v3/ticker", (j) => A(j?.ticker).filter((x) => ends(x.symbol, "_usdt")).map((x): R => [sp(x.symbol, "_", 0), n(x.buy), n(x.sell)])],
  ["lbank", "https://api.lbkex.com/v2/supplement/ticker/bookTicker.do?symbol=all", (j) => A(j?.data).filter((x) => ends(x.symbol, "_usdt")).map((x): R => [sp(x.symbol, "_", 0), n(x.bidPrice), n(x.askPrice)])],
  ["xt", "https://sapi.xt.com/v4/public/ticker/book", (j) => A(j?.result).filter((x) => ends(x.s, "_usdt")).map((x): R => [sp(x.s, "_", 0), n(x.bp), n(x.ap)])],
  ["phemex", "https://api.phemex.com/md/spot/ticker/24hr/all", (j) => A(j?.result).filter((x) => typeof x.symbol === "string" && x.symbol.startsWith("s") && x.symbol.endsWith("USDT")).map((x): R => { const b = n(x.bidEp), a = n(x.askEp); return [up(x.symbol.slice(1, x.symbol.length - 4)), b === null ? null : b / 1e8, a === null ? null : a / 1e8]; })],
  ["cryptocom", "https://api.crypto.com/exchange/v1/public/get-tickers", (j) => A(j?.result?.data).filter((x) => ends(x.i, "_USDT")).map((x): R => [sp(x.i, "_", 0), n(x.b), n(x.k)])],
  ["whitebit", "https://whitebit.com/api/v1/public/tickers", (j) => O(j?.result).filter(([k]) => k.endsWith("_USDT")).map(([k, v]): R => [sp(k, "_", 0), n(first(v?.ticker?.bid, v?.bid)), n(first(v?.ticker?.ask, v?.ask))])],
  ["poloniex", "https://api.poloniex.com/markets/ticker24h", (j) => A(j).filter((x) => ends(x.symbol, "_USDT")).map((x): R => [sp(x.symbol, "_", 0), n(x.bid), n(x.ask)])],
  ["bingx", () => "https://open-api.bingx.com/openApi/spot/v1/ticker/24hr?timestamp=" + Date.now(), (j) => A(j?.data).filter((x) => ends(x.symbol, "-USDT")).map((x): R => [sp(x.symbol, "-", 0), n(x.bidPrice), n(x.askPrice)])],
  ["valr", "https://api.valr.com/v1/public/marketsummary", (j) => A(j).filter((x) => ends(x.currencyPair, "USDT")).map((x): R => [up(String(x.currencyPair).replace(/USDT$/, "")), n(x.bidPrice), n(x.askPrice)])],
  ["btcturk", "https://api.btcturk.com/api/v2/ticker", (j) => A(j?.data).filter((x) => x.denominatorSymbol === "USDT").map((x): R => [up(String(x.numeratorSymbol)), n(x.bid), n(x.ask)])],
  ["kraken", "https://api.kraken.com/0/public/Ticker", (j) => O(j?.result).filter(([k]) => /USD$/.test(k) && !/(USDT|USDC)$/.test(k)).flatMap(([k, v]): R[] => {
    const b0 = k.replace(/USD$/, "");
    let b = /^X(XBT|ETH|ETC|LTC|MLN|REP|XDG|XLM|XMR|XRP|ZEC)Z?$/.test(b0) ? b0.replace(/^X|Z$/g, "") : b0;
    if (b.length < 2 || b.length > 12) return [];
    b = b === "XBT" ? "BTC" : b === "XDG" ? "DOGE" : b;
    return [[up(b), n(v?.b?.[0]), n(v?.a?.[0])]];
  })],
  ["bitfinex", "https://api-pub.bitfinex.com/v2/tickers?symbols=ALL", (j) => A(j).filter((x) => typeof x?.[0] === "string" && x[0].startsWith("t")).flatMap((x): R[] => {
    const s = String(x[0]).slice(1); let b: string, q: string;
    if (s.includes(":")) { b = s.split(":")[0]; q = s.split(":")[1] || ""; } else { b = s.slice(0, s.length - 3); q = s.slice(-3); }
    if (q !== "USD" || b.startsWith("TEST") || b.length < 2 || b.length > 12) return [];
    const M: Record<string, string> = { DSH: "DASH", IOT: "IOTA", BAB: "BCH", UST: "USDT", ALG: "ALGO", ATO: "ATOM", QTM: "QTUM", MNA: "MANA" };
    return [[up(M[b] || b), n(x[1]), n(x[3])]];
  })],
  ["bit2me", "https://gateway.bit2me.com/v2/trading/tickers", (j) => A(j).filter((x) => ends(x.symbol, "/EUR")).map((x): R => [sp(x.symbol, "/", 0), n(x.bid), n(x.ask)])],
  ["bigone", "https://big.one/api/v3/asset_pairs/tickers", (j) => A(j?.data).filter((x) => ends(x.asset_pair_name, "-USDT")).map((x): R => [sp(x.asset_pair_name, "-", 0), n(x.bid?.price), n(x.ask?.price)])],
  ["wazirx", "https://api.wazirx.com/sapi/v1/tickers/24hr", (j) => A(j).filter((x) => x.quoteAsset === "usdt").map((x): R => [up(String(x.baseAsset)), n(x.bidPrice), n(x.askPrice)])],
  ["bitso", "https://api.bitso.com/v3/ticker/", (j) => A(j?.payload).filter((x) => ends(x.book, "_usd") || ends(x.book, "_usdt")).map((x): R => [sp(x.book, "_", 0), n(x.bid), n(x.ask)])],
  ["luno", "https://api.luno.com/api/1/tickers", (j) => A(j?.tickers).filter((x) => /(USDT|USDC|USD|ZAR|NGN|UGX|EUR|GBP)$/.test(String(x.pair))).map((x): R => { const b = String(x.pair).replace(/(USDT|USDC|USD|ZAR|NGN|UGX|EUR|GBP)$/, ""); return [up(b === "XBT" ? "BTC" : b), n(x.bid), n(x.ask)]; })],
  ["coinone", "https://api.coinone.co.kr/public/v2/ticker_new/KRW", (j) => A(j?.tickers).filter((x) => x.quote_currency === "krw").map((x): R => [up(String(x.target_currency)), n(x.best_bids?.[0]?.price), n(x.best_asks?.[0]?.price)])],
  ["korbit", "https://api.korbit.co.kr/v2/tickers", (j) => A(j?.data).filter((x) => ends(x.symbol, "_krw")).map((x): R => [sp(x.symbol, "_", 0), n(x.bestBidPrice), n(x.bestAskPrice)])],
  ["bitkub", "https://api.bitkub.com/api/market/ticker", (j) => O(j).filter(([k]) => k.startsWith("THB_")).map(([k, v]): R => [up(k.slice(4)), n(v?.highestBid), n(v?.lowestAsk)])],
];
const GROUPS = 3;

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const apply = body?.apply !== false;
  const g = Number.isInteger(body?.group) ? body.group : 0;
  const mine = SRC.filter((_, i) => i % GROUPS === g);
  const counts: Record<string, number | string> = {};
  const rows: [string, string, number, number][] = [];
  await Promise.all(mine.map(async ([src, u, parse]) => {
    try {
      const parsed = parse(await getJson(typeof u === "function" ? u() : u));
      counts[src] = parsed.length;
      for (const [sym, bid, ask] of parsed) if (bid !== null && ask !== null && bid > 0 && ask >= bid && sym) rows.push([sym, src, bid, ask]);
    } catch (e) { counts[src] = "failed"; }
  }));
  let updated = 0;
  if (rows.length) {
    const { data, error } = await sb.rpc("feed_spread_apply", { p: rows, p_apply: apply });
    if (error) return Response.json({ ok: false, err: error.message, counts }, { status: 500 });
    updated = Number(data) || 0;
  }
  return Response.json({ ok: true, group: g, apply, updated, valid_rows: rows.length, counts });
});

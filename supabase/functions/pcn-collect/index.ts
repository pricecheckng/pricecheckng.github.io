// PCN collector (test phase): fetches exchange tickers OUTSIDE the database, cleans them and sends one batch per exchange.
// It writes only to private.feed_markets_test through feed_apply, so nothing the site reads is touched yet.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type Row = [string, number, number];
const num = (v: unknown) => (v === null || v === undefined || v === "" || !isFinite(Number(v)) ? NaN : Number(v));
const endsWith = (s: unknown, suf: string) => typeof s === "string" && s.toUpperCase().endsWith(suf.toUpperCase());
const cut = (s: string, n: number) => s.slice(0, s.length - n).toUpperCase();
const part = (s: string, sep: string, i: number) => (s.split(sep)[i] || "").toUpperCase();

async function getJson(u: string, ms = 20000): Promise<any> {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(u, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" } });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
// One small request per coin, all at once; a coin that fails is skipped.
async function each(coins: string[], url: (c: string) => string, row: (c: string, j: any) => Row): Promise<Row[]> {
  const res = await Promise.allSettled(coins.map(async (c) => row(c, await getJson(url(c)))));
  return res.flatMap((x) => (x.status === "fulfilled" ? [x.value] : []));
}
type FX = Record<string, number>;
const dv = (x: number, r: number) => (r > 0 ? x / r : NaN);
const arr = (v: any): any[] => (Array.isArray(v) ? v : []);
const obj = (v: any): [string, any][] => (v && typeof v === "object" && !Array.isArray(v) ? Object.entries(v) : []);
const SRC: Record<string, { url?: string | (() => string); parse?: (j: any, F: FX) => Row[]; load?: (F: FX) => Promise<Row[]> }> = {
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

  // ---- exchanges that quote in euros, won, baht, yen and so on: converted to dollars with the site's own exchange rates ----
  kraken: { url: "https://api.kraken.com/0/public/Ticker", parse: (j, F) => obj(j?.result).flatMap(([k, v]: [string, any]) => {
    const m = k.match(/(USDT|USDC|USD|EUR)$/); if (!m) return [];
    const b0 = k.replace(/(USDT|USDC|USD|EUR)$/, "");
    const b = /^X(XBT|ETH|ETC|LTC|MLN|REP|XDG|XLM|XMR|XRP|ZEC)Z?$/.test(b0) ? b0.replace(/^X|Z$/g, "") : b0;
    const sym = (b === "XBT" ? "BTC" : b === "XDG" ? "DOGE" : b).toUpperCase();
    const px = num(v?.c?.[0]); const pu = m[1] === "EUR" ? dv(px, F.EUR) : px;
    if (!(pu > 0) || sym.length < 2 || sym.length > 12) return [];
    return [[sym, pu, num(v?.v?.[1]) * pu] as Row];
  }) },
  bitstamp: { url: "https://www.bitstamp.net/api/v2/ticker/", parse: (j, F) => arr(j).flatMap((x: any) => {
    const [b, q] = String(x.pair || "").split("/");
    if ((x.market_type || "SPOT") !== "SPOT" || String(x.pair).includes("PERP") || !["USD", "USDT", "USDC", "EUR"].includes(q)) return [];
    const last = num(x.last); const px = q === "EUR" ? dv(last, F.EUR) : last;
    return [[b.toUpperCase(), px, num(x.volume) * px] as Row];
  }) },
  bitfinex: { url: "https://api-pub.bitfinex.com/v2/tickers?symbols=ALL", parse: (j) => arr(j).flatMap((x: any) => {
    if (!String(x[0] || "").startsWith("t")) return [];
    const s = String(x[0]).slice(1);
    const b = s.includes(":") ? s.split(":")[0] : s.slice(0, -3); const q = s.includes(":") ? s.split(":")[1] : s.slice(-3);
    if (!["USD", "UST"].includes(q) || b.startsWith("TEST")) return [];
    const map: Record<string, string> = { DSH: "DASH", IOT: "IOTA", BAB: "BCH", UST: "USDT", ALG: "ALGO", ATO: "ATOM", QTM: "QTUM", MNA: "MANA" };
    const sym = (map[b] || b).toUpperCase(); const px = num(x[7]);
    if (!(px > 0) || b.length < 2 || b.length > 12) return [];
    return [[sym, px, num(x[8]) * px] as Row];
  }) },
  bitvavo: { url: "https://api.bitvavo.com/v2/ticker/24h", parse: (j, F) => arr(j).filter((x: any) => String(x.market || "").split("-")[1] === "EUR").map((x: any) => [part(x.market, "-", 0), dv(num(x.last), F.EUR), dv(num(x.volumeQuote), F.EUR)] as Row) },
  valr: { url: "https://api.valr.com/v1/public/marketsummary", parse: (j, F) => arr(j).filter((x: any) => /(USDT|USDC|ZAR)$/.test(x.currencyPair || "")).map((x: any) => {
    const zar = String(x.currencyPair).endsWith("ZAR");
    return [String(x.currencyPair).replace(/(USDT|USDC|ZAR)$/, "").toUpperCase(), zar ? dv(num(x.lastTradedPrice), F.ZAR) : num(x.lastTradedPrice), zar ? dv(num(x.quoteVolume), F.ZAR) : num(x.quoteVolume)] as Row;
  }) },
  btcturk: { url: "https://api.btcturk.com/api/v2/ticker", parse: (j) => arr(j?.data).filter((x: any) => x.denominatorSymbol === "USDT").map((x: any) => [String(x.numeratorSymbol).toUpperCase(), num(x.last), num(x.volume) * num(x.last)] as Row) },
  coinbase: { url: "https://api.coinbase.com/api/v3/brokerage/market/products?product_type=SPOT&limit=1000", parse: (j) => arr(j?.products).filter((x: any) => ["USD", "USDT", "USDC"].includes(x.quote_currency_id) && String(x.trading_disabled ?? "false") === "false" && (x.status ?? "online") === "online").map((x: any) => [part(x.product_id, "-", 0), num(x.price), num(x.approximate_quote_24h_volume)] as Row) },
  bingx: { url: () => "https://open-api.bingx.com/openApi/spot/v1/ticker/24hr?timestamp=" + Date.now(), parse: (j) => arr(j?.data).filter((x: any) => endsWith(x.symbol, "-USDT")).map((x: any) => [part(x.symbol, "-", 0), num(x.lastPrice), num(x.quoteVolume)] as Row) },
  phemex: { url: "https://api.phemex.com/md/spot/ticker/24hr/all", parse: (j) => arr(j?.result).filter((x: any) => /^s.*USDT$/.test(x.symbol || "") && x.symbol.length > 6).map((x: any) => [String(x.symbol).slice(1, -4).toUpperCase(), num(x.lastEp) / 1e8, num(x.turnoverEv) / 1e8] as Row) },
  bigone: { url: "https://big.one/api/v3/asset_pairs/tickers", parse: (j) => arr(j?.data).filter((x: any) => endsWith(x.asset_pair_name, "-USDT")).map((x: any) => [part(x.asset_pair_name, "-", 0), num(x.close), num(x.volume) * num(x.close)] as Row) },
  pionex: { url: "https://api.pionex.com/api/v1/market/tickers", parse: (j) => arr(j?.data?.tickers).filter((x: any) => endsWith(x.symbol, "_USDT")).map((x: any) => [part(x.symbol, "_", 0), num(x.close), num(x.amount)] as Row) },
  bit2me: { url: "https://gateway.bit2me.com/v2/trading/tickers", parse: (j, F) => arr(j).filter((x: any) => endsWith(x.symbol, "/EUR")).map((x: any) => {
    const c = num(x.close); const qv = isFinite(num(x.quoteVolume)) ? num(x.quoteVolume) : num(x.baseVolume) * c;
    return [part(x.symbol, "/", 0), dv(c, F.EUR), dv(qv, F.EUR)] as Row;
  }) },
  hashkey: { url: "https://api-glb.hashkey.com/quote/v1/ticker/24hr", parse: (j) => arr(j).filter((x: any) => endsWith(x.s, "USDT") && String(x.s).length > 5).map((x: any) => [cut(x.s, 4), num(x.c), num(x.qv)] as Row) },
  wazirx: { url: "https://api.wazirx.com/sapi/v1/tickers/24hr", parse: (j, F) => {
    const best = new Map<string, { pri: number; row: Row }>();
    for (const x of arr(j)) {
      const q = x.quoteAsset; if (q !== "usdt" && !(q === "inr" && F.INR > 0)) continue;
      const lp = num(x.lastPrice); if (!(lp > 0)) continue;
      const px = q === "usdt" ? lp : lp / F.INR; const qv = (num(x.volume) * lp) / (q === "usdt" ? 1 : F.INR);
      const sym = String(x.baseAsset || "").toUpperCase(); const pri = q === "usdt" ? 0 : 1;
      const o = best.get(sym); if (!o || pri < o.pri) best.set(sym, { pri, row: [sym, px, qv] });
    }
    return [...best.values()].map((o) => o.row);
  } },
  bitopro: { url: "https://api.bitopro.com/v3/tickers", parse: (j) => arr(j?.data).filter((x: any) => String(x.pair || "").endsWith("_usdt")).map((x: any) => [part(x.pair, "_", 0), num(x.lastPrice), num(x.volume24hr) * num(x.lastPrice)] as Row) },
  bitso: { url: "https://api.bitso.com/v3/ticker/", parse: (j) => arr(j?.payload).filter((x: any) => /_(usd|usdt)$/.test(x.book || "")).map((x: any) => [part(x.book, "_", 0), num(x.last), num(x.volume) * num(x.last)] as Row) },
  luno: { url: "https://api.luno.com/api/1/tickers", parse: (j, F) => arr(j?.tickers).flatMap((x: any) => {
    const p = String(x.pair || ""); const m = p.match(/(USDT|USDC|USD|ZAR|NGN|UGX|EUR|GBP)$/); if (!m) return [];
    const b = p.replace(/(USDT|USDC|USD|ZAR|NGN|UGX|EUR|GBP)$/, ""); const rate = ["USDT", "USDC", "USD"].includes(m[1]) ? 1 : F[m[1]];
    const px = num(x.last_trade); if (!(rate > 0) || !(px > 0) || b.length < 2 || b.length > 12) return [];
    return [[(b === "XBT" ? "BTC" : b).toUpperCase(), px / rate, (num(x.rolling_24_hour_volume) * px) / rate] as Row];
  }) },
  upbit: { url: "https://api.upbit.com/v1/ticker/all?quote_currencies=KRW", parse: (j, F) => arr(j).filter((x: any) => String(x.market || "").startsWith("KRW-")).map((x: any) => [part(x.market, "-", 1), dv(num(x.trade_price), F.KRW), dv(num(x.acc_trade_price_24h), F.KRW)] as Row) },
  bithumb: { url: "https://api.bithumb.com/public/ticker/ALL_KRW", parse: (j, F) => obj(j?.data).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k.toUpperCase(), dv(num(v.closing_price), F.KRW), dv(num(v.acc_trade_value_24H), F.KRW)] as Row) },
  coinone: { url: "https://api.coinone.co.kr/public/v2/ticker_new/KRW", parse: (j, F) => arr(j?.tickers).filter((x: any) => x.quote_currency === "krw").map((x: any) => [String(x.target_currency).toUpperCase(), dv(num(x.last), F.KRW), dv(num(x.quote_volume), F.KRW)] as Row) },
  korbit: { url: "https://api.korbit.co.kr/v2/tickers", parse: (j, F) => arr(j?.data).filter((x: any) => String(x.symbol || "").endsWith("_krw")).map((x: any) => [part(x.symbol, "_", 0), dv(num(x.close), F.KRW), dv(num(x.quoteVolume), F.KRW)] as Row) },
  bitkub: { url: "https://api.bitkub.com/api/market/ticker", parse: (j, F) => obj(j).filter(([k]) => k.startsWith("THB_")).map(([k, v]) => [k.slice(4).toUpperCase(), dv(num(v.last), F.THB), dv(num(v.quoteVolume), F.THB)] as Row) },
  bitbank: { url: "https://public.bitbank.cc/tickers", parse: (j, F) => arr(j?.data).filter((x: any) => String(x.pair || "").endsWith("_jpy")).map((x: any) => [part(x.pair, "_", 0), dv(num(x.last), F.JPY), dv(num(x.vol) * num(x.last), F.JPY)] as Row) },
  foxbit: { url: "https://api.foxbit.com.br/rest/v3/markets/ticker/24hr", parse: (j, F) => arr(j?.data).filter((x: any) => String(x.market_symbol || "").endsWith("brl")).map((x: any) => {
    const lp = num(x.last_trade?.price); const qv = isFinite(num(x.rolling_24h?.quote_volume)) ? num(x.rolling_24h.quote_volume) : num(x.rolling_24h?.volume) * lp;
    return [String(x.market_symbol).replace(/brl$/, "").toUpperCase(), dv(lp, F.BRL), dv(qv, F.BRL)] as Row;
  }) },
  paribu: { url: "https://www.paribu.com/ticker", parse: (j, F) => obj(j).filter(([k, v]) => k.endsWith("_TL") && v && typeof v === "object").map(([k, v]) => [part(k, "_", 0), dv(num(v.last), F.TRY), dv(num(v.volume) * num(v.last), F.TRY)] as Row) },
  buda: { url: "https://www.buda.com/api/v2/tickers", parse: (j, F) => arr(j?.tickers).flatMap((x: any) => {
    if (!/-(CLP|COP|PEN)$/.test(x.market_id || "")) return [];
    const rate = F[String(x.last_price?.[1] || "")]; const lp = num(x.last_price?.[0]);
    return rate > 0 ? [[part(x.market_id, "-", 0), lp / rate, (num(x.volume?.[0]) * lp) / rate] as Row] : [];
  }) },
  deribit: { url: "https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=USDC&kind=spot", parse: (j) => arr(j?.result).filter((x: any) => String(x.instrument_name || "").endsWith("_USDC")).map((x: any) => {
    const px = isFinite(num(x.last)) ? num(x.last) : num(x.mark_price);
    return [part(x.instrument_name, "_", 0), px, isFinite(num(x.volume_usd)) ? num(x.volume_usd) : num(x.volume) * px] as Row;
  }) },
  // ---- small exchanges that need one request per coin ----
  btcmarkets: { load: async (F) => each(["BTC","ETH","XRP","SOL","LTC","DOGE","ADA","LINK","USDT","USDC","AVAX","DOT","POL","XLM","BNB","PEPE","SHIB","UNI","AAVE","TRX"], (c) => "https://api.btcmarkets.net/v3/markets/" + c + "-AUD/ticker", (c, j) => [c, dv(num(j.lastPrice), F.AUD), dv(num(j.volumeQte24h), F.AUD)]) },
  bitflyer: { load: async (F) => each(["BTC","ETH","XRP","XLM","MONA"], (c) => "https://api.bitflyer.com/v1/ticker?product_code=" + c + "_JPY", (c, j) => [c, dv(num(j.ltp), F.JPY), dv(num(j.volume_by_product) * num(j.ltp), F.JPY)]) },
  btcbox: { load: async (F) => each(["btc","eth","ltc","bch"], (c) => "https://www.btcbox.co.jp/api/v1/ticker?coin=" + c, (c, j) => [c.toUpperCase(), dv(num(j.last), F.JPY), dv(num(j.vol) * num(j.last), F.JPY)]) },
  coincheck: { load: async (F) => each(["BTC"], () => "https://coincheck.com/api/ticker", (c, j) => [c, dv(num(j.last), F.JPY), dv(num(j.volume) * num(j.last), F.JPY)]) },
  independentreserve: { load: async (F) => each(["xbt","eth","xrp","ltc","sol","doge","ada","link"], (c) => "https://api.independentreserve.com/Public/GetMarketSummary?primaryCurrencyCode=" + c + "&secondaryCurrencyCode=aud", (c, j) => [c === "xbt" ? "BTC" : c.toUpperCase(), dv(num(j.LastPrice), F.AUD), dv(num(j.DayVolumeXbt) * num(j.LastPrice), F.AUD)]) },
  coinjar: { load: async (F) => each(["BTC","ETH","XRP","LTC","SOL","DOGE","ADA","LINK"], (c) => "https://data.exchange.coinjar.com/products/" + c + "AUD/ticker", (c, j) => [c, dv(num(j.last), F.AUD), dv(num(j.volume) * num(j.last), F.AUD)]) },
};

// Keep usable rows (any volume above zero, sane price); one row per symbol: price of the biggest market, volumes added.
function finish(rows: Row[]): Row[] {
  const m = new Map<string, { px: number; best: number; vol: number }>();
  for (const [sym, px, vol] of rows) {
    if (!sym || !(px > 0) || px > 1e9 || !(vol >= 0)) continue;
    const o = m.get(sym);
    if (!o) m.set(sym, { px, best: vol, vol });
    else { o.vol += vol; if (vol > o.best) { o.best = vol; o.px = px; } }
  }
  const out: Row[] = [];
  for (const [sym, o] of m) if (o.vol > 0) out.push([sym, o.px, Math.round(o.vol)]);
  return out;
}

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

// Live Coin Watch list (about 1,500 coins in 15 pages). Fetched here so Postgres does not hold 15 web calls open.
async function runLcw(): Promise<unknown> {
  try {
    const { data: key } = await sb.rpc("feed_lcw_key");
    if (!key) throw new Error("no key");
    const n = (v: unknown) => { const t = Number(v); return v != null && v !== "" && isFinite(t) ? t : null; };
    const pages = await Promise.all(Array.from({ length: 15 }, (_, s) =>
      fetch("https://api.livecoinwatch.com/coins/list", {
        method: "POST",
        headers: { "x-api-key": String(key), "content-type": "application/json" },
        body: JSON.stringify({ currency: "USD", sort: "rank", order: "ascending", offset: s * 100, limit: 100, meta: false }),
        signal: AbortSignal.timeout(25000),
      }).then((r) => (r.ok ? r.json() : [])).catch(() => [])));
    const rows: unknown[][] = [];
    pages.forEach((arr, s) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((x: Record<string, unknown>, o: number) => {
        const d = n((x.delta as Record<string, unknown> | undefined)?.day);
        rows.push([String(x.code || "").toUpperCase(), n(x.rate), n(x.volume), n(x.cap), d != null && d > 0 ? (d - 1) * 100 : null, s * 100 + o + 1]);
      });
    });
    const { data } = await sb.rpc("feed_lcw_apply", { p: { ok: true, rows } });
    return { ex: "lcw", sent: rows.length, ...(data as object) };
  } catch (e) {
    const err = String((e as Error)?.message || e).slice(0, 100);
    await sb.rpc("feed_lcw_apply", { p: { ok: false, err } });
    return { ex: "lcw", err };
  }
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  const body = await req.json().catch(() => ({}));
  const { data: fxd } = await sb.rpc("feed_fx");
  const F: FX = (fxd as FX) || {};
  // Diagnostics: {"probe":"hashkey"} shows what an exchange really sends back to the cloud.
  if (body && typeof body.probe === "string" && SRC[body.probe]) {
    const src = SRC[body.probe];
    try {
      if (src.load) { const rows = await src.load(F); return Response.json({ probe: body.probe, rows: rows.length, sample: rows.slice(0, 3) }); }
      const u = src.url!; const r = await fetch(typeof u === "function" ? u() : u, { headers: { "User-Agent": "Mozilla/5.0 PriceCheckNG", Accept: "application/json" } });
      const text = await r.text(); let n = -1;
      try { n = src.parse!(JSON.parse(text), F).length; } catch (_) { /* not json */ }
      return Response.json({ probe: body.probe, status: r.status, bytes: text.length, parsed_rows: n, head: text.slice(0, 300) });
    } catch (e) { return Response.json({ probe: body.probe, error: String((e as Error)?.message || e) }); }
  }
  const { data: due } = await sb.rpc("feed_due", { n: 14 });
  const list = ((due || []) as { exchange: string }[]).map((d) => d.exchange).filter((e) => SRC[e]);
  const ran = await Promise.all(list.map(async (ex) => {
    try {
      const src = SRC[ex];
      let rows: Row[];
      if (src.load) rows = finish(await src.load(F));
      else { const j = await getJson(typeof src.url === "function" ? src.url() : src.url!, 25000); rows = finish(src.parse!(j, F)); }
      const { data, error } = await sb.rpc("feed_apply", { p: { ex, ok: true, rows } });
      if (error) throw new Error(error.message);
      return { ex, sent: rows.length, ...(data as object) };
    } catch (e) {
      const err = String((e as Error)?.message || e).slice(0, 100);
      await sb.rpc("feed_apply", { p: { ex, ok: false, err } });
      return { ex, err };
    }
  }));
  if (((due || []) as { exchange: string }[]).some((d) => d.exchange === "lcw")) ran.push(await runLcw() as never);
  await sb.rpc("feed_rollup_test");
  return new Response(JSON.stringify({ ran }), { headers: { "Content-Type": "application/json" } });
});

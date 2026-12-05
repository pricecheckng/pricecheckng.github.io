// PCN history archive: copies the daily history rows from Supabase to Turso (the long-term store).
// Runs once a day. The Turso token lives only in the secrets TURSO_URL / TURSO_WRITE_TOKEN.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TURSO = (Deno.env.get("TURSO_URL") || "").replace(/^libsql:\/\//, "https://");
const TOKEN = Deno.env.get("TURSO_WRITE_TOKEN") || "";

type Arg = { type: "text" | "float" | "integer" | "null"; value?: string | number };
const arg = (v: unknown): Arg => v === null || v === undefined || v === "" ? { type: "null" }
  : typeof v === "number" ? (Number.isInteger(v) ? { type: "integer", value: String(v) } : { type: "float", value: v })
  : isNaN(Number(v)) || /[^0-9.eE+-]/.test(String(v)) ? { type: "text", value: String(v) } : { type: "float", value: Number(v) };

async function pipeline(stmts: { sql: string; args?: Arg[] }[]): Promise<void> {
  const body = { requests: [...stmts.map((s) => ({ type: "execute", stmt: { sql: s.sql, args: s.args || [] } })), { type: "close" }] };
  const r = await fetch(TURSO + "/v2/pipeline", { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("turso http " + r.status + " " + JSON.stringify(j).slice(0, 200));
  for (const x of j.results || []) if (x.type === "error") throw new Error("turso: " + JSON.stringify(x.error).slice(0, 200));
}

const SCHEMA = [
  "create table if not exists coins_daily (coin_id text not null, day text not null, price_usd real, price_ngn real, market_cap_usd real, volume_24h_usd real, rank integer, primary key (coin_id, day)) without rowid",
  "create table if not exists fx_daily (currency text not null, day text not null, per_usd real, primary key (currency, day)) without rowid",
  "create table if not exists points_4h (coin_id text not null, ts integer not null, price real, primary key (coin_id, ts)) without rowid",
  "create table if not exists funding_daily (day text primary key, avg real, btc real, eth real) without rowid",
  "create table if not exists chain_daily (day text not null, chain text not null, tvl real, v7 real, primary key (day, chain)) without rowid",
  "create table if not exists mentions_daily (day text not null, coin text not null, n integer, primary key (day, coin)) without rowid",
  "create table if not exists oi_daily (day text primary key, perp real, fut real) without rowid",
  "create table if not exists alt_daily (day text primary key, idx integer) without rowid",
  "create table if not exists treasury_daily (day text not null, asset text not null, total real, companies integer, top_hold real, value_usd real, primary key (day, asset)) without rowid",
  "create table if not exists p2p_daily (currency text not null, source text not null, side text not null, day text not null, typical real, samples integer, primary key (currency, source, side, day)) without rowid",
];

async function load(table: string, sql: string, rows: unknown[][]): Promise<number> {
  let n = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const part = rows.slice(i, i + 200);
    await pipeline(part.map((r) => ({ sql, args: r.map(arg) })));
    n += part.length;
  }
  return n;
}

// chart points of tokenized assets (no exchange has their history): many rows per statement keeps the copy quick
async function loadPoints(rows: unknown[][]): Promise<number> {
  const PER = 300, STMTS = 8;
  let n = 0;
  for (let i = 0; i < rows.length; i += PER * STMTS) {
    const stmts: { sql: string; args: Arg[] }[] = [];
    for (let j = i; j < Math.min(rows.length, i + PER * STMTS); j += PER) {
      const part = rows.slice(j, j + PER);
      stmts.push({ sql: "insert or replace into points_4h (coin_id, ts, price) values " + part.map(() => "(?,?,?)").join(","), args: part.flatMap((r) => [arg(r[0]), { type: "integer", value: String(r[1]) } as Arg, arg(r[2])]) });
    }
    await pipeline(stmts);
    n += Math.min(rows.length - i, PER * STMTS);
  }
  return n;
}

// Market data kept by the second project (funding rates, chain ranking): its public read functions are used, so no extra secret is needed.
const P2 = "https://inufnxvilubbsrcusakt.supabase.co/rest/v1/rpc/", P2KEY = "sb_publishable_SALMPOgCqaPZ4MxzUjt8vg_9yknVQFY";
async function p2(fn: string): Promise<any> {
  const r = await fetch(P2 + fn, { method: "POST", headers: { apikey: P2KEY, Authorization: "Bearer " + P2KEY, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(fn + " http " + r.status);
  return await r.json();
}
async function archiveMarket(): Promise<{ funding: number; chains: number; mentions: number; oi: number; alt: number; treasury: number }> {
  let fd = 0, cd = 0, md = 0, od = 0, ad = 0, td = 0;
  const f = await p2("funding_get");
  const days = new Map<string, number[][]>();
  for (const h of (f?.hist || []) as number[][]) { const d = new Date(h[0] * 1000).toISOString().slice(0, 10); (days.get(d) || days.set(d, []).get(d)!).push(h); }
  const frows: unknown[][] = [];
  for (const [d, hs] of days) { const m = (i: number) => hs.reduce((a, x) => a + Number(x[i]), 0) / hs.length; frows.push([d, m(1), m(2), m(3)]); }
  if (frows.length) fd = await load("funding_daily", "insert or replace into funding_daily (day, avg, btc, eth) values (?,?,?,?)", frows);
  const c = await p2("chain_rank_get");
  const rows = (c?.rows || []) as { n: string; tvl: number; v7: number | null }[];
  if (rows.length >= 30) {
    const day = new Date().toISOString().slice(0, 10);
    const top = rows.slice().sort((a, b) => b.tvl - a.tvl).slice(0, 30).map((r) => [day, r.n, r.tvl, r.v7]);
    top.push([day, "_total", rows.reduce((a, r) => a + Number(r.tvl || 0), 0), rows.reduce((a, r) => a + Number(r.v7 || 0), 0)]);
    cd = await load("chain_daily", "insert or replace into chain_daily (day, chain, tvl, v7) values (?,?,?,?)", top);
  }
  // altcoin season index + open interest (project 2), news mentions (this project)
  const day = new Date().toISOString().slice(0, 10);
  const x = await p2("extras_get");
  const ah = (x?.alt_hist || []) as [string, number][];
  if (ah.length) ad = await load("alt_daily", "insert or replace into alt_daily (day, idx) values (?,?)", ah.map((r) => [r[0], r[1]]));
  if (x?.oi && Number(x.oi.perp) > 0) od = await load("oi_daily", "insert or replace into oi_daily (day, perp, fut) values (?,?,?)", [[day, Number(x.oi.perp), Number(x.oi.fut || 0)]]);
  const { data: nm } = await sb.rpc("news_mentions_get");
  const nr = ((nm as any)?.rows || []) as { s: string; d1: number }[];
  if (nr.length >= 5) {
    const m = nr.slice().sort((a, b) => b.d1 - a.d1).slice(0, 20).map((r) => [day, String(r.s).toUpperCase(), r.d1]);
    m.push([day, "_total", nr.reduce((a, r) => a + Number(r.d1 || 0), 0)]);
    md = await load("mentions_daily", "insert or replace into mentions_daily (day, coin, n) values (?,?,?)", m);
  }
  // public company treasuries (CoinGecko): total held, number of companies, largest holder
  try {
    const trows: unknown[][] = [];
    for (const [asset, id] of [["btc", "bitcoin"], ["bnb", "binancecoin"]]) {
      const r = await fetch("https://api.coingecko.com/api/v3/companies/public_treasury/" + id, { signal: AbortSignal.timeout(15000) });
      if (!r.ok) continue;
      const d = await r.json();
      const cs = ((d?.companies || []) as { total_holdings: number }[]).filter((c) => Number(c.total_holdings) > 0);
      if (!cs.length) continue;
      trows.push([day, asset, cs.reduce((a, c) => a + Number(c.total_holdings), 0), cs.length, Math.max(...cs.map((c) => Number(c.total_holdings))), Number(d.total_value_usd || 0)]);
    }
    if (trows.length) td = await load("treasury_daily", "insert or replace into treasury_daily (day, asset, total, companies, top_hold, value_usd) values (?,?,?,?,?,?)", trows);
  } catch (_e) { /* CoinGecko is optional; the other history is still saved */ }
  return { funding: fd, chains: cd, mentions: md, oi: od, alt: ad, treasury: td };
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  if (!TURSO || !TOKEN) return Response.json({ ok: false, err: "TURSO_URL / TURSO_WRITE_TOKEN secrets are missing" }, { status: 500 });
  try {
    const body = await req.json().catch(() => ({}));
    const days = Number.isInteger(body?.days) ? body.days : 3;   // last 3 days each run; the first run sends days=100000 for everything
    await pipeline(SCHEMA.map((sql) => ({ sql })));
    const { data, error } = await sb.rpc("history_export", { p_days: days });
    if (error) return Response.json({ ok: false, err: error.message }, { status: 500 });
    const d = data as { coins: unknown[][]; fx: unknown[][]; p2p: unknown[][] };
    const c = await load("coins_daily", "insert or replace into coins_daily (coin_id, day, price_usd, price_ngn, market_cap_usd, volume_24h_usd, rank) values (?,?,?,?,?,?,?)", d.coins || []);
    const f = await load("fx_daily", "insert or replace into fx_daily (currency, day, per_usd) values (?,?,?)", d.fx || []);
    const p = await load("p2p_daily", "insert or replace into p2p_daily (currency, source, side, day, typical, samples) values (?,?,?,?,?,?)", d.p2p || []);
    const { data: pts, error: e3 } = await sb.rpc("history_points_export", { p_days: days });
    if (e3) return Response.json({ ok: false, err: e3.message }, { status: 500 });
    const prow = (pts || []) as unknown[][];
    const t = await loadPoints(prow);
    if (prow.length) await sb.rpc("history_points_done", { p_through: new Date(Math.max(...prow.map((r) => Number(r[1]))) * 1000).toISOString() });
    let market: unknown = null;
    try { market = await archiveMarket(); } catch (e) { market = { err: String(e).slice(0, 160) }; }
    // keep a rolling 2 years in Turso too (oldest days go first, one day at a time)
    await pipeline([
      { sql: "delete from coins_daily where day < date('now','-2 years')" },
      { sql: "delete from fx_daily where day < date('now','-2 years')" },
      { sql: "delete from p2p_daily where day < date('now','-2 years')" },
      { sql: "delete from funding_daily where day < date('now','-2 years')" },
      { sql: "delete from chain_daily where day < date('now','-2 years')" },
      { sql: "delete from mentions_daily where day < date('now','-2 years')" },
      { sql: "delete from oi_daily where day < date('now','-2 years')" },
      { sql: "delete from treasury_daily where day < date('now','-2 years')" },
      { sql: "delete from alt_daily where day < date('now','-2 years')" },
      { sql: "delete from points_4h where ts < cast(strftime('%s','now','-2 years') as integer)" },
    ]);
    return Response.json({ ok: true, days, coins: c, fx: f, p2p: p, points: t, market, retention: "2 years" });
  } catch (e) {
    return Response.json({ ok: false, err: String(e).slice(0, 300) }, { status: 500 });
  }
});

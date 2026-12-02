// PCN DEX prices: asks DexScreener OUTSIDE the database and saves the answers with one RPC.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => { const n = Number(v); return isFinite(n) ? n : null; };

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
  const { data: list, error } = await sb.rpc("feed_dex_list");
  if (error) return Response.json({ ok: false, err: error.message }, { status: 500 });
  const jobs: { chain: string; batch: string[] }[] = [];
  for (const r of (list || []) as { chain: string; addrs: string[] }[]) {
    for (let i = 0; i < r.addrs.length; i += 30) jobs.push({ chain: r.chain, batch: r.addrs.slice(i, i + 30) });
  }
  const rows: unknown[][] = []; let calls = 0, failed = 0, next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const j = jobs[next++];
      try {
        const res = await getJson(`https://api.dexscreener.com/tokens/v1/${j.chain}/${j.batch.join(",")}`);
        calls++;
        for (const x of Array.isArray(res) ? res : []) {
          const a = x?.baseToken?.address; const price = num(x?.priceUsd);
          if (!a || !price || price <= 0) continue;
          rows.push([j.chain, /^0x/i.test(a) ? String(a).toLowerCase() : String(a), price, num(x?.liquidity?.usd) ?? 0, num(x?.volume?.h24) ?? 0, num(x?.priceChange?.h24)]);
        }
      } catch (_) { failed++; }
      await sleep(250);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (!rows.length) return Response.json({ ok: false, err: "no dexscreener data", calls, failed }, { status: 502 });
  const { data, error: e2 } = await sb.rpc("feed_dex_apply", { p: rows });
  if (e2) return Response.json({ ok: false, err: e2.message }, { status: 500 });
  return Response.json({ ok: true, jobs: jobs.length, calls, failed, rows: rows.length, result: data });
});

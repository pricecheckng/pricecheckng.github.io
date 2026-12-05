// PCN weekly backup: copies the user tables from Supabase into Turso (private, never readable from the browser).
// Replaces the old GitHub backup repo. Secrets used: SUPABASE_SERVICE_ROLE_KEY, TURSO_URL, TURSO_WRITE_TOKEN (all already set).
// Keeps the last 4 weekly copies. Called by pg_cron through private.call_backup().
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const TURSO = (Deno.env.get("TURSO_URL") || "").replace(/^libsql:\/\//, "https://");
const TOKEN = Deno.env.get("TURSO_WRITE_TOKEN") || "";
const TABLES = ["admins", "contest_picks", "notification_prefs", "percent_alerts", "plus_payments", "portfolio_alerts", "portfolio_holdings", "price_alerts", "push_subscriptions", "referral_codes", "referrals", "telegram_links", "token_alerts", "user_flags", "user_plans", "watchlist"];
const KEEP = 4;

type Arg = { type: "text" | "integer" | "null"; value?: string };
const txt = (v: string): Arg => ({ type: "text", value: v });
const int = (v: number): Arg => ({ type: "integer", value: String(v) });

async function pipeline(stmts: { sql: string; args?: Arg[] }[]): Promise<void> {
  const body = { requests: [...stmts.map((s) => ({ type: "execute", stmt: { sql: s.sql, args: s.args || [] } })), { type: "close" }] };
  const r = await fetch(TURSO + "/v2/pipeline", { method: "POST", headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("turso http " + r.status);
  for (const x of j.results || []) if (x.type === "error") throw new Error("turso: " + JSON.stringify(x.error).slice(0, 160));
}

async function readAll(table: string): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select("*").range(from, from + 999);
    if (error) throw new Error(table + ": " + error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
async function readUsers(): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let page = 1; page < 200; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("auth_users: " + error.message);
    for (const u of data.users) out.push({ id: u.id, email: u.email, created_at: u.created_at, email_confirmed_at: u.email_confirmed_at, last_sign_in_at: u.last_sign_in_at, provider: u.app_metadata?.provider });
    if (data.users.length < 1000) break;
  }
  return out;
}

async function store(snap: string, tbl: string, rows: Record<string, unknown>[]): Promise<void> {
  for (let i = 0; i < rows.length; i += 400) {
    const stmts: { sql: string; args: Arg[] }[] = [];
    for (let j = i; j < Math.min(rows.length, i + 400); j += 50) {
      const part = rows.slice(j, j + 50);
      stmts.push({ sql: "insert or replace into backup_rows (snap, tbl, n, data) values " + part.map(() => "(?,?,?,?)").join(","), args: part.flatMap((r, k) => [txt(snap), txt(tbl), int(j + k), txt(JSON.stringify(r))]) });
    }
    await pipeline(stmts);
  }
  await pipeline([{ sql: "insert or replace into backup_meta (snap, tbl, rows, at) values (?,?,?,?)", args: [txt(snap), txt(tbl), int(rows.length), txt(new Date().toISOString())] }]);
}

Deno.serve(async (req) => {
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", { p: secret });
  if (ok !== true) return new Response("not allowed", { status: 401 });
  if (!TURSO || !TOKEN) return Response.json({ ok: false, err: "TURSO secrets are missing" }, { status: 500 });
  try {
    const snap = new Date().toISOString().slice(0, 10);   // one copy per day; running twice a day just replaces it
    await pipeline([
      { sql: "create table if not exists backup_rows (snap text not null, tbl text not null, n integer not null, data text not null, primary key (snap, tbl, n)) without rowid" },
      { sql: "create table if not exists backup_meta (snap text not null, tbl text not null, rows integer, at text, primary key (snap, tbl)) without rowid" },
      { sql: "delete from backup_rows where snap = ?", args: [txt(snap)] },
      { sql: "delete from backup_meta where snap = ?", args: [txt(snap)] },
    ]);
    const res: Record<string, number | string> = {};
    for (const t of [...TABLES, "auth_users"]) {
      try { const rows = t === "auth_users" ? await readUsers() : await readAll(t); await store(snap, t, rows); res[t] = rows.length; }
      catch (e) { res[t] = "ERROR " + String(e).slice(0, 100); }
    }
    await pipeline([
      { sql: "delete from backup_rows where snap not in (select snap from (select distinct snap from backup_meta order by snap desc limit " + KEEP + "))" },
      { sql: "delete from backup_meta where snap not in (select snap from (select distinct snap from backup_meta order by snap desc limit " + KEEP + "))" },
    ]);
    const bad = Object.values(res).filter((v) => typeof v === "string").length;
    return Response.json({ ok: bad === 0, backup_snap: snap, tables: res, kept: KEEP });
  } catch (e) {
    return Response.json({ ok: false, err: String(e).slice(0, 300) }, { status: 500 });
  }
});

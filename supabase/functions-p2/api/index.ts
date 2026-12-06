// Edge Function "api" for the pricecheck-api project (hardened 2026-12-05).
// "Verify JWT" must stay OFF: callers use their own PriceCheck API key.
// Cheap checks run BEFORE the database is touched, so floods of junk requests cost almost nothing:
//   1. unknown endpoints and over-long query strings are refused,
//   2. keys that do not have the real shape (pcn_live_ + 40 hex characters) are refused,
//   3. keys the database already said are invalid are remembered for 5 minutes,
//   4. a visitor who sends many invalid requests in a minute is blocked for the rest of that minute.
// The memory is per running instance, so this is best effort protection on top of the per-key limits kept in the database.
// Rollback: the previous version is in git history (supabase/functions-p2/api/index.ts before this commit).
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-api-key, authorization, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

const ENDPOINTS = new Set(["prices", "coin", "fx", "market", "usage"]);
const KEY_RE = /^pcn_live_[0-9a-f]{40}$/;
const BAD_TTL = 5 * 60 * 1000, MAX_BAD = 5000;
const MISS_LIMIT = 30;            // invalid requests per visitor per minute
const badKeys = new Map<string, number>();
const misses = new Map<string, { t: number; n: number }>();

function send(status: number, body: unknown, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });
}

function visitor(req: Request): string {
  return (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "x").split(",")[0].trim();
}
function blocked(ip: string, now: number): boolean {
  const m = misses.get(ip);
  return !!m && now - m.t < 60000 && m.n >= MISS_LIMIT;
}
function miss(ip: string, now: number) {
  const m = misses.get(ip);
  if (m && now - m.t < 60000) m.n++; else misses.set(ip, { t: now, n: 1 });
  if (misses.size > 5000) for (const [k, v] of misses) if (now - v.t > 60000) misses.delete(k);
}

// Only requests that came through our Cloudflare Worker (api.pricecheckng.com.ng) carry this secret header.
// The code stores only its SHA-256 fingerprint, so the secret itself is not in the repo.
const EDGE_HASH = "7016566dc558379ebf143e51cc3d7404c776284c791425b61447b0e9bd3e0857";
async function fromEdge(req: Request): Promise<boolean> {
  const v = req.headers.get("x-pcn-edge");
  if (!v || v.length > 100) return false;
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(v)));
  return Array.from(d).map((b) => b.toString(16).padStart(2, "0")).join("") === EDGE_HASH;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "GET") return send(405, { error: "method_not_allowed" });
  if (!(await fromEdge(req))) return send(403, { error: "use_api_host", hint: "Call https://api.pricecheckng.com.ng instead." });

  const now = Date.now(), ip = visitor(req);
  if (blocked(ip, now)) return send(429, { error: "too_many_invalid_requests", hint: "Wait a minute and check your key." }, { "Retry-After": "60" });

  const url = new URL(req.url);
  if (url.search.length > 600) return send(400, { error: "query_too_long" });
  const parts = url.pathname.split("/").filter(Boolean);
  const i = parts.indexOf("api");
  const rest = i >= 0 ? parts.slice(i + 1) : parts;
  const endpoint = rest[0] || "";
  if (endpoint && !ENDPOINTS.has(endpoint)) { miss(ip, now); return send(404, { error: "unknown_endpoint" }); }

  const args: Record<string, string> = {};
  url.searchParams.forEach((v, k) => { args[k] = v; });
  if (endpoint === "coin" && rest[1]) { try { args.id = decodeURIComponent(rest[1]).slice(0, 80); } catch (_e) { return send(400, { error: "bad_coin_id" }); } }

  let key = req.headers.get("x-api-key") || "";
  if (!key) {
    const a = req.headers.get("authorization") || "";
    if (a.toLowerCase().startsWith("bearer pcn_")) key = a.slice(7).trim();
  }
  if (!key) return send(401, { error: "missing_api_key", hint: "Send your key in the x-api-key header." });
  if (!KEY_RE.test(key)) { miss(ip, now); return send(401, { error: "invalid_api_key" }); }
  const until = badKeys.get(key);
  if (until && until > now) { miss(ip, now); return send(401, { error: "invalid_api_key" }); }

  if (!endpoint) {
    return send(200, {
      name: "PriceCheck NG API",
      endpoints: ["/prices?symbols=btc,eth&currency=ngn&limit=50", "/coin/bitcoin?currency=ngn", "/fx", "/market"],
    });
  }

  try {
    const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/api_handle`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!}`,
      },
      body: JSON.stringify({ p_key: key, p_endpoint: endpoint, p_args: args }),
    });
    if (!r.ok) return send(502, { error: "upstream_error" });
    const out = await r.json();
    if (out.status === 401) {
      miss(ip, now);
      if (badKeys.size >= MAX_BAD) badKeys.clear();
      badKeys.set(key, now + BAD_TTL);
    }
    return send(out.status || 500, out.body || { error: "empty" });
  } catch (_e) {
    return send(502, { error: "upstream_error" });
  }
});

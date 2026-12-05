// Edge Function "api" for the pricecheck-api project.
// Turn OFF "Verify JWT" for this function: callers use their own PriceCheck API key.
const CORS = {
  "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "x-api-key, authorization, content-type",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      };

      function send(status: number, body: unknown) {
        return new Response(JSON.stringify(body), {
            status,
                headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
                  });
                  }

                  Deno.serve(async (req) => {
                    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
                      if (req.method !== "GET") return send(405, { error: "method_not_allowed" });

                        const url = new URL(req.url);
                          const parts = url.pathname.split("/").filter(Boolean);
                            const i = parts.indexOf("api");
                              const rest = i >= 0 ? parts.slice(i + 1) : parts;
                                const endpoint = rest[0] || "";
                                  const args: Record<string, string> = {};
                                    url.searchParams.forEach((v, k) => { args[k] = v; });
                                      if (endpoint === "coin" && rest[1]) args.id = decodeURIComponent(rest[1]);

                                        let key = req.headers.get("x-api-key") || "";
                                          if (!key) {
                                              const a = req.headers.get("authorization") || "";
                                                  if (a.toLowerCase().startsWith("bearer pcn_")) key = a.slice(7).trim();
                                                    }
                                                      if (!key) return send(401, { error: "missing_api_key", hint: "Send your key in the x-api-key header." });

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
                                                                                                                                                    return send(out.status || 500, out.body || { error: "empty" });
                                                                                                                                                      } catch (_e) {
                                                                                                                                                          return send(502, { error: "upstream_error" });
                                                                                                                                                            }
                                                                                                                                                            });
                                                                                                                                                            
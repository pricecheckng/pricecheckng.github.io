import { createClient } from "npm:@supabase/supabase-js@2";
const RUN_MS = 55000, TICK_MS = 2000, REFRESH_MS = 30000;   // was 6000: the alert list is asked for 5x less often
const num = (v)=>v === null || v === undefined || v === "" ? NaN : Number(v);
const chunk = (l, n)=>{
  const o = [];
  for(let i = 0; i < l.length; i += n)o.push(l.slice(i, i + n));
  return o;
};
const EXS = {
  binance: {
    url: "wss://stream.binance.com:443/stream",
    sub: (l)=>[
        {
          method: "SUBSCRIBE",
          params: l.map((s)=>s.toLowerCase() + "usdt@miniTicker"),
          id: 1
        }
      ],
    parse: (m)=>m && m.data && m.data.s && m.data.c ? [
        String(m.data.s).replace(/USDT$/, ""),
        num(m.data.c)
      ] : null
  },
  bybit: {
    url: "wss://stream.bybit.com/v5/public/spot",
    sub: (l)=>chunk(l, 10).map((g)=>({
          op: "subscribe",
          args: g.map((s)=>"tickers." + s + "USDT")
        })),
    parse: (m)=>m && m.data && m.data.symbol && m.data.lastPrice ? [
        String(m.data.symbol).replace(/USDT$/, ""),
        num(m.data.lastPrice)
      ] : null,
    ping: ()=>JSON.stringify({
        op: "ping"
      })
  },
  okx: {
    url: "wss://ws.okx.com:8443/ws/v5/public",
    sub: (l)=>[
        {
          op: "subscribe",
          args: l.map((s)=>({
              channel: "tickers",
              instId: s + "-USDT"
            }))
        }
      ],
    parse: (m)=>{
      const d = m && Array.isArray(m.data) && m.data[0];
      return d && d.instId && d.last ? [
        String(d.instId).replace(/-USDT$/, ""),
        num(d.last)
      ] : null;
    },
    ping: ()=>"ping"
  },
  coinbase: {
    url: "wss://ws-feed.exchange.coinbase.com",
    sub: (l)=>[
        {
          type: "subscribe",
          product_ids: l.map((s)=>s + "-USD"),
          channels: [
            "ticker"
          ]
        }
      ],
    parse: (m)=>m && m.type === "ticker" && m.price && m.product_id ? [
        String(m.product_id).replace(/-USD$/, ""),
        num(m.price)
      ] : null
  },
  kraken: {
    url: "wss://ws.kraken.com/v2",
    sub: (l)=>[
        {
          method: "subscribe",
          params: {
            channel: "ticker",
            symbol: l.map((s)=>s + "/USD")
          }
        }
      ],
    parse: (m)=>{
      const d = m && m.channel === "ticker" && Array.isArray(m.data) && m.data[0];
      return d && d.symbol && d.last ? [
        String(d.symbol).replace(/\/USD$/, ""),
        num(d.last)
      ] : null;
    }
  },
  gate: {
    url: "wss://api.gateio.ws/ws/v4/",
    sub: (l)=>[
        {
          time: Math.floor(Date.now() / 1000),
          channel: "spot.tickers",
          event: "subscribe",
          payload: l.map((s)=>s + "_USDT")
        }
      ],
    parse: (m)=>{
      const r = m && m.channel === "spot.tickers" && m.event === "update" && m.result;
      return r && r.currency_pair && r.last ? [
        String(r.currency_pair).replace(/_USDT$/, ""),
        num(r.last)
      ] : null;
    },
    ping: ()=>JSON.stringify({
        time: Math.floor(Date.now() / 1000),
        channel: "spot.ping"
      })
  },
  bitget: {
    url: "wss://ws.bitget.com/v2/ws/public",
    sub: (l)=>chunk(l, 20).map((g)=>({
          op: "subscribe",
          args: g.map((s)=>({
              instType: "SPOT",
              channel: "ticker",
              instId: s + "USDT"
            }))
        })),
    parse: (m)=>{
      const d = m && Array.isArray(m.data) && m.data[0];
      return d && d.instId && d.lastPr ? [
        String(d.instId).replace(/USDT$/, ""),
        num(d.lastPr)
      ] : null;
    },
    ping: ()=>"ping"
  },
  lbank: {
    url: "wss://api.lbank.info/ws/V2/",
    sub: (l)=>l.map((s)=>({
          action: "subscribe",
          subscribe: "tick",
          pair: s.toLowerCase() + "_usdt"
        })),
    parse: (m)=>{
      const t = m && m.type === "tick" && m.tick;
      return t && m.pair && t.latest ? [
        String(m.pair).replace(/_usdt$/i, "").toUpperCase(),
        num(t.latest)
      ] : null;
    }
  },
  xt: {
    url: "wss://stream.xt.com/public",
    sub: (l)=>[
        {
          method: "subscribe",
          params: l.map((s)=>"ticker@" + s.toLowerCase() + "_usdt"),
          id: "pcn"
        }
      ],
    parse: (m)=>{
      const d = m && m.topic === "ticker" && m.data;
      return d && d.s && d.c ? [
        String(d.s).replace(/_usdt$/i, "").toUpperCase(),
        num(d.c)
      ] : null;
    },
    ping: ()=>"ping"
  },
  poloniex: {
    url: "wss://ws.poloniex.com/ws/public",
    sub: (l)=>chunk(l, 40).map((g)=>({
          event: "subscribe",
          channel: [
            "ticker"
          ],
          symbols: g.map((s)=>s + "_USDT")
        })),
    parse: (m)=>{
      if (!(m && m.channel === "ticker" && Array.isArray(m.data))) return null;
      const out = [];
      for (const d of m.data){
        const px = num(d && (d.close !== undefined ? d.close : d.price));
        if (d && d.symbol && px > 0) out.push([
          String(d.symbol).replace(/_USDT$/i, "").toUpperCase(),
          px
        ]);
      }
      return out.length ? out : null;
    },
    ping: ()=>JSON.stringify({
        event: "ping"
      })
  }
};
async function run(sb) {
  const { data: targets, error } = await sb.rpc("fast_alert_targets");
  if (error) return {
    error: error.message
  };
  const end = Date.now() + RUN_MS;
  const latest = new Map(), applied = new Map();
  const stats = {
    targets: (targets || []).length,
    ticks: 0,
    applies: 0,
    fired: 0,
    errors: 0
  };
  const byEx = new Map();
  const add = (list)=>{
    const fresh = new Map();
    for (const t of list){
      if (!EXS[t.ex]) continue;
      if (!byEx.has(t.ex)) byEx.set(t.ex, new Map());
      const m = byEx.get(t.ex), s = String(t.symbol).toUpperCase();
      if (!m.has(s)) m.set(s, []);
      if (!m.get(s).includes(t.coin_id)) {
        m.get(s).push(t.coin_id);
        if (!fresh.has(t.ex)) fresh.set(t.ex, []);
        fresh.get(t.ex).push(s);
      }
    }
    return fresh;
  };
  add(targets || []);
  const sockets = [], live = {}, tries = {};
  function connect(ex) {
    if (Date.now() > end - 3000) return;
    tries[ex] = (tries[ex] || 0) + 1;
    if (tries[ex] > 6) return;
    const spec = EXS[ex], syms = byEx.get(ex);
    let ws;
    try {
      ws = new WebSocket(spec.url);
    } catch (_) {
      stats.errors++;
      return;
    }
    sockets.push(ws);
    live[ex] = ws;
    let pingT = null;
    ws.onopen = ()=>{
      for (const msg of spec.sub([
        ...syms.keys()
      ]))ws.send(JSON.stringify(msg));
      if (spec.ping) pingT = setInterval(()=>{
        try {
          ws.send(spec.ping());
        } catch (_) {}
      }, 20000);
    };
    ws.onmessage = (e)=>{
      let m;
      try {
        m = JSON.parse(typeof e.data === "string" ? e.data : "");
      } catch (_) {
        return;
      }
      if (m && m.action === "ping" && m.ping) {
        try {
          ws.send(JSON.stringify({
            action: "pong",
            pong: m.ping
          }));
        } catch (_) {}
        return;
      }
      const r = spec.parse(m);
      if (!r) return;
      for (const x of Array.isArray(r[0]) ? r : [
        r
      ]){
        if (!(x[1] > 0)) continue;
        const ids = syms.get(x[0]);
        if (!ids) continue;
        stats.ticks++;
        for (const id of ids)latest.set(id, x[1]);
      }
    };
    ws.onclose = ()=>{
      clearInterval(pingT);
      if (Date.now() < end - 4000) setTimeout(()=>connect(ex), 1500 * tries[ex]);
    };
    ws.onerror = ()=>{
      try {
        ws.close();
      } catch (_) {}
    };
  }
  for (const ex of byEx.keys())connect(ex);
  let lastRefresh = Date.now();
  async function refresh() {
    const { data: t2 } = await sb.rpc("fast_alert_targets");
    if (!t2) return;
    const fresh = add(t2);
    for (const [ex, list] of fresh){
      const ws = live[ex];
      if (!ws) {
        connect(ex);
        continue;
      }
      if (ws.readyState === 1) for (const msg of EXS[ex].sub(list)){
        try {
          ws.send(JSON.stringify(msg));
        } catch (_) {}
      }
    }
  }
  while(Date.now() < end){
    await new Promise((r)=>setTimeout(r, TICK_MS));
    if (Date.now() - lastRefresh >= REFRESH_MS) {
      lastRefresh = Date.now();
      try {
        await refresh();
      } catch (_) {}
    }
    const payload = {};
    for (const [id, p] of latest)if (applied.get(id) !== p) payload[id] = p;
    if (!Object.keys(payload).length) continue;
    const { data, error: e2 } = await sb.rpc("fast_alert_apply", {
      p: payload
    });
    if (e2) {
      stats.errors++;
      continue;
    }
    for (const id of Object.keys(payload))applied.set(id, payload[id]);
    stats.applies++;
    stats.fired += Number(data && data.fired) || 0;
  }
  for (const ws of sockets){
    try {
      ws.onclose = null;
      ws.close();
    } catch (_) {}
  }
  return stats;
}
const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: {
    persistSession: false
  }
});
Deno.serve(async (req)=>{
  const secret = req.headers.get("x-cron-secret") || "";
  const { data: ok } = await sb.rpc("fast_alert_auth", {
    p: secret
  });
  if (ok !== true) return new Response("not allowed", {
    status: 401
  });
  const out = await run(sb);
  return new Response(JSON.stringify(out), {
    headers: {
      "content-type": "application/json"
    }
  });
});

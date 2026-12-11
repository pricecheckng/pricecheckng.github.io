import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_KEY, TURNSTILE_SITE_KEY } from "./config.js";

const $ = (s, r = document) => r.querySelector(s);
const view = $("#view");
const authErr = new URLSearchParams((location.hash || "").slice(1) + "&" + (location.search || "").slice(1)).get("error_description") || "";
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

if (!SUPABASE_KEY || SUPABASE_KEY.startsWith("PASTE_")) {
  view.innerHTML = `<div class="empty"><b>Setup needed</b>Open config.js and paste your Supabase publishable key.</div>`;
  throw new Error("Missing Supabase publishable key in config.js");
}

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const PAGE = 100;
const COLS_BASE = "id,symbol,name,image_url,market_cap_rank,price_usd,price_ngn,market_cap_usd,volume_24h_usd,change_24h_pct,tier,last_updated,kind";
// Big screens (laptop/desktop) get the wide table with 1h, 7d, supply and a small chart
const DESK = typeof matchMedia === "function" && matchMedia("(min-width:960px)").matches;
const COLS = COLS_BASE + (DESK ? ",sparkline,circulating_supply,change_1h_pct,change_7d_pct" : "");

/* ---------- currencies (USD is always shown on top; one more is chosen) ---------- */
const CURRENCIES = {
  USD: { flag: "🇺🇸", sym: "$", name: "United States dollar" },
  NGN: { flag: "🇳🇬", sym: "₦", name: "Nigerian naira" },
  GBP: { flag: "🇬🇧", sym: "£", name: "British pound" },
  EUR: { flag: "🇪🇺", sym: "€", name: "Euro" },
  GHS: { flag: "🇬🇭", sym: "GH₵", name: "Ghanaian cedi" },
  ZAR: { flag: "🇿🇦", sym: "R", name: "South African rand" },
  CAD: { flag: "🇨🇦", sym: "CA$", name: "Canadian dollar" },
  AUD: { flag: "🇦🇺", sym: "A$", name: "Australian dollar" },
  AED: { flag: "🇦🇪", sym: "AED ", name: "UAE dirham" },
  CNY: { flag: "🇨🇳", sym: "CN¥", name: "Chinese yuan" },
  KES: { flag: "🇰🇪", sym: "KSh ", name: "Kenyan shilling" },
  TZS: { flag: "🇹🇿", sym: "TSh ", name: "Tanzanian shilling" },
  UGX: { flag: "🇺🇬", sym: "USh ", name: "Ugandan shilling" },
  INR: { flag: "🇮🇳", sym: "₹", name: "Indian rupee" },
  JPY: { flag: "🇯🇵", sym: "¥", name: "Japanese yen" },
  BRL: { flag: "🇧🇷", sym: "R$", name: "Brazilian real" },
  CHF: { flag: "🇨🇭", sym: "CHF ", name: "Swiss franc" },
  CLP: { flag: "🇨🇱", sym: "CLP$", name: "Chilean peso" },
  CZK: { flag: "🇨🇿", sym: "Kč ", name: "Czech koruna" },
  DKK: { flag: "🇩🇰", sym: "kr ", name: "Danish krone" },
  HKD: { flag: "🇭🇰", sym: "HK$", name: "Hong Kong dollar" },
  HUF: { flag: "🇭🇺", sym: "Ft ", name: "Hungarian forint" },
  IDR: { flag: "🇮🇩", sym: "Rp ", name: "Indonesian rupiah" },
  ILS: { flag: "🇮🇱", sym: "₪", name: "Israeli new shekel" },
  KRW: { flag: "🇰🇷", sym: "₩", name: "South Korean won" },
  MXN: { flag: "🇲🇽", sym: "MX$", name: "Mexican peso" },
  MYR: { flag: "🇲🇾", sym: "RM ", name: "Malaysian ringgit" },
  NOK: { flag: "🇳🇴", sym: "kr ", name: "Norwegian krone" },
  NZD: { flag: "🇳🇿", sym: "NZ$", name: "New Zealand dollar" },
  PHP: { flag: "🇵🇭", sym: "₱", name: "Philippine peso" },
  PKR: { flag: "🇵🇰", sym: "₨ ", name: "Pakistani rupee" },
  PLN: { flag: "🇵🇱", sym: "zł ", name: "Polish złoty" },
  RUB: { flag: "🇷🇺", sym: "₽", name: "Russian ruble" },
  SEK: { flag: "🇸🇪", sym: "kr ", name: "Swedish krona" },
  SGD: { flag: "🇸🇬", sym: "S$", name: "Singapore dollar" },
  THB: { flag: "🇹🇭", sym: "฿", name: "Thai baht" },
  TRY: { flag: "🇹🇷", sym: "₺", name: "Turkish lira" },
  TWD: { flag: "🇹🇼", sym: "NT$", name: "New Taiwan dollar" },
  VND: { flag: "🇻🇳", sym: "₫", name: "Vietnamese dong" },
  MAD: { flag: "🇲🇦", sym: "MAD ", name: "Moroccan dirham" },
  IRR: { flag: "🇮🇷", sym: "IRR ", name: "Iranian rial" },
  ARS: { flag: "🇦🇷", sym: "ARS$", name: "Argentine peso" },
  RON: { flag: "🇷🇴", sym: "RON ", name: "Romanian leu" },
  UAH: { flag: "🇺🇦", sym: "₴", name: "Ukrainian hryvnia" },
  COP: { flag: "🇨🇴", sym: "COP$", name: "Colombian peso" },
  EGP: { flag: "🇪🇬", sym: "E£", name: "Egyptian pound" },
  SAR: { flag: "🇸🇦", sym: "SAR ", name: "Saudi riyal" },
  BDT: { flag: "🇧🇩", sym: "৳", name: "Bangladeshi taka" },
  BGN: { flag: "🇧🇬", sym: "лв ", name: "Bulgarian lev" },
  VES: { flag: "🇻🇪", sym: "Bs. ", name: "Venezuelan bolívar" },
};
// Cloudflare Turnstile: gives a pass token for sign-in. Does nothing (returns undefined) until TURNSTILE_SITE_KEY is set.
let tsLoad = null;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve();
  if (!tsLoad) tsLoad = new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error("turnstile"));
    document.head.appendChild(s);
  });
  return tsLoad;
}
async function captchaToken(box) {
  if (!TURNSTILE_SITE_KEY || !box) return undefined;
  try { await loadTurnstile(); } catch (_) { return undefined; }
  return new Promise((res) => {
    let done = false, id = null, shown = false;
    // Cloudflare's frame is blank white until it downloads (and sits in a hidden shadow root, so we can't style it).
    // So hide the whole box, show a dark "Checking…" note over the same space, then reveal the box.
    const wrap = document.createElement("div");
    wrap.style.cssText = "position:relative;min-height:65px;margin:6px 0";
    box.parentNode.insertBefore(wrap, box); wrap.appendChild(box);
    box.style.cssText = "opacity:0;transition:opacity .3s;margin:0";
    const note = document.createElement("div");
    note.textContent = "Checking you are human…";
    note.style.cssText = "position:absolute;inset:0;display:flex;align-items:center;justify-content:center;border:1px solid rgba(255,255,255,.12);border-radius:12px;color:#9fb0a6;font-size:14px";
    wrap.appendChild(note);
    const reveal = () => { if (shown) return; shown = true; note.remove(); box.style.opacity = "1"; };
    const fin = (t) => {
      if (done) return; done = true;
      try { if (id !== null) window.turnstile.remove(id); } catch (_) {}
      box.innerHTML = ""; note.remove(); box.style.cssText = "margin:6px 0";
      if (wrap.parentNode) wrap.replaceWith(box);
      res(t);
    };
    try { id = window.turnstile.render(box, { sitekey: TURNSTILE_SITE_KEY, callback: fin, "error-callback": (c) => { window.__tsErr = String(c || "error"); fin(undefined); }, "timeout-callback": () => { window.__tsErr = "expired"; fin(undefined); }, "before-interactive-callback": reveal }); } catch (_) { return fin(undefined); }
    setTimeout(reveal, 1800);
    setTimeout(() => { window.__tsErr = window.__tsErr || "timeout"; fin(undefined); }, 60000);
  });
}

function loadCur() {
  try {
    const c = localStorage.getItem("pc_cur");
    return CURRENCIES[c] ? c : "USD";
  } catch (_) {
    return "USD";
  }
}

const state = { tab: "all", watch: new Set(), watchFor: null, user: null, coins: [], coinMap: new Map(), q: "", page: 0, pg: 0, total: 0, restoreY: null, more: false, req: 0, pushOn: false, installEvt: null, cur: loadCur(), fx: {}, fxReady: null };

const styleTag = document.createElement("style");
styleTag.textContent = `.cw{position:relative}.cw+.cw{border-top:1px solid rgba(128,128,128,.2)}.cw .coin{width:100%;padding-left:50px;border:0!important}.cw .star{position:absolute;left:0;top:0;bottom:0;width:48px;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0;font-size:1.5rem;line-height:1;color:#b6bcc6;cursor:pointer;-webkit-tap-highlight-color:transparent}.cw .star.on{color:#f5a623}.cw .coin{display:flex!important;align-items:center;gap:8px;padding:12px 6px 12px 40px!important}.cw .rk{flex:none;width:26px;text-align:center;font-size:.74rem;letter-spacing:-.02em;opacity:.6}.cw .logo{width:32px;height:32px;flex:none}.cw .meta{flex:1;min-width:34px}.cw .meta b{font-size:.98rem}.cw .meta span{font-size:.78rem;opacity:.65}.cw .px{margin-left:auto;text-align:right;font-weight:600}.cw .px b{font-size:.92rem;white-space:nowrap}.cw .chg{flex:none;min-width:58px;white-space:nowrap;text-align:right;font-weight:600;font-size:.9rem}.cw .chg.up{color:#15803d}.cw .chg.down{color:#dc2626}.cw .chg.up::before{content:"\\25B2";font-size:.65em;margin-right:3px}.cw .chg.down::before{content:"\\25BC";font-size:.65em;margin-right:3px}.cw .star{width:40px!important;font-size:1.2rem!important}.lhd{display:flex;align-items:center;padding:8px 8px 8px 44px;font-size:.78rem;font-weight:700;opacity:.65;border-bottom:1px solid rgba(128,128,128,.25)}.lhd span:nth-child(1){width:34px}.lhd span:nth-child(2){flex:1}.lhd span:nth-child(3){text-align:right;margin-right:14px}.lhd span:nth-child(4){min-width:62px;text-align:right}#tabs{display:inline-grid!important;grid-template-columns:repeat(2,auto)!important;margin:8px 0!important;border-radius:999px!important}#tabs button{padding:6px 16px!important;font-size:.85rem!important}.curbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:12px 0 4px}.curbar label{font-size:.9rem;opacity:.75}.curbar select{font:inherit;padding:10px 12px;border-radius:12px;border:1px solid rgba(128,128,128,.35);background:#fff;color:#111;max-width:62%}.coin .meta .chg{display:inline-block;padding:2px 8px;border-radius:999px;font-weight:600;font-size:.85em;line-height:1.4}.coin .meta .chg.up{background:#e8f7ee!important;color:#15803d!important}.coin .meta .chg.down{background:#fdecec!important;color:#dc2626!important}.stats dd.up{color:#15803d!important}.stats dd.down{color:#dc2626!important}.cp-head{display:flex;align-items:center;gap:12px;margin-bottom:14px}.cp-head h1{margin:0;font-size:1.4rem}.cp-head p{margin:2px 0 0;opacity:.65}.cp-price{background:#effcf3;border-radius:20px;padding:18px;margin-bottom:14px}.cp-price small{display:block;letter-spacing:.04em;opacity:.7;font-size:.78rem;font-weight:600}.cp-price .big{font-size:2rem;font-weight:800;line-height:1.15;margin:4px 0}.cp-price .sub{font-weight:600}.cp-card{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;border:1px solid rgba(128,128,128,.25);border-radius:20px;padding:16px;margin-bottom:14px}.cp-card h3{margin:0 0 8px;font-size:1rem}.cp-read{min-height:48px;margin-top:8px}.cp-read b{font-size:1.4rem;display:block}.cp-read span{opacity:.65;font-size:.9rem}.cp-svg{width:100%;height:auto;display:block;touch-action:pan-y;cursor:crosshair;-webkit-tap-highlight-color:transparent}.cp-card{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}details[open]>summary .exArrow{transform:rotate(180deg)}summary::-webkit-details-marker{display:none}.cp-lh{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}.cp-lh div,.cp-stat{background:#f6f7f9;border-radius:14px;padding:12px}.cp-lh small,.cp-stat small{display:block;opacity:.65;font-size:.8rem}.cp-lh b,.cp-stat b{display:block;font-size:1rem;margin:2px 0}.cp-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:14px}.cp-pill{display:inline-block;padding:2px 10px;border-radius:999px;font-weight:700;font-size:.85rem}.cp-pill.up{background:#dcf5e5;color:#15803d}.cp-pill.down{background:#fdecec;color:#dc2626}.adm-user{border:1px solid rgba(128,128,128,.25);border-radius:16px;padding:14px;margin-bottom:10px}.adm-user b{word-break:break-all}.adm-chip{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.75rem;font-weight:700;margin-left:6px;background:#eef2f7;color:#334155}.adm-chip.red{background:#fdecec;color:#dc2626}.adm-chip.amber{background:#fff4dc;color:#b45309}.adm-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.adm-btn{font:inherit;font-weight:600;padding:8px 12px;border-radius:12px;border:1px solid rgba(128,128,128,.35);background:#fff;color:#111}.adm-btn.danger{border-color:#dc2626;color:#dc2626}.adm-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}.adm-sum div{background:#f6f7f9;border-radius:14px;padding:10px;text-align:center}.adm-sum b{display:block;font-size:1.2rem}.adm-sum small{opacity:.65}.pf-row{display:flex;align-items:flex-start;gap:12px;padding:14px 0;border-bottom:1px solid rgba(128,128,128,.2)}.pf-mid{flex:1;min-width:0}.pf-mid a{color:inherit;text-decoration:none}.pf-mid .muted{display:block;font-size:.9rem}.pf-acts{margin-top:6px;display:flex;gap:16px}.pf-val{text-align:right}.pf-val b{display:block}.pf-val span{opacity:.65;font-size:.9rem}.pf-pills{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}.pf-pick{display:flex;align-items:center;gap:12px;margin-bottom:14px}.pf-res{display:flex;align-items:center;gap:10px;width:100%;padding:10px 4px;background:none;border:0;border-bottom:1px solid rgba(128,128,128,.2);font:inherit;text-align:left;color:inherit}.pf-alloc{display:flex;align-items:center;gap:16px}.pf-alloc svg{width:120px;height:120px;flex:none}.pf-leg{flex:1;min-width:0}.pf-leg div{display:flex;align-items:center;gap:8px;font-size:.92rem;padding:4px 0}.pf-leg i{width:10px;height:10px;border-radius:50%;flex:none}.pf-leg span{margin-left:auto;font-weight:600}.pf-lots{margin-top:10px;border-top:1px dashed rgba(128,128,128,.35)}.pf-lot{padding:10px 0;border-bottom:1px solid rgba(128,128,128,.15)}.pf-lot .pf-acts{margin-top:4px}`;
document.head.appendChild(styleTag);

async function loadFx() {
  try {
    const { data, error } = await sb.from("fx_rates").select("currency,per_usd");
    if (!error && data) {
      for (const r of data) state.fx[r.currency] = Number(r.per_usd);
      try {
        localStorage.setItem("pc_fx", JSON.stringify(state.fx));
      } catch (_) {}
    } else throw new Error("fx");
  } catch (_) {
    try {
      const saved = JSON.parse(localStorage.getItem("pc_fx") || "{}");
      for (const k of Object.keys(saved)) if (!state.fx[k]) state.fx[k] = Number(saved[k]);
    } catch (_) {}
  }
  // If the saved currency has no rate (and is not NGN, which has its own price), fall back to NGN
  state.fx.USD = 1;
  if (state.cur !== "NGN" && !state.fx[state.cur]) state.cur = "USD";
}
state.fxReady = loadFx();
// Used by the Menu's Log out button (menu.js)
window.PCN_AUTH = { signedIn: () => !!state.user, signOut: () => signOut(), signIn: () => authSheet("in"), isAdmin: async () => { try { const { data } = await sb.rpc("is_admin"); return data === true; } catch (_) { return false; } } };
// Used by the Menu's currency picker (menu.js)
window.PCN_CUR = {
  get: () => state.cur,
  rate: () => (state.cur === "USD" ? 1 : state.fx[state.cur] || 1),
  sym: () => ((CURRENCIES[state.cur] && CURRENCIES[state.cur].sym) || "$").trim(),
  list: () => Object.entries(CURRENCIES).filter(([code]) => code === "USD" || code === "NGN" || state.fx[code]).map(([code, m]) => ({ code, flag: m.flag, sym: m.sym.trim(), name: m.name })),
  set(code) {
    if (!CURRENCIES[code]) return;
    state.cur = code;
    try { localStorage.setItem("pc_cur", code); } catch (_) {}
    route();
  },
};

/* ---------- formatting ---------- */
function fmtUsd(n) {
  if (n == null) return "–";
  n = Number(n);
  const a = Math.abs(n);
  if (a >= 0.97 && a <= 1.03) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 }); // coins pegged near $1 (USDT, USDC): show 4 decimals so the small moves are visible
  if (a > 0 && a < 0.0001) return (n < 0 ? "-$" : "$") + Number(a.toPrecision(4)).toLocaleString("en-US", { maximumFractionDigits: 20 }); // very small prices: keep 4 real digits, no "$0"
  const max = a >= 1 ? 2 : a >= 0.01 ? 4 : a >= 0.0001 ? 6 : 8;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: a >= 1 ? 2 : 0, maximumFractionDigits: max });
}
// Exchange prices: show enough decimals so small differences between exchanges are visible
function fmtUsdX(n) {
  if (n == null) return "–";
  n = Number(n);
  const a = Math.abs(n);
  if (a >= 1000) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a >= 1) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  return "$" + Number(n.toPrecision(5)).toLocaleString("en-US", { maximumFractionDigits: 14 });
}
function fmtNgn(n) {
  if (n == null) return "–";
  n = Number(n);
  if (n > 0 && n < 0.01) return "₦" + Number(n.toPrecision(4)).toLocaleString("en-US", { maximumFractionDigits: 20 });
  const max = n >= 100 ? 0 : n >= 1 ? 2 : 4;
  return "₦" + n.toLocaleString("en-US", { maximumFractionDigits: max });
}
const fmtCur = (n, cur) => (String(cur).toLowerCase() === "usd" ? fmtUsd(n) : fmtLocal(n, String(cur).toUpperCase()));
function fmtLocal(n, code) {
  if (n == null || isNaN(n)) return "–";
  n = Number(n);
  if (n > 0 && n < 0.01) return (CURRENCIES[code]?.sym ?? code + " ") + Number(n.toPrecision(4)).toLocaleString("en-US", { maximumFractionDigits: 20 });
  const max = code === "NGN" ? (n >= 100 ? 0 : n >= 1 ? 2 : 4) : n >= 1000 ? 0 : n >= 1 ? 2 : n >= 0.01 ? 4 : 8;
  return (CURRENCIES[code]?.sym ?? code + " ") + n.toLocaleString("en-US", { minimumFractionDigits: Math.min(2, max), maximumFractionDigits: max });
}
// Price in the chosen second currency. NGN uses CoinGecko's own Naira price; others convert from USD.
function secondPrice(c, code = state.cur) {
  if (code === "NGN" && c.price_ngn != null) return Number(c.price_ngn);
  const r = state.fx[code];
  return c.price_usd != null && r ? Number(c.price_usd) * r : null;
}
// Everything is shown in ONE currency: the one chosen in the Menu (USD by default)
function mny(usd) {
  if (usd == null) return "–";
  const r = state.fx[state.cur];
  return state.cur === "USD" || !r ? fmtUsd(usd) : fmtLocal(Number(usd) * r, state.cur);
}
function mainPx(c) {
  if (state.cur === "USD") return fmtUsd(c.price_usd);
  const v = secondPrice(c);
  return v != null ? fmtLocal(v, state.cur) : fmtUsd(c.price_usd);
}
function mnyBig(usd) {
  if (usd == null) return "–";
  const r = state.fx[state.cur];
  return state.cur === "USD" || !r ? fmtBig(usd, "$") : fmtBig(Number(usd) * r, CURRENCIES[state.cur].sym.trim());
}
const chgTxt = (d) => d.t.replace(/^[+-]/, "");
const fmtBig = (n, pre) => (n == null ? "–" : pre + Number(n).toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 }));
function chg(v) {
  if (v == null) return { t: "–", c: "" };
  const n = Number(v);
  return { t: (n > 0 ? "+" : "") + n.toFixed(2) + "%", c: n >= 0 ? "up" : "down" };
}
function ago(iso) {
  if (!iso) return "not updated yet";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.round(m / 60);
  if (h < 48) return h + "h ago";
  return Math.round(h / 24) + "d ago";
}
const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};
let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3400);
}

/* ---------- sheet ---------- */
function openSheet(html) {
  $("#sheetBody").innerHTML = html;
  $("#sheetWrap").classList.remove("nt-wrap");
  document.querySelectorAll(".nt-sheet").forEach((x) => x.classList.remove("nt-sheet"));
  $("#sheetWrap").hidden = false;
  document.body.classList.add("noscroll");
}
function closeSheet() {
  $("#sheetWrap").hidden = true;
  $("#sheetBody").innerHTML = "";
  document.body.classList.remove("noscroll");
  $("#sheetWrap").classList.remove("nt-wrap");
  document.querySelectorAll(".nt-sheet").forEach((x) => x.classList.remove("nt-sheet"));
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-close]")) closeSheet();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("#sheetWrap").hidden) closeSheet();
});

/* ---------- shared UI bits ---------- */
const skeleton = (n = 6) =>
  Array.from({ length: n }, () => `<div class="sk"><i></i><div><i style="width:60%"></i><i style="width:35%;margin-top:8px"></i></div><i></i></div>`).join("");
const emptyBox = (title, text) => `<div class="empty"><b>${esc(title)}</b>${esc(text)}</div>`;
const footer = () =>
  `<footer class="foot">
  <div class="fcols">
    <div class="fcol"><div><h4>Learn</h4><a href="learn-candlesticks">Candlesticks</a><a href="learn-scams">Avoid scams</a><a href="learn-market-cap">Market cap</a><a href="learn-stablecoins">Stablecoins</a><a href="learn-fear-greed">Fear &amp; Greed</a></div><div><h4>Company</h4><a href="about">About us</a><a href="contact">Contact</a><a href="privacy">Privacy Policy</a><a href="terms">Terms of Service</a></div><div><h4>Price data</h4><a href="https://www.coingecko.com/" target="_blank" rel="noopener">CoinGecko</a><a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Exchange rate</a><a href="https://www.livecoinwatch.com" target="_blank" rel="noopener">Live coin watch</a></div></div>
    <div class="fcol"><div><h4>Tools</h4><a href="compare">Compare coins</a><a href="telegram-bot">Telegram bot</a><a href="widget">Price widget</a><a href="api">API for developers</a></div><div><h4>Support</h4><a href="https://t.me/pricecheckng_support" target="_blank" rel="noopener">Telegram support</a><a href="mailto:support@pricecheckng.com.ng">Email support</a><a href="faq">FAQ</a><a href="glossary">Glossary</a></div><div><h4>Socials</h4><a href="https://t.me/pricecheckNG" target="_blank" rel="noopener">Telegram</a><a href="https://whatsapp.com/channel/0029Vb92PIYEQIasRKfKYR0s" target="_blank" rel="noopener">WhatsApp</a><a href="https://x.com/pricecheck_ng1" target="_blank" rel="noopener">X (Twitter)</a><a href="https://www.instagram.com/pricecheckng.official" target="_blank" rel="noopener">Instagram</a><a href="https://www.facebook.com/pricecheckng.official" target="_blank" rel="noopener">Facebook</a></div></div>
  </div>
  <p class="fnote">© ${new Date().getFullYear()} PriceCheck NG. All rights reserved.</p>
  </footer>`;
const gate = (text) =>
  `<section class="page"><h1>Sign in</h1><div class="card"><p>${esc(text)}</p><button class="btn" data-auth>Continue with Google</button></div></section>`;

/* ---------- router ---------- */
const routes = { market: renderMarket, alerts: renderAlerts, account: renderAccount, security: renderSecurity, communications: renderComms, feedback: renderFeedback, invite: renderInvite, portfolio: renderPortfolio, admin: renderAdmin };
function route() {
  Live.clearPage();
  setTimeout(() => Live.scan(), 60);
  const h = (location.hash || "#market").slice(1).split("?")[0];
  if (h.startsWith("coin/")) {
    document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === "market"));
    renderCoin(decodeURIComponent(h.slice(5)));
    window.scrollTo(0, 0);
    return;
  }
  const tab = routes[h] ? h : "market";
  if (tab === "market" && /[?&]tab=watch(&|$)/.test(location.hash || "")) state.tab = "watch";
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  routes[tab]();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

/* ---------- market ---------- */
const fxNoteText = () => "Second price is converted from the USD price at market exchange rates, which are updated regularly.";

const HIDE_NAMES = ["tokenized", "treasury", "money market", "fund", "institutional", "heloc", "t-bill", "real estate", "dollar yield"];
const HIDE_SYMBOLS = ["usyc", "usdy", "buidl", "ustb", "ousg", "benji"];
const POPULAR = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "TRX", "ADA", "TON", "LINK", "AVAX", "LTC", "SHIB", "DOT"];
async function loadPopular() {
  const box = document.getElementById("popBox");
  if (!box) return;
  try {
    const r = await fetch("coin-pages.json", { cache: "no-cache" });
    if (!r.ok) return;
    const all = await r.json();
    const bySym = new Map(all.map((c) => [String(c.symbol).toUpperCase(), c]));
    const list = POPULAR.map((s) => bySym.get(s)).filter(Boolean);
    if (!list.length || !document.getElementById("popBox")) return;
    document.getElementById("popBox").innerHTML =
      '<div style="font-size:.85rem;font-weight:700;opacity:.65;margin:12px 0 6px">Popular coins</div><div style="display:flex;gap:8px;overflow-x:auto;white-space:nowrap;margin:0 -16px 12px;padding:0 16px 4px;scrollbar-width:none;-webkit-overflow-scrolling:touch">' +
      list
        .map((c) => `<a href="${esc(c.id)}-price" style="flex:none;padding:7px 14px;border-radius:999px;border:1px solid rgba(127,127,127,.3);background:rgba(127,127,127,.06);color:inherit;text-decoration:none;font-size:.88rem;font-weight:600">${esc(c.name)}</a>`)
        .join("") +
      "</div>";
  } catch (_) {}
}

// Home page: a calm, closable hint for signed-in people who have not connected Telegram yet.
async function tgHomeTip() {
  try {
    return;   // removed: the Telegram hint on the home page (Telegram is in the menu)
    if (!state.user) return;
    let hide = 0;
    try { hide = Number(localStorage.getItem("pc_tg_hide") || 0); } catch (_) {}
    if (Date.now() - hide < 7 * 864e5) return;
    const { data } = await sb.from("telegram_links").select("chat_id").eq("user_id", state.user?.id || "00000000-0000-0000-0000-000000000000").limit(1).maybeSingle();
    const t = $("#tgHome");
    if (!t || data) return;
    t.innerHTML = `<div class="ac-tip" style="position:relative;padding-right:40px"><span class="ac-tip-ic">✈</span><span><b>Never miss an alert</b><br>Telegram is the most reliable way to get them. Connect it in 10 seconds.<br><button class="ac-pill" type="button" data-tg-connect style="margin-top:8px">Connect Telegram</button></span><button type="button" id="tgHomeX" aria-label="Close" style="position:absolute;top:6px;right:8px;border:0;background:none;font-size:22px;line-height:1;color:#6b7c72;padding:6px">×</button></div>`;
    const x = $("#tgHomeX");
    if (x) x.onclick = () => { try { localStorage.setItem("pc_tg_hide", String(Date.now())); } catch (_) {} t.innerHTML = ""; };
  } catch (_) {}
}
const MK_TABS = [["all", "Top"], ["trend", "Trending"], ["watch", "★ Watchlist"], ["new", "New"], ["cat", "Categories"], ["gain", "Gainers"], ["lose", "Losers"], ["stable", "Stablecoins"], ["rwa", "Tokenized assets"]];
const MK_NOTES = { cat: "Coins grouped by what they do. The % is the average 24-hour move of the coins in each group.", new: "Coins added to PriceCheck NG in the last 14 days.", trend: "Most traded coins in the last 24 hours.", gain: "Biggest price rises in 24 hours. Tiny coins are left out.", lose: "Biggest price falls in 24 hours. Tiny coins are left out.", stable: "Coins designed to stay at one US dollar.", rwa: "Tokens that track stocks, gold, funds or bonds. Each stock row adds up every issuer\u2019s token for that stock, and the price shown is the biggest token\u2019s. They trade very little and are not issued by the company or fund they track." };
const STABLE_SYMS = ["usdt", "usdc", "dai", "usde", "usds", "fdusd", "tusd", "usdd", "usd1", "pyusd", "usdg", "rlusd", "gusd", "frax", "usdp"];
let CAT_CACHE = null;
async function catRowsHtml() {
  if (!CAT_CACHE) {
    const [r, cq] = await Promise.all([fetch("categories.json").then((x) => (x.ok ? x.json() : [])).catch(() => []), sb.from("coins").select("id,symbol,market_cap_usd,change_24h_pct,market_cap_rank").not("market_cap_rank", "is", null).order("market_cap_rank", { ascending: true }).limit(600)]);
    const m = new Map(((cq && cq.data) || []).map((c) => [c.id, c]));
    const need = [...new Set(r.filter((c) => c.tok).flatMap((c) => c.ids))].filter((i) => !m.has(i)).slice(0, 100);
    if (need.length) {
      const tq = await sb.from("coins").select("id,symbol,market_cap_usd,change_24h_pct,market_cap_rank").in("id", need);
      for (const c of (tq && tq.data) || []) m.set(c.id, c);
    }
    CAT_CACHE = r.map((c) => {
      const mem = c.ids.map((i) => m.get(i)).filter(Boolean).sort((x, y) => x.market_cap_rank - y.market_cap_rank);
      let w = 0, t = 0;
      for (const x of mem) { const cap = Number(x.market_cap_usd) || 0, ch = Number(x.change_24h_pct); if (cap > 0 && x.change_24h_pct !== null && Number.isFinite(ch)) { w += cap; t += cap * ch; } }
      return { t: c.t, f: c.f, n: c.ids.length, top: mem.slice(0, 3).map((x) => String(x.symbol).toUpperCase()), ch: w > 0 ? t / w : null, cap: mem.reduce((s, x) => s + (Number(x.market_cap_usd) || 0), 0) };
    }).filter((c) => c.top.length).sort((a, b) => b.cap - a.cap);
  }
  if (!CAT_CACHE.length) return "";
  return '<div class="catlist">' + CAT_CACHE.map((c, i) => {
    const ch = c.ch, cls = ch === null ? "" : ch >= 0 ? "up" : "down";
    return '<a class="catrow" href="' + esc(c.f) + '"><span class="cr-i">' + (i + 1) + '</span><span class="cr-n"><b>' + esc(c.t) + '</b><small>' + c.n + " coins · " + esc(c.top.join(", ")) + '</small></span><span class="cr-c ' + cls + '">' + (ch === null ? "-" : (ch >= 0 ? "▲ " : "▼ ") + Math.abs(ch).toFixed(2) + "%") + "</span></a>";
  }).join("") + "</div>";
}
let RWA_CACHE = null, RWA_AT = 0, rwaSub = "stock";
const RWA_SUBS = [["stock", "Stocks"], ["metal", "Gold & metals"], ["fund", "Funds & bonds"], ["pre", "Pre-IPO"], ["all", "All tokens"]];
const METAL_RE = /(tether gold|pax gold|kinesis gold|kinesis silver|matrixdock gold|vnx gold|digital gold|gold xstock|gold trust|gold shares|silver trust|silver xstock)/i;
const STOCK_RE = /(xstock|tokenized stock|robinhood token)/i;
function rwaKind(c) {
  if (/prestocks/i.test(c.id)) return "pre";
  if (METAL_RE.test(c.name)) return "metal";
  if (STOCK_RE.test(c.name)) return "stock";
  return "fund";
}
function rwaGroupName(c, kind) {
  if (kind === "metal") return /silver/i.test(c.name) ? "Silver" : "Gold";
  return c.name.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s*•\s*Robinhood Token$/i, "").replace(/\s+xStock$/i, "").replace(/\s+Tokenized Stock$/i, "").trim() || c.name;
}
async function rwaHtml() {
  if (!RWA_CACHE || Date.now() - RWA_AT > 120000) {
    const { data } = await sb.from("coins").select(COLS).or("kind.eq.tokenized,name.ilike.*tokenized stock*,name.ilike.*xstock*,name.ilike.*robinhood token*").not("price_usd", "is", null).order("market_cap_usd", { ascending: false, nullsFirst: false }).limit(1000);
    RWA_CACHE = data || []; RWA_AT = Date.now();
    for (const c of RWA_CACHE) state.coinMap.set(c.id, c);
  }
  const all = RWA_CACHE;
  if (!all.length) return { html: "", rows: [] };
  let cap = 0, vol = 0, w = 0, t = 0;
  const isHeloc = (c) => /heloc/i.test(c.name + " " + c.symbol);
  const inSub = rwaSub === "all" ? all : all.filter((c) => rwaKind(c) === rwaSub);
  const scope = inSub.filter((c) => !isHeloc(c));
  const hel = inSub.filter(isHeloc);
  const helCap = hel.reduce((s, c) => s + (Number(c.market_cap_usd) || 0), 0);
  for (const c of scope) { const m = Number(c.market_cap_usd) || 0, ch = Number(c.change_24h_pct); cap += m; vol += Number(c.volume_24h_usd) || 0; if (m > 0 && c.change_24h_pct !== null && Number.isFinite(ch) && Math.abs(ch) <= 50) { w += m; t += m * ch; } }
  const avg = w > 0 ? t / w : null;
  const d = chg(avg);
  const stats = '<div class="rwa-st"><div><small>Market cap of this group</small><b>' + mnyBig(cap) + '</b></div><div><small>24h volume</small><b>' + mnyBig(vol) + '</b></div><div><small>Tokens</small><b>' + scope.length + '</b></div><div><small>Avg 24h</small><b class="' + d.c + '">' + (avg === null ? "-" : d.t) + "</b></div></div>";
  const helNote = hel.length ? '<p class="mk-tnote" style="margin:-2px 0 10px">The totals above leave out Figure HELOC (' + mnyBig(helCap) + '), a token backed by home-equity loans. It is still listed below.</p>' : "";
  const chips = '<div class="rwa-ch">' + RWA_SUBS.map((s) => '<button type="button" data-rsub="' + s[0] + '" class="' + (rwaSub === s[0] ? "on" : "") + '">' + s[1] + "</button>").join("") + "</div>";
  let body = "", rows = [];
  if (rwaSub === "stock" || rwaSub === "metal") {
    const g = new Map();
    for (const c of all) {
      const k = rwaKind(c); if (k !== rwaSub) continue;
      const n = rwaGroupName(c, k), key = n.toLowerCase();
      if (!g.has(key)) g.set(key, { n, list: [] });
      g.get(key).list.push(c);
    }
    const arr = [...g.values()].map((x) => {
      const lead = x.list[0];
      let w2 = 0, t2 = 0, cp = 0;
      for (const c of x.list) { const m = Number(c.market_cap_usd) || 0, ch = Number(c.change_24h_pct); cp += m; if (m > 0 && c.change_24h_pct !== null && Number.isFinite(ch)) { w2 += m; t2 += m * ch; } }
      return { n: x.n, lead, k: x.list.length, cap: cp, ch: w2 > 0 ? t2 / w2 : null };
    }).sort((p, q) => q.cap - p.cap);
    body = '<div class="catlist">' + arr.map((x, i) => {
      const cc = x.ch === null ? "" : x.ch >= 0 ? "up" : "down";
      const img = rwaSub === "metal" ? '<span class="logo" style="display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.8rem;color:#fff;background:' + (/silver/i.test(x.n) ? "#9ca3af" : "#d4a017") + '">' + (/silver/i.test(x.n) ? "Ag" : "Au") + "</span>" : x.lead.image_url ? '<img class="logo" src="' + esc(x.lead.image_url) + '" alt="" loading="lazy" width="32" height="32">' : "";
      return '<button type="button" class="catrow" data-id="' + esc(x.lead.id) + '" style="width:100%;background:none;border:0;font:inherit;text-align:left;cursor:pointer"><span class="cr-i">' + (i + 1) + "</span>" + img + '<span class="cr-n"><b>' + esc(x.n) + "</b><small>" + x.k + (x.k === 1 ? " token" : " tokens") + " · " + (x.cap > 0 ? mnyBig(x.cap) : "-") + '</small></span><span class="cr-p"><b>' + mainPx(x.lead) + '</b><span class="cr-c ' + cc + '">' + (x.ch === null ? "-" : (x.ch >= 0 ? "▲ " : "▼ ") + Math.abs(x.ch).toFixed(2) + "%") + "</span></span></button>";
    }).join("") + "</div>";
    if (!arr.length) body = "";
  } else {
    rows = rwaSub === "all" ? all.slice(0, 150) : all.filter((c) => rwaKind(c) === rwaSub).slice(0, 150);
    body = rows.length ? rowsHtml(rows) : "";
  }
  return { html: stats + helNote + chips + (body || '<p class="mk-tnote">Nothing here yet.</p>'), rows };
}
function tabQuery(tab) {
  let q = sb.from("coins").select(COLS, { count: "exact" });
  const real = (x) => x.or("kind.is.null,kind.neq.tokenized");
  if (tab === "trend") return real(q).lte("market_cap_rank", 300).gt("volume_24h_usd", 0).order("volume_24h_usd", { ascending: false }).limit(50);
  if (tab === "new") return real(q).gte("added_at", new Date(Date.now() - 14 * 864e5).toISOString()).order("added_at", { ascending: false }).limit(100);
  if (tab === "gain" || tab === "lose") return real(q).gte("market_cap_usd", 5e6).gte("volume_24h_usd", 5e5).not("change_24h_pct", "is", null).order("change_24h_pct", { ascending: tab === "lose" }).limit(100);
  if (tab === "stable") return real(q).lte("market_cap_rank", 400).or(STABLE_SYMS.map((s) => "symbol.ilike." + s).join(",")).order("market_cap_rank", { ascending: true, nullsFirst: false }).limit(60);
  if (tab === "rwa") return q.eq("kind", "tokenized").order("market_cap_usd", { ascending: false, nullsFirst: false }).limit(100);
  return null;
}
function syncTabs() {
  document.querySelectorAll("#mkTabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === state.tab));
  const n = $("#tabNote");
  if (n) { n.textContent = MK_NOTES[state.tab] || ""; n.hidden = !MK_NOTES[state.tab]; }
  const tl = document.querySelector(".mk-tools");
  if (tl) tl.style.display = state.tab === "all" ? "" : "none";
  const nt = document.querySelector(".mk-net");
  if (nt) nt.style.display = state.tab === "all" && state.netOk ? "" : "none";
  const lh = $("#lhdr"); if (lh) lh.style.display = state.tab === "cat" || state.tab === "rwa" ? "none" : "";
  const on = document.querySelector("#mkTabs .on");
  if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest", inline: "center" });
}
async function renderMarket() {
  await state.fxReady;
  acctCss();
  view.innerHTML = `
    <div id="mktPh1" style="height:32px" aria-hidden="true"></div>
    <section class="hero">
      <label class="search">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="q" type="search" inputmode="search" enterkeyhint="search" placeholder="Search Bitcoin, ETH, Solana…" autocomplete="off" aria-label="Search coins" value="${esc(state.q)}">
      </label>
    </section>
    ${iosBannerHtml()}
    ${installBannerHtml()}
    <div id="tgHome"></div>
    <div class="mk-ts"><button type="button" class="mk-tsn mk-tsp" id="tabPrev" aria-label="Previous tabs" hidden>‹</button><div class="mk-tsc" id="mkTabs" role="tablist">${MK_TABS.map((t) => `<button type="button" role="tab" class="${state.tab === t[0] ? "on" : ""}" data-tab="${t[0]}">${t[1]}</button>`).join("")}</div><button type="button" class="mk-tsn" id="tabNext" aria-label="More tabs">›</button></div>
    <p class="mk-tnote" id="tabNote" hidden></p>
    <div id="mktPh2" style="height:119px" aria-hidden="true"></div>
    <p class="note" id="staleNote" hidden style="background:#fff7e6;border-radius:12px;padding:10px 12px"></p>
    <div id="toolBox"></div>
    <div class="mk-bar"><div class="mk-net" id="mkNet"></div>
    <div class="mk-tools"><button type="button" id="fltBtn">Filters<b class="mk-b" id="fltBadge" hidden></b></button><button type="button" id="colBtn">Columns</button></div></div>
    <div id="lwrap"><div id="lin">
    <div class="lhd" id="lhdr"></div>
    <div id="liveTag"><i></i><span>Live prices</span></div>
    <div id="list" class="list" aria-label="Coins"></div>
    </div></div>
    <div class="more"><button id="moreBtn" class="ac-btn" type="button" hidden>Show more coins</button></div>
    <div id="pager" aria-label="Pages"></div>
    ${footer()}`;
  setTimeout(() => { const a = document.getElementById("mktPh1"), b2 = document.getElementById("mktPh2"); if (a) a.remove(); if (b2) b2.remove(); }, 5000); // market bar did not load: give the space back
  tgHomeTip();
  mkTools();
  $("#q").addEventListener(
    "input",
    debounce((e) => {
      state.q = e.target.value.trim();
      loadCoins(true);
    }, 250)
  );
  $("#q").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    state.q = e.target.value.trim();
    loadCoins(true);
    e.target.blur(); // closes the keyboard so the results are visible
    setTimeout(() => {
      const t = $("#toolBox") || $("#list");
      if (t) window.scrollTo({ top: Math.max(0, t.getBoundingClientRect().top + window.scrollY - 80), behavior: "smooth" });
    }, 350);
  });
  $("#moreBtn").onclick = () => loadCoins(false);
  $("#pager").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pg]");
    if (!b || b.disabled) return;
    state.restoreY = null;
    loadCoins(true, Number(b.dataset.pg));
    const top = $("#list");
    if (top) window.scrollTo(0, Math.max(0, top.getBoundingClientRect().top + window.scrollY - 70));
  });
  $("#mkTabs").addEventListener("click", (e) => {
    const t = e.target.closest("[data-tab]");
    if (!t || t.dataset.tab === state.tab) return;
    state.tab = t.dataset.tab;
    syncTabs();
    loadCoins(true);
  });
  const tn = $("#tabNext"), tp = $("#tabPrev"), tc = $("#mkTabs");
  const tarrows = () => { if (!tc) return; if (tp) tp.hidden = tc.scrollLeft < 4; if (tn) tn.hidden = tc.scrollLeft + tc.clientWidth >= tc.scrollWidth - 4; };
  if (tn) tn.onclick = () => tc.scrollBy({ left: Math.max(140, tc.clientWidth * 0.6), behavior: "smooth" });
  if (tp) tp.onclick = () => tc.scrollBy({ left: -Math.max(140, tc.clientWidth * 0.6), behavior: "smooth" });
  if (tc) { tc.addEventListener("scroll", tarrows, { passive: true }); window.addEventListener("resize", tarrows); }
  syncTabs();
  tarrows(); setTimeout(tarrows, 400);
  const iosBox = $("#iosBanner");
  if (iosBox) {
    $("#iosClose").onclick = () => {
      try {
        localStorage.setItem("pc_ios_hide", String(Date.now()));
      } catch (_) {}
      iosBox.remove();
    };
  }
  new MutationObserver(paintBuy).observe($("#list"), { childList: true, subtree: true });
  loadBybitSet().then(paintBuy);
  $("#list").addEventListener("click", async (e) => {
    if (e.target.closest("[data-buy]")) { track("buy", "bybit"); window.open(BYBIT_REF, "_blank", "noopener,noreferrer"); return; }
    const st = e.target.closest("[data-star]");
    if (st) {
      const cid = st.dataset.star;
      if (!state.user) {
        await toggleWatch(cid);
        return;
      }
      await toggleWatch(cid);
      const on = state.watch.has(cid);
      if (state.tab === "watch" && !on) {
        const row = st.closest(".cw");
        if (row) row.remove();
        state.coins = state.coins.filter((x) => x.id !== cid);
        if (!state.coins.length) $("#list").innerHTML = emptyBox("No coins yet", "Tap the star on any coin to add it here.");
      } else {
        st.classList.toggle("on", on);
        st.textContent = st.classList.contains("wc-add") ? (on ? "✓" : "+") : on ? "★" : "☆";
        st.setAttribute("aria-pressed", String(on));
      }
      return;
    }
    const b = e.target.closest("[data-id]");
    if (b) {
      state.restoreY = window.scrollY;
      location.hash = "#coin/" + encodeURIComponent(b.dataset.id);
    }
  });
  loadCoins(true, state.pg);
}

/* ---------- market list: Filters and Columns (like CoinMarketCap) ---------- */
const FLT_MAP = [["mcMin", "market_cap_usd", "gte"], ["mcMax", "market_cap_usd", "lte"], ["chMin", "change_24h_pct", "gte"], ["chMax", "change_24h_pct", "lte"], ["vMin", "volume_24h_usd", "gte"], ["vMax", "volume_24h_usd", "lte"]];
function lsJson(k, d) { try { const j = JSON.parse(localStorage.getItem(k) || "null"); return j && typeof j === "object" ? j : d; } catch (_) { return d; } }
function lsSave(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
try { state.net = localStorage.getItem("pcn_net") || ""; } catch (_) { state.net = ""; }
state.flt = lsJson("pcn_flt", {});
state.cols = Object.assign({ chg: true, mcap: false, vol: false }, lsJson("pcn_cols", {}));
if (DESK) state.cols = { chg: true, mcap: true, vol: true };
const fltNum = (k) => { const v = parseFloat(String((state.flt || {})[k] ?? "").replace(/,/g, "")); return isFinite(v) ? v : null; };
const fltCount = () => FLT_MAP.filter((m) => fltNum(m[0]) !== null).length;
function applyFlt(q) {
  for (const [k, col, op] of FLT_MAP) { const v = fltNum(k); if (v !== null) q = q[op](col, v); }
  if (state.net) q = q.contains("networks", [state.net]);
  return q;
}
function mkLayout() {
  const lin = $("#lin"), h = $("#lhdr");
  if (!lin || !h) return;
  const c = state.cols, ex = (c.mcap ? 1 : 0) + (c.vol ? 1 : 0);
  if (DESK) {
    lin.classList.add("dk");
    h.classList.add("dkh");
    h.innerHTML = '<span class="h-rk">#</span><span class="h-nm">Name</span><span class="hc p">Price</span><span class="hc c">1h %</span><span class="hc c">24h %</span><span class="hc c">7d %</span><span class="hc m">Market cap</span><span class="hc m">Volume (24h)</span><span class="hc s">Circulating supply</span><span class="hc k">Last 7 days</span>';
    const b0 = $("#fltBadge"), n0 = fltCount();
    if (b0) { b0.hidden = !n0; b0.textContent = n0; }
    return;
  }
  lin.classList.toggle("xw", ex > 0);
  lin.style.minWidth = (ex ? 44 + 22 + 8 + 32 + 8 + 72 + 92 + (c.chg ? 66 : 0) + ex * 74 + 6 + 56 : 368) + "px";
  h.innerHTML = "<span>#</span><span>Name</span>" + (c.mcap ? '<span class="hc m">Market cap</span>' : "") + '<span class="hc p">Price</span>' + (c.chg ? '<span class="hc c">24h %</span>' : "") + (c.vol ? '<span class="hc m">Volume (24h)</span>' : "");
  const b = $("#fltBadge"), n = fltCount();
  if (b) { b.hidden = !n; b.textContent = n; }
}
function mkSheet(title, bodyHtml, footHtml) {
  let el = document.getElementById("mkSh");
  if (el) el.remove();
  el = document.createElement("div");
  el.id = "mkSh";
  el.innerHTML = `<div class="mk-sc" data-mx></div><div class="mk-sh" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="mk-h"><b>${esc(title)}</b><button type="button" class="mk-x" data-mx aria-label="Close">×</button></div><div class="mk-body">${bodyHtml}</div><div class="mk-ft">${footHtml}</div></div>`;
  document.body.appendChild(el);
  const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 220); };
  el.addEventListener("click", (e) => { if (e.target.closest("[data-mx]")) close(); });
  requestAnimationFrame(() => el.classList.add("on"));
  return { el, close };
}
function mkTools() {
  if (!document.getElementById("mkCss")) {
    const st = document.createElement("style");
    st.id = "mkCss";
    st.textContent = `#lwrap{overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}#lwrap::-webkit-scrollbar{display:none}#lin.xw .px{min-width:84px}
.lhd .hc{flex:none;margin:0 0 0 8px!important;text-align:right!important;white-space:nowrap}.lhd .hc.p{min-width:70px}.lhd .hc.c{min-width:58px}.lhd .hc.m{min-width:66px}.lhd{padding-right:6px!important}#lin.xw .lhd .hc.p{min-width:84px}
.cw .xc{flex:none;min-width:66px;text-align:right;font-size:.85rem;font-weight:600;white-space:nowrap}
.mk-ts{position:relative;display:flex;align-items:center;border-bottom:1px solid var(--line);margin:4px 0 10px}.mk-tsc{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;flex:1;min-width:0}.mk-tsc::-webkit-scrollbar{display:none}
.mk-tsc button{flex:none;border:0;background:none;color:var(--muted);font:inherit;font-weight:700;font-size:1.02rem;padding:12px 14px;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-1px;white-space:nowrap}.mk-tsc button.on{color:var(--ink);border-bottom-color:var(--green)}
.mk-tsn[hidden]{display:none}.mk-tsp{margin:0 4px 0 0}.mk-tsn{flex:none;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-size:1.2rem;line-height:1;cursor:pointer;margin:0 0 0 4px}
.mk-net{display:flex;align-items:center;gap:4px;margin:6px 0 0}.mk-nsc{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch;flex:1;min-width:0}.mk-nsc::-webkit-scrollbar{display:none}
.mk-nc{flex:none;display:inline-flex;align-items:center;gap:8px;font:inherit;font-weight:700;font-size:.95rem;padding:9px 13px;border:0;border-radius:12px;background:none;color:inherit;cursor:pointer;white-space:nowrap}.mk-nc.on{background:rgba(18,161,80,.16);color:#14b866}.mk-nc img,.mk-nc svg{flex:none;width:22px;height:22px;border-radius:50%}
.mk-na{flex:none;width:34px;height:34px;border-radius:50%;border:1px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-size:1.2rem;line-height:1;cursor:pointer}.mk-na[hidden]{display:none}
.mk-tnote{margin:-2px 2px 8px;font-size:.82rem;color:var(--muted)}
.mk-tools{display:flex;gap:8px;margin:6px 0 10px}.mk-tools button{flex:1;display:flex;align-items:center;justify-content:center;gap:8px;font:inherit;font-weight:700;font-size:.92rem;padding:11px 10px;border:0;border-radius:12px;background:rgba(127,127,127,.14);color:inherit;cursor:pointer}
.mk-b{background:var(--green);color:#fff;border-radius:99px;font-size:.72rem;min-width:18px;height:18px;line-height:18px;text-align:center;padding:0 5px}
#mkSh{position:fixed;inset:0;z-index:10001;visibility:hidden}#mkSh.on{visibility:visible}
.mk-sc{position:absolute;inset:0;background:rgba(0,0,0,.5);opacity:0;transition:opacity .2s}#mkSh.on .mk-sc{opacity:1}
.mk-sh{position:absolute;left:0;right:0;bottom:0;max-width:560px;margin:0 auto;max-height:90vh;display:flex;flex-direction:column;background:#fff;color:#10201a;border-radius:20px 20px 0 0;transform:translateY(100%);transition:transform .22s}#mkSh.on .mk-sh{transform:none}
html.dk .mk-sh{background:#16201a;color:#e9f1ec}
.mk-h{display:flex;align-items:center;justify-content:space-between;padding:16px 18px 8px}.mk-h b{font-size:1.15rem}.mk-x{border:0;background:rgba(127,127,127,.15);color:inherit;width:32px;height:32px;border-radius:50%;font-size:18px;cursor:pointer}
.mk-body{overflow-y:auto;padding:4px 18px 12px}.mk-body label.f{display:block;font-size:.9rem;opacity:.7;margin:14px 0 6px}
.mk-rg{display:flex;align-items:center;gap:8px}.mk-rg input{flex:1;min-width:0;font:inherit;font-size:16px;padding:12px;border-radius:12px;border:1px solid rgba(127,127,127,.35);background:rgba(127,127,127,.08);color:inherit}.mk-rg i{font-style:normal;opacity:.5}
.mk-note{font-size:.8rem;opacity:.6;margin:14px 0 0}
.mk-ft{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 18px calc(14px + env(safe-area-inset-bottom));border-top:1px solid rgba(127,127,127,.2)}
.mk-ft .rs{border:0;background:none;color:var(--green);font:inherit;font-weight:700;cursor:pointer;padding:10px 4px}.mk-ft .ap{border:0;background:var(--green);color:#fff;font:inherit;font-weight:700;padding:12px 28px;border-radius:12px;cursor:pointer}
.mk-row{display:flex;align-items:center;justify-content:space-between;padding:14px 0;border-bottom:1px solid rgba(127,127,127,.18);font-weight:600}.mk-row:last-child{border-bottom:0}
.mk-sw{width:46px;height:26px;border-radius:99px;border:0;background:rgba(127,127,127,.35);position:relative;cursor:pointer;flex:none}.mk-sw::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s}.mk-sw[aria-checked="true"]{background:var(--green)}.mk-sw[aria-checked="true"]::after{transform:translateX(20px)}.mk-sw:disabled{opacity:.5}`;
    document.head.appendChild(st);
  }
  mkLayout();
  const fb = $("#fltBtn"), cb = $("#colBtn");
  netRender();
  const nt0 = document.querySelector(".mk-net");
  if (nt0) nt0.style.display = "none";
  if (state.netOk === undefined) {
    state.netOk = false;
    sb.from("coins").select("id").not("networks", "is", null).limit(1).then((r) => { state.netOk = !!(r && !r.error && r.data && r.data.length); syncTabs(); }, () => {});
  } else syncTabs();
  if (fb) fb.onclick = openFilters;
  if (cb) cb.onclick = openColumns;
}
function netIcon(k, u) {
  if (k === "") return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3z"/></svg>';
  return u ? `<img src="${esc(u)}" alt="" width="22" height="22" loading="lazy">` : "";
}
function netArrows() {
  const sc = $("#mkNsc"), pv = $("#netPrev"), nx = $("#netNext");
  if (!sc || !pv || !nx) return;
  pv.hidden = sc.scrollLeft < 8;
  nx.hidden = sc.scrollLeft + sc.clientWidth >= sc.scrollWidth - 8;
}
function netRender() {
  const box = $("#mkNet");
  if (!box) return;
  if (!state.netList) {
    state.netList = [];
    sb.from("network_logos").select("net,name,url").order("sort", { ascending: true }).order("n", { ascending: false }).limit(80).then((r) => {
      state.netList = ((r && r.data) || []).filter((x) => x.net && x.url);
      if (state.net && !state.netList.some((x) => x.net === state.net)) {
        state.net = "";
        try { localStorage.removeItem("pcn_net"); } catch (_) {}
        if (state.tab === "all" && $("#list")) loadCoins(true);
      }
      netRender();
    }, () => {});
  }
  const keep = $("#mkNsc") ? $("#mkNsc").scrollLeft : 0;
  box.innerHTML = '<button type="button" class="mk-na" id="netPrev" aria-label="Previous networks" hidden>‹</button><div class="mk-nsc" id="mkNsc" role="radiogroup" aria-label="Networks">' +
    [{ net: "", name: "All Networks", url: "" }].concat(state.netList || []).map((x) => `<button type="button" class="mk-nc${state.net === x.net ? " on" : ""}" role="radio" aria-checked="${state.net === x.net}" data-n="${esc(x.net)}">${netIcon(x.net, x.url)}${esc(x.name || x.net)}</button>`).join("") +
    '</div><button type="button" class="mk-na" id="netNext" aria-label="More networks">›</button>';
  const sc = $("#mkNsc");
  sc.scrollLeft = keep;
  sc.addEventListener("scroll", netArrows, { passive: true });
  $("#netPrev").onclick = () => sc.scrollBy({ left: -sc.clientWidth * 0.7, behavior: "smooth" });
  $("#netNext").onclick = () => sc.scrollBy({ left: sc.clientWidth * 0.7, behavior: "smooth" });
  sc.addEventListener("click", (e) => {
    const b = e.target.closest("[data-n]");
    if (!b) return;
    state.net = b.dataset.n;
    try { localStorage.setItem("pcn_net", state.net); } catch (_) {}
    state.tab = "all";
    syncTabs();
    netRender();
    loadCoins(true);
  });
  netArrows();
  const on = sc.querySelector(".on");
  if (on && !keep && state.net) on.scrollIntoView({ block: "nearest", inline: "center" });
}
function openFilters() {
  const v = (k) => { const n = fltNum(k); return n === null ? "" : n; };
  const rg = (label, a, b, unit) => `<label class="f">${label}</label><div class="mk-rg"><input data-k="${a}" inputmode="decimal" placeholder="Min" value="${v(a)}" aria-label="${label} minimum"><i>${unit}</i><span>-</span><input data-k="${b}" inputmode="decimal" placeholder="Max" value="${v(b)}" aria-label="${label} maximum"><i>${unit}</i></div>`;
  const { el, close } = mkSheet("Filters", rg("Market cap", "mcMin", "mcMax", "$") + rg("Price change (24h)", "chMin", "chMax", "%") + rg("Volume (24h)", "vMin", "vMax", "$") + '<p class="mk-note">Filters work on the All coins list. Amounts are in US dollars.</p>', '<button type="button" class="rs">Reset</button><button type="button" class="ap">Apply</button>');
  const run = (clear) => {
    const f = {};
    el.querySelectorAll("input[data-k]").forEach((i) => { if (!clear && i.value.trim() !== "") f[i.dataset.k] = i.value.trim(); });
    state.flt = f;
    lsSave("pcn_flt", f);
    close();
    state.tab = "all";
    syncTabs();
    mkLayout();
    loadCoins(true);
  };
  el.querySelector(".rs").onclick = () => run(true);
  el.querySelector(".ap").onclick = () => run(false);
}
function openColumns() {
  const rows = [["Price", "price"], ["24h %", "chg"], ["Market cap", "mcap"], ["Volume (24h)", "vol"]];
  const body = rows.map(([t, k]) => `<div class="mk-row"><span>${t}</span><button type="button" class="mk-sw" data-c="${k}" role="switch" aria-checked="${k === "price" ? "true" : !!state.cols[k]}" ${k === "price" ? "disabled" : ""} aria-label="${t}"></button></div>`).join("");
  const { el, close } = mkSheet("Columns", body, '<button type="button" class="rs">Reset</button><button type="button" class="ap">Done</button>');
  const redraw = () => {
    lsSave("pcn_cols", state.cols);
    mkLayout();
    const l = $("#list");
    if (l && state.coins.length) l.innerHTML = rowsHtml(state.coins);
    el.querySelectorAll("[data-c]").forEach((b) => { if (b.dataset.c !== "price") b.setAttribute("aria-checked", String(!!state.cols[b.dataset.c])); });
  };
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-c]");
    if (!b || b.disabled) return;
    state.cols[b.dataset.c] = !state.cols[b.dataset.c];
    redraw();
  });
  el.querySelector(".rs").onclick = () => { state.cols = { chg: true, mcap: false, vol: false }; redraw(); };
  el.querySelector(".ap").onclick = close;
}

// Bitcoin logo drawn as SVG so the white B can turn by itself when the price ticks (like CoinMarketCap)
const btcLogo = (cls) => `<svg class="${cls}" viewBox="0 0 64 64" width="32" height="32" role="img" aria-label="Bitcoin" style="display:block"><circle cx="32" cy="32" r="32" fill="#f7931a"/><g class="btcb"><path fill="#fff" d="M46.103,27.444c0.637-4.258-2.605-6.547-7.038-8.074l1.438-5.768l-3.511-0.875l-1.4,5.616c-0.923-0.23-1.871-0.447-2.813-0.662l1.41-5.653l-3.509-0.875l-1.439,5.766c-0.764-0.174-1.514-0.346-2.242-0.527l0.004-0.018l-4.842-1.209l-0.934,3.75c0,0,2.605,0.597,2.55,0.634c1.422,0.355,1.679,1.296,1.636,2.042l-1.638,6.571c0.098,0.025,0.225,0.061,0.365,0.117c-0.117-0.029-0.242-0.061-0.371-0.092l-2.296,9.205c-0.174,0.432-0.615,1.08-1.609,0.834c0.035,0.051-2.552-0.637-2.552-0.637l-1.743,4.019l4.569,1.139c0.85,0.213,1.683,0.436,2.503,0.646l-1.453,5.834l3.507,0.875l1.439-5.772c0.958,0.26,1.888,0.5,2.798,0.726l-1.434,5.745l3.511,0.875l1.453-5.823c5.987,1.133,10.489,0.676,12.384-4.739c1.527-4.36-0.076-6.875-3.226-8.515C42.819,32.676,45.526,31.746,46.103,27.444L46.103,27.444z M38.079,38.696c-1.085,4.36-8.426,2.003-10.806,1.412l1.928-7.729C31.581,32.972,39.211,34.147,38.079,38.696z M39.164,27.381c-0.99,3.966-7.1,1.951-9.082,1.457l1.748-7.01C33.812,22.322,40.176,23.254,39.164,27.381z"/></g></svg>`;

// Extra cells for the wide (desktop) table: 1h, 7d, circulating supply and a 7-day mini chart.
// 1h and 7d come from CoinGecko for the top 250 coins; other coins use the saved 7-day price line (close, not exact).
function dxCells(c) {
  const sp = Array.isArray(c.sparkline) ? c.sparkline.map(Number).filter((v) => isFinite(v) && v > 0) : [];
  const ok = sp.length >= 20; // saved line is 42 points: one every 4 hours over 7 days
  const hourly = sp.length >= 100;
  const pc = (a, b) => (ok && a > 0 ? chg(((b / a) - 1) * 100) : { t: "–", c: "" });
  // real CoinGecko numbers when we have them (top 250 coins), otherwise the estimate from the price line
  const d1 = c.change_1h_pct != null ? chg(c.change_1h_pct) : hourly ? pc(sp[sp.length - 2], sp[sp.length - 1]) : { t: "–", c: "" };
  const d7 = c.change_7d_pct != null ? chg(c.change_7d_pct) : pc(sp[0], sp[sp.length - 1]);
  let svg = "";
  if (ok) {
    const W = 120, H = 36, mn = Math.min(...sp), mx = Math.max(...sp), rg = mx - mn || 1;
    const step = Math.max(1, Math.floor(sp.length / 60));
    const pts = [];
    for (let i = 0; i < sp.length; i += step) pts.push((i / (sp.length - 1) * W).toFixed(1) + "," + (H - 3 - ((sp[i] - mn) / rg) * (H - 6)).toFixed(1));
    pts.push(W + "," + (H - 3 - ((sp[sp.length - 1] - mn) / rg) * (H - 6)).toFixed(1));
    svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(" ")}" fill="none" stroke="${sp[sp.length - 1] >= sp[0] ? "#16a34a" : "#dc2626"}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  const sup = Number(c.circulating_supply) > 0 ? fmtBig(c.circulating_supply, "") + " " + esc(String(c.symbol).toUpperCase()) : "–";
  return `<span class="dx d1 ${d1.c}">${chgTxt(d1)}</span><span class="dx d7 ${d7.c}">${chgTxt(d7)}</span><span class="dx dsup">${sup}</span><span class="dx dspk">${svg}</span>`;
}

let bybitSet = null;
async function loadBybitSet() {
  if (bybitSet) return bybitSet;
  try { const j = JSON.parse(localStorage.getItem("pcn_bybit") || "null"); if (j && Date.now() - j.t < 864e5 && j.s.length > 50) return (bybitSet = new Set(j.s)); } catch (_) {}
  const BU = "https://api.bybit.com/v5/market/instruments-info?category=spot&limit=1000";
  let j = await klGet(BU, 6000);
  if (!(j && j.result && j.result.list)) {   // some networks block Bybit: ask our own server to fetch it
    try { const r = await fetch(SUPABASE_URL + "/functions/v1/pcn-ex?u=" + encodeURIComponent(BU), { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + SUPABASE_KEY } }); if (r.ok) j = await r.json(); } catch (_) {}
  }
  const l = j && j.result && j.result.list;
  if (!l || l.length < 50) return null;
  const s = [...new Set(l.filter((x) => x.quoteCoin === "USDT" && x.status === "Trading").map((x) => String(x.baseCoin).toUpperCase()))];
  try { localStorage.setItem("pcn_bybit", JSON.stringify({ t: Date.now(), s })); } catch (_) {}
  return (bybitSet = new Set(s));
}
function paintBuy() {
  if (!bybitSet) return;
  document.querySelectorAll("#list .coin:not([data-bz])").forEach((b) => {
    b.dataset.bz = "1";
    const sym = ((b.querySelector(".meta b") || {}).textContent || "").toUpperCase(), rk = parseInt((b.querySelector(".rk") || {}).textContent, 10), px = b.querySelector(".px");
    if (!sym || !px) return;
    const ok = px.textContent.length <= 10 && rk && rk <= 500 && bybitSet.has(sym) && !/Tokenized/.test((b.querySelector(".meta span") || {}).textContent || "");
    const s = document.createElement("span"); s.className = ok ? "buy" : "buy off"; s.textContent = "Buy";
    if (ok) { s.dataset.buy = "1"; s.setAttribute("role", "link"); } else s.setAttribute("aria-hidden", "true");
    px.parentNode.insertBefore(s, px);
  });
}
function coinRow(c) {
  const d = chg(c.change_24h_pct);
  const sym = esc(c.symbol.toUpperCase());
  const on = state.watch.has(c.id);
  return `<div class="cw"><button class="star${on ? " on" : ""}" type="button" data-star="${esc(c.id)}" aria-label="${on ? "Remove from watchlist" : "Add to watchlist"}" aria-pressed="${on}">${on ? "★" : "☆"}</button><button class="coin" type="button" data-id="${esc(c.id)}">
    <span class="rk">${c.market_cap_rank != null ? c.market_cap_rank : ""}</span>
    ${c.id === "bitcoin" ? btcLogo("logo") : `<img class="logo" src="${esc(c.image_url || "")}" alt="" loading="lazy" width="32" height="32">`}
    <div class="meta"><b>${sym}</b><span>${state.cols.mcap ? esc(c.name) : c.market_cap_usd ? mnyBig(c.market_cap_usd) : esc(c.name)}${c.kind === "tokenized" || STOCK_RE.test(c.name) ? " · Tokenized" : ""}</span></div>
    ${state.cols.mcap ? `<span class="xc xm">${c.market_cap_usd ? mnyBig(c.market_cap_usd) : "–"}</span>` : ""}
    <div class="px"><b>${mainPx(c)}</b></div>
    ${state.cols.chg ? `<span class="chg ${d.c}">${chgTxt(d)}</span>` : ""}
    ${state.cols.vol ? `<span class="xc xv">${c.volume_24h_usd ? mnyBig(c.volume_24h_usd) : "–"}</span>` : ""}
    ${DESK ? dxCells(c) : ""}
  </button></div>`;
}

function renderPager() {
  const el = $("#pager");
  if (!el) return;
  const pages = Math.ceil((state.total || 0) / PAGE);
  if (state.tab === "watch" || pages < 2) {
    el.innerHTML = "";
    return;
  }
  const cur = state.pg;
  const set = new Set([0, pages - 1, cur - 1, cur, cur + 1]);
  if (cur < 2) { set.add(1); set.add(2); }
  if (cur > pages - 3) { set.add(pages - 2); set.add(pages - 3); }
  const list = [...set].filter((n) => n >= 0 && n < pages).sort((a, b) => a - b);
  const bs = "min-width:40px;height:40px;padding:0 8px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-weight:700;cursor:pointer";
  const on = "min-width:40px;height:40px;padding:0 8px;border-radius:12px;border:1px solid var(--green);background:var(--green);color:#fff;font:inherit;font-weight:700";
  let out = `<button type="button" data-pg="${cur - 1}" ${cur === 0 ? "disabled" : ""} aria-label="Previous page" style="${bs};${cur === 0 ? "opacity:.4" : ""}">‹</button>`;
  let prev = -1;
  for (const n of list) {
    if (prev >= 0 && n - prev > 1) out += `<span style="align-self:center;color:var(--muted)">…</span>`;
    out += n === cur ? `<button type="button" aria-current="page" style="${on}">${n + 1}</button>` : `<button type="button" data-pg="${n}" aria-label="Page ${n + 1}" style="${bs}">${n + 1}</button>`;
    prev = n;
  }
  out += `<button type="button" data-pg="${cur + 1}" ${cur >= pages - 1 ? "disabled" : ""} aria-label="Next page" style="${bs};${cur >= pages - 1 ? "opacity:.4" : ""}">›</button>`;
  el.innerHTML = `<div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:16px 0 6px">${out}</div><p style="text-align:center;color:var(--muted);font-size:.8rem;margin:0 0 8px">Page ${cur + 1} of ${pages}</p>`;
}

/* ---------- search also finds our tools and pages ---------- */
const TOOLS = [
  ["📉", "Top gainers and losers", "Biggest price moves in the last 24 hours", "movers", "top loser losers gainer gainers mover movers pump dump biggest drop rise falling rising winners worst best performers"],
  ["😨", "Fear & Greed index", "Is the market scared or greedy today?", "fear-greed", "fear greed green greedy index sentiment mood scared fear and greed"],
  ["💵", "USDT to Naira P2P rate", "Dollar rate in Naira from Bybit, OKX, Bitget and MEXC", "p2p", "p2p naira dollar rate usdt black market parallel buy sell naira exchange rate"],
  ["📊", "Market chart", "Total market cap, Bitcoin dominance and Fear & Greed over time", "market-chart", "market cap chart total dominance bitcoin dominance history graph"],
  ["🗺️", "Heatmap", "See which coins are up and down at a glance", "heatmap", "heatmap heat map colours overview"],
  ["📰", "Crypto news", "Latest crypto headlines", "news", "news headlines latest articles updates"],
  ["📝", "Market summary", "Today's market in plain words", "pulse", "market summary today pulse overview report daily brief"],
  ["🔁", "Crypto converter", "Convert coins to Naira, dollars and more", "converter", "converter convert calculator exchange naira dollar"],
  ["⚖️", "Compare coins", "Put up to four coins side by side", "compare", "compare comparison versus vs side by side"],
  ["🧮", "Profit calculator", "Work out your profit or loss on a trade", "profit-calculator", "profit loss calculator pnl gain trade roi"],
  ["⛽", "Ethereum gas fees", "What it costs to send Ether or USDT right now", "gas", "gas fees ethereum gwei transaction cost eth fee"],
  ["₿", "Bitcoin network", "Bitcoin fees, mempool and blocks", "network", "bitcoin network fees mempool blocks sat difficulty halving transaction fee confirm"],
  ["🪙", "Stablecoin health", "Are stablecoins holding their $1 price?", "stablecoins", "stablecoin stablecoins usdt usdc depeg peg dollar stable health"],
  ["🏦", "Exchanges compared", "Prices and volume across exchanges", "exchanges", "exchanges exchange binance bybit okx coinbase kucoin compare volume where to buy cheapest"],
  ["🏢", "Crypto treasuries", "Companies holding Bitcoin and other coins", "treasuries", "treasuries treasury companies holding bitcoin strategy microstrategy mstr metaplanet"],
  ["🛡️", "Coin risk check", "Check a coin before you buy", "coin-risk", "risk check scam safe rug pull legit safety"],
  ["🔎", "Track any token", "Paste a contract address to track a token", "track-token", "track token contract address dexscreener pump meme shib pepe custom"],
  ["🎯", "Daily price contest", "Predict the price and win", "predict", "contest predict prediction win game prize daily"],
  ["🕯️", "Learn: candlesticks", "How to read a price chart", "learn-candlesticks", "learn candlestick candlesticks chart read guide beginner"],
  ["📚", "Learn: market cap", "What market cap really means", "learn-market-cap", "learn market cap capitalisation guide beginner explain"],
  ["⚠️", "Learn: avoid scams", "How to spot crypto scams", "learn-scams", "learn scam scams avoid fraud safety ponzi guide"],
  ["💡", "Learn: stablecoins", "What a stablecoin is", "learn-stablecoins", "learn stablecoin stablecoins usdt usdc guide beginner explain"],
  ["🔌", "Free price API", "Crypto price API for developers", "api", "api developer developers free key data json"],
];
function toolsHtml(term) {
  const t = String(term || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
  if (t.length < 2) return "";
  const words = t.split(/\s+/).filter((w) => w.length > 1);
  const hits = TOOLS.map((x) => {
    const hay = (x[1] + " " + x[4]).toLowerCase();
    let sc = 0;
    if (hay.includes(t)) sc += 10;
    for (const w of words) {
      if (hay.split(/\s+/).some((k) => k === w)) sc += 4;
      else if (hay.split(/\s+/).some((k) => k.startsWith(w) && w.length >= 3)) sc += 3;
      else if (hay.includes(w) && w.length >= 4) sc += 1;
    }
    return [sc, x];
  }).filter((h) => h[0] >= 3).sort((a, b) => b[0] - a[0]).slice(0, 4);
  if (!hits.length) return "";
  return `<div style="margin:6px 0 14px"><p style="margin:0 0 6px;font-size:.78rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)">Pages and tools</p>${hits.map((h) => `<a href="${h[1][3]}" style="display:flex;align-items:center;gap:12px;padding:11px 12px;margin-bottom:6px;border:1px solid var(--line);border-radius:14px;background:var(--surface);color:var(--ink);text-decoration:none"><span style="font-size:22px;width:30px;text-align:center">${h[1][0]}</span><span style="min-width:0"><b style="display:block">${esc(h[1][1])}</b><small style="color:var(--muted)">${esc(h[1][2])}</small></span></a>`).join("")}</div>`;
}

/* ---------- smarter search: exact symbol and name first, then prefixes, then the rest by market-cap rank ---------- */
const normS = (x) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function scoreCoin(c, t, fuzzy) {
  const sym = normS(c.symbol), name = normS(c.name), id = normS(c.id);
  let sc = 0;
  if (sym === t) sc = 100;
  else if (name === t || id === t) sc = 96;
  else if (name.startsWith(t)) sc = 80;
  else if (sym.startsWith(t)) sc = 76;
  else if (String(c.name || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(t))) sc = 60;
  else if (name.includes(t) || sym.includes(t)) sc = 40;
  else if (fuzzy) {
    const d = Math.min(lev(t, name.slice(0, t.length + 1)), lev(t, sym));
    if (d <= Math.max(1, Math.floor(t.length / 3))) sc = 30 - d;
  }
  if (!sc) return 0;
  if (c.kind === "tokenized") sc -= 25;
  const r = Number(c.market_cap_rank);
  return sc * 1000 - (r > 0 ? Math.min(r, 999) : 999);
}
async function smartRank(rows, term) {
  const t = normS(term);
  if (!t) return rows;
  let pool = rows;
  let fuzzy = false;
  if (!pool.some((c) => scoreCoin(c, t, false))) {
    fuzzy = true;
    const head = term.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2);
    if (head.length >= 2) {
      const { data } = await sb.from("coins").select(COLS).or(`name.ilike.${head}%,symbol.ilike.${head}%`).order("market_cap_rank", { ascending: true, nullsFirst: false }).range(0, 399);
      pool = data || [];
    }
  }
  return pool.map((c) => [scoreCoin(c, t, fuzzy), c]).filter((x) => x[0] > 0).sort((a, b) => b[0] - a[0]).map((x) => x[1]).slice(0, PAGE);
}

// Used by the full-screen search (search.js) so it ranks and suggests exactly like the main list
window.PCN_SMART = {
  async search(raw) {
    const term = String(raw || "").replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim();
    if (!term) return { coins: [], tools: "" };
    const { data, error } = await sb.from("coins").select(COLS).or(`name.ilike.%${term}%,symbol.ilike.%${term}%`).order("market_cap_rank", { ascending: true, nullsFirst: false }).range(0, 299);
    if (error) throw error;
    const coins = (await smartRank(data || [], term)).slice(0, 30);
    const exact = coins[0] && scoreCoin(coins[0], normS(term), false) >= 90000;
    return { coins, tools: exact ? "" : toolsHtml(term) };
  },
};

async function loadCoins(reset, pg) {
  const list = $("#list");
  if (!list) return;
  const id = ++state.req;
  if (reset) {
    state.page = pg || 0;
    state.coins = [];
    list.innerHTML = skeleton();
    $("#moreBtn").hidden = true;
    if ($("#pager")) $("#pager").innerHTML = "";
  }
  if (state.tab === "watch") {
    if ($("#toolBox")) $("#toolBox").innerHTML = "";
    $("#moreBtn").hidden = true;
    if (!state.user) {
      await paintWatchSuggest(list, id);
      return;
    }
    await loadWatch();
    if (id !== state.req || !$("#list")) return;
    if (!state.watch.size) {
      await paintWatchSuggest(list, id);
      return;
    }
    const { data: wd, error: we } = await sb.from("coins").select(COLS).in("id", [...state.watch]).order("market_cap_rank", { ascending: true, nullsFirst: false });
    if (id !== state.req || !$("#list")) return;
    if (we) {
      list.innerHTML = emptyBox("Could not load your watchlist", "Check your connection and try again.");
      return;
    }
    for (const c of wd) state.coinMap.set(c.id, c);
    state.coins = wd;
    list.innerHTML = rowsHtml(wd);
    return;
  }
  const termTab = state.q.replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim();
  if (!termTab && state.tab !== "all") {
    if ($("#toolBox")) $("#toolBox").innerHTML = "";
    setStaleNote("");
    $("#moreBtn").hidden = true;
    if (state.tab === "rwa") {
      const r = await rwaHtml();
      if (id !== state.req || !$("#list")) return;
      await loadWatch();
      if (id !== state.req || !$("#list")) return;
      state.coins = r.rows;
      list.innerHTML = r.html || emptyBox("Could not load this list", "Check your connection and try again.");
      if (fi) { fi.value = window.__rwaQ || ""; const run = () => { const q = fi.value.trim().toLowerCase(); window.__rwaQ = q; list.querySelectorAll(".catrow, .cw").forEach((r) => { r.style.display = !q || r.textContent.toLowerCase().includes(q) ? "" : "none"; }); }; fi.addEventListener("input", run); run(); }
      list.querySelectorAll("[data-rsub]").forEach((b) => b.addEventListener("click", () => { rwaSub = b.dataset.rsub; state.req++; loadCoins(true); }));
      const pg = $("#pager"); if (pg) pg.innerHTML = "";
      return;
    }
    if (state.tab === "cat") {
      const html = await catRowsHtml();
      if (id !== state.req || !$("#list")) return;
      list.innerHTML = html || emptyBox("Categories are not ready yet", "Check back soon.");
      const pg = $("#pager"); if (pg) pg.innerHTML = "";
      return;
    }
    const { data: td, error: te } = await tabQuery(state.tab);
    if (id !== state.req || !$("#list")) return;
    if (te) { list.innerHTML = state.tab === "new" ? emptyBox("No new coins yet", "New coins will show here when they are added.") : emptyBox("Could not load this list", "Check your connection and try again."); return; }
    for (const c of td) state.coinMap.set(c.id, c);
    state.coins = td;
    await loadWatch();
    if (id !== state.req || !$("#list")) return;
    state.pg = 0; state.page = 1; state.total = td.length;
    list.innerHTML = td.length ? rowsHtml(td) : emptyBox("Nothing here yet", "Check back in a few minutes.");
    renderPager();
    return;
  }
  const plainFirstPage = reset && !state.page && !state.q.replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim() && !fltCount() && !state.net;
  let shownFromCache = false;
  if (plainFirstPage) {
    const cached = readCoinCache();
    if (cached) {
      for (const c of cached.rows) state.coinMap.set(c.id, c);
      state.coins = cached.rows.slice();
      list.innerHTML = rowsHtml(state.coins);
      shownFromCache = true;
      setStaleNote(navigator.onLine === false ? `You're offline. Showing prices saved ${ageText(cached.t)}.` : `Showing saved prices from ${ageText(cached.t)}. Updating…`);
      state.coins = [];
    } else setStaleNote("");
  } else if (reset) setStaleNote("");
  const termNow = state.q.replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim();
  const tbx = $("#toolBox");
  if (tbx) tbx.innerHTML = "";
  const from = termNow ? 0 : state.page * PAGE;
  let q = sb.from("coins").select(COLS, { count: "exact" }).order("market_cap_rank", { ascending: true, nullsFirst: false }).range(from, termNow ? 299 : from + PAGE - 1);
  const term = state.q.replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim();
  if (term) q = q.or(`name.ilike.%${term}%,symbol.ilike.%${term}%`);
  else {
    // Hide tokenized funds and similar products from the main list (they still show when searched).
    q = q.or("kind.is.null,kind.neq.tokenized");
    q = applyFlt(q);
    for (const w of HIDE_NAMES) q = q.not("name", "ilike", `%${w}%`);
    for (const sy of HIDE_SYMBOLS) q = q.not("symbol", "ilike", sy);
  }
  let { data, error, count } = await q;
  if (id !== state.req || !$("#list")) return;
  if (error) {
    if (shownFromCache) {
      const cc = readCoinCache();
      state.coins = cc ? cc.rows.slice() : [];
      setStaleNote(`Couldn't update. Showing prices saved ${cc ? ageText(cc.t) : "earlier"}.`);
      return;
    }
    list.innerHTML = emptyBox("Could not load prices", "Check your connection and try again.");
    return;
  }
  if (term) {
    data = await smartRank(data, term);
    if (id !== state.req || !$("#list")) return;
    count = data.length;
    const exact = data[0] && scoreCoin(data[0], normS(term), false) >= 90000;
    const tb2 = $("#toolBox");
    if (tb2) tb2.innerHTML = exact ? "" : toolsHtml(term);
  }
  if (plainFirstPage) {
    setStaleNote("");
    saveCoinCache(data);
  }
  for (const c of data) {
    state.coinMap.set(c.id, c);
    state.coins.push(c);
  }
  await loadWatch();
  if (id !== state.req || !$("#list")) return;
  state.more = false;
  state.pg = state.page;
  state.total = typeof count === "number" ? count : data.length;
  state.page += 1;
  list.innerHTML = state.coins.length
    ? rowsHtml(state.coins)
    : emptyBox("No coins found", term ? `Nothing matches “${term}”. Try another name or symbol.` : state.net ? "No coins found on this network with your filters. Pick All Networks to see everything." : "Prices are still loading. Check back in a few minutes.") + (term ? `<div style="text-align:center;margin:14px 16px 4px"><p class="muted" style="margin:0 0 10px">Can't find it? Paste its contract address or link and we'll look it up.</p><a href="track-token" style="display:inline-block;background:#16a34a;color:#fff;font-weight:700;text-decoration:none;padding:13px 22px;border-radius:12px;font-size:1rem">Track any token &rarr;</a></div>` : "");
  $("#moreBtn").hidden = true;
  renderPager();
  if (state.restoreY != null) {
    const y = state.restoreY;
    state.restoreY = null;
    requestAnimationFrame(() => window.scrollTo(0, y));
  }
}


/* ---------- live prices: browser connects to public exchange streams (Binance, with Bybit as backup) ---------- */
const NOLIVE = new Set(["USDT", "USDC", "DAI", "USDE", "USDS", "FDUSD", "TUSD", "USDD", "USD1", "PYUSD", "BUSD", "USDG", "RLUSD", "USDF", "USDU", "USDX", "USDP", "GUSD", "FRAX"]);
const Live = (() => {
  const MAXSUB = 60;
  const vis = new Set(); // coin ids on screen
  const lastOk = new Map(); // SYM -> last accepted price
  let pageCoin = null; // coin shown on a coin page
  let syncT = null, io = null, idleAt = Date.now(), gotTick = false, seq = 1, started = false, srcTried = false;
  const pend = new Map(); // coin id -> direction, painted in the next animation frame
  const GAP = 3200; // the screen refreshes together every ~3 seconds, measured from CoinMarketCap
  const painted = new Map(); // coin id -> price currently shown
  let raf = 0;

  const css = document.createElement("style");
  css.textContent = `@keyframes lfs{0%{transform:rotate(0) scale(1)}40%{transform:rotate(300deg) scale(1.22)}75%{transform:rotate(600deg) scale(.8)}100%{transform:rotate(720deg) scale(1)}}.btcb{transform-box:fill-box;transform-origin:center}.lf-spin{animation:lfs .6s ease-in-out}@keyframes lfu{0%,55%{color:#16c784}100%{color:inherit}}@keyframes lfd{0%,55%{color:#ea3943}100%{color:inherit}}.lf-u{animation:lfu 1.1s ease-out}.lf-d{animation:lfd 1.1s ease-out}#liveTag{display:none;align-items:center;gap:6px;font-size:.78rem;font-weight:700;color:var(--muted);margin:2px 0 8px}#liveTag.on{display:flex}#liveTag i{width:8px;height:8px;border-radius:50%;background:#12a150;box-shadow:0 0 0 0 rgba(18,161,80,.6);animation:lfp 1.6s infinite}@keyframes lfp{70%{box-shadow:0 0 0 7px rgba(18,161,80,0)}100%{box-shadow:0 0 0 0 rgba(18,161,80,0)}}`;
  document.head.appendChild(css);

  /* Which exchange streams each coin: chosen by the database (live_sources) from the exchanges that really list it. */
  const SRC = new Map(); // coin id -> exchange key
  let srcReady = false, wantCache = null;
  const blocked = new Map(); // exchange key -> time until we stop trying it (network blocks it)
  const isBlocked = (ex) => (blocked.get(ex) || 0) > Date.now();
  async function loadSources() {
    try {
      // One compact answer (a map of coin -> exchange): a plain list is cut off at 1,000 rows by the API.
      let rows = null;
      try {
        const m = await sb.rpc("live_sources_map");
        if (!m.error && m.data && typeof m.data === "object" && !Array.isArray(m.data)) rows = Object.entries(m.data).map(([coin_id, ex]) => ({ coin_id, ex }));
      } catch (_) {}
      if (!rows || !rows.length) {
        const { data, error } = await sb.rpc("live_sources");
        if (error || !Array.isArray(data) || !data.length) throw new Error("no sources");
        rows = data;
      }
      for (const r of rows) SRC.set(r.coin_id, r.ex);
      srcReady = true;
    } catch (_) {
      srcReady = false; // the old rule applies: top 40 coins on Binance
    }
    wantCache = null;
    sync();
  }
  const srcOf = (c) => {
    let ex = SRC.get(c.id);
    if (!ex && !srcReady && Number(c.market_cap_rank) > 0 && Number(c.market_cap_rank) <= 40) ex = "binance";
    if (ex === "binance" && isBlocked("binance")) ex = "bybit"; // Binance blocked on this network: Bybit lists almost the same coins
    return ex || null;
  };
  const eligible = (c) => c && c.symbol && c.kind !== "tokenized" && /^[A-Za-z0-9]{1,12}$/.test(c.symbol) && !(NOLIVE.has(String(c.symbol).toUpperCase()) && !SRC.has(c.id)) && !!srcOf(c);
  const symOf = (c) => String(c.symbol).toUpperCase();
  const saveData = () => !!(navigator.connection && navigator.connection.saveData);
  // exchange key -> Map(SYM -> Set(coin ids)) for what is on screen right now
  const wantAll = () => {
    if (wantCache) return wantCache;
    const m = new Map();
    let n = 0;
    const add = (c) => {
      if (!eligible(c)) return;
      const ex = srcOf(c), s = symOf(c);
      if (!m.has(ex)) m.set(ex, new Map());
      const mm = m.get(ex);
      if (!mm.has(s)) {
        if (n >= MAXSUB) return;
        mm.set(s, new Set());
        n++;
      }
      mm.get(s).add(c.id);
    };
    if (pageCoin) add(pageCoin);
    for (const id of vis) add(state.coinMap.get(id));
    wantCache = m;
    return m;
  };
  const wantSize = () => {
    let n = 0;
    for (const mm of wantAll().values()) n += mm.size;
    return n;
  };
  const tag = (on) => {
    const t = document.getElementById("liveTag");
    if (t) t.classList.toggle("on", !!on);
  };
  const DEBUG = /[?&]live=debug/.test(location.search);
  const exRaw = {}; // debug only: first message seen from each exchange
  const dbg = () => {};
  if (DEBUG)
    setInterval(() => {
      const t = document.getElementById("liveTag");
      if (!t) return;
      t.classList.add("on");
      const parts = [...conns.values()].map((c) => c.ex + (c.open ? " ok " : c.ws ? " wait " : isBlocked(c.ex) ? " blocked " : " off ") + (exTicks[c.ex] || 0) + (!exTicks[c.ex] && exRaw[c.ex] ? " «" + exRaw[c.ex] + "»" : ""));
      t.lastChild.textContent = " " + (parts.length ? parts.join(" | ") : "no connection yet") + " | on screen " + vis.size;
    }, 1000);
  const num = (v) => (v === null || v === undefined || v === "" ? NaN : Number(v));
  const pctOf = (c, o) => (num(o) > 0 ? ((num(c) - num(o)) / num(o)) * 100 : null);
  const chunk = (l, n) => {
    const o = [];
    for (let i = 0; i < l.length; i += n) o.push(l.slice(i, i + n));
    return o;
  };
  // how to talk to each exchange's public price stream
  const EXS = {
    binance: {
      eps: ["wss://stream.binance.com:443/stream", "wss://data-stream.binance.vision/stream"], // port 443 first: mobile networks often block 9443
      sub: (l, on) => [{ method: on ? "SUBSCRIBE" : "UNSUBSCRIBE", params: l.map((s) => s.toLowerCase() + "usdt@miniTicker"), id: seq++ }],
      parse: (m) => {
        const d = m && m.data;
        return d && d.s && d.c ? [String(d.s).replace(/USDT$/, ""), num(d.c), pctOf(d.c, d.o)] : null;
      },
    },
    bybit: {
      eps: ["wss://stream.bybit.com/v5/public/spot"],
      sub: (l, on) => chunk(l, 10).map((g) => ({ op: on ? "subscribe" : "unsubscribe", args: g.map((s) => "tickers." + s + "USDT") })),
      parse: (m) => {
        const d = m && m.data;
        return d && d.symbol && d.lastPrice ? [String(d.symbol).replace(/USDT$/, ""), num(d.lastPrice), isFinite(num(d.price24hPcnt)) ? num(d.price24hPcnt) * 100 : null] : null;
      },
      ping: () => JSON.stringify({ op: "ping" }),
    },
    okx: {
      eps: ["wss://ws.okx.com:8443/ws/v5/public"],
      sub: (l, on) => [{ op: on ? "subscribe" : "unsubscribe", args: l.map((s) => ({ channel: "tickers", instId: s + "-USDT" })) }],
      parse: (m) => {
        const d = m && Array.isArray(m.data) && m.data[0];
        return d && d.instId && d.last ? [String(d.instId).replace(/-USDT$/, ""), num(d.last), pctOf(d.last, d.open24h)] : null;
      },
      ping: () => "ping",
    },
    coinbase: {
      eps: ["wss://ws-feed.exchange.coinbase.com"],
      sub: (l, on) => [{ type: on ? "subscribe" : "unsubscribe", product_ids: l.map((s) => s + "-USD"), channels: ["ticker"] }],
      parse: (m) => (m && m.type === "ticker" && m.price && m.product_id ? [String(m.product_id).replace(/-USD$/, ""), num(m.price), pctOf(m.price, m.open_24h)] : null),
    },
    kraken: {
      eps: ["wss://ws.kraken.com/v2"],
      sub: (l, on) => [{ method: on ? "subscribe" : "unsubscribe", params: { channel: "ticker", symbol: l.map((s) => s + "/USD") } }],
      parse: (m) => {
        const d = m && m.channel === "ticker" && Array.isArray(m.data) && m.data[0];
        return d && d.symbol && d.last ? [String(d.symbol).replace(/\/USD$/, ""), num(d.last), isFinite(num(d.change_pct)) ? num(d.change_pct) : null] : null;
      },
    },
    bitget: {
      eps: ["wss://ws.bitget.com/v2/ws/public"],
      sub: (l, on) => chunk(l, 20).map((g) => ({ op: on ? "subscribe" : "unsubscribe", args: g.map((s) => ({ instType: "SPOT", channel: "ticker", instId: s + "USDT" })) })),
      parse: (m) => {
        const d = m && Array.isArray(m.data) && m.data[0];
        return d && d.instId && d.lastPr ? [String(d.instId).replace(/USDT$/, ""), num(d.lastPr), pctOf(d.lastPr, d.open24h)] : null;
      },
      ping: () => "ping",
    },
    gate: {
      eps: ["wss://api.gateio.ws/ws/v4/"],
      sub: (l, on) => [{ time: Math.floor(Date.now() / 1000), channel: "spot.tickers", event: on ? "subscribe" : "unsubscribe", payload: l.map((s) => s + "_USDT") }],
      parse: (m) => {
        const r = m && m.channel === "spot.tickers" && m.event === "update" && m.result;
        return r && r.currency_pair && r.last ? [String(r.currency_pair).replace(/_USDT$/, ""), num(r.last), isFinite(num(r.change_percentage)) ? num(r.change_percentage) : null] : null;
      },
      ping: () => JSON.stringify({ time: Math.floor(Date.now() / 1000), channel: "spot.ping" }),
    },
    lbank: {
      eps: ["wss://api.lbank.info/ws/V2/", "wss://www.lbkex.net/ws/V2/"],
      sub: (l, on) => l.map((s) => ({ action: on ? "subscribe" : "unsubscribe", subscribe: "tick", pair: s.toLowerCase() + "_usdt" })),
      parse: (m) => {
        const t = m && m.type === "tick" && m.tick;
        return t && m.pair && t.latest ? [String(m.pair).replace(/_usdt$/i, "").toUpperCase(), num(t.latest), isFinite(num(t.change)) ? num(t.change) : null] : null;
      },
    },
    xt: {
      eps: ["wss://stream.xt.com/public"],
      sub: (l, on) => [{ method: on ? "subscribe" : "unsubscribe", params: l.map((x) => "ticker@" + x.toLowerCase() + "_usdt"), id: "pcn" + seq++ }],
      parse: (m) => {
        const d = m && m.topic === "ticker" && m.data;
        return d && d.s && d.c ? [String(d.s).replace(/_usdt$/i, "").toUpperCase(), num(d.c), null] : null;
      },
      ping: () => "ping",
    },
    poloniex: {
      eps: ["wss://ws.poloniex.com/ws/public"],
      sub: (l, on) => chunk(l, 40).map((g) => ({ event: on ? "subscribe" : "unsubscribe", channel: ["ticker"], symbols: g.map((x) => x + "_USDT") })),
      parse: (m) => {
        if (!(m && m.channel === "ticker" && Array.isArray(m.data))) return null;
        const out = [];
        for (const d of m.data) {
          const px = num(d && (d.close !== undefined ? d.close : d.price));
          if (d && d.symbol && px > 0) out.push([String(d.symbol).replace(/_USDT$/i, "").toUpperCase(), px, null]);
        }
        return out.length ? out : null;
      },
      ping: () => JSON.stringify({ event: "ping" }),
    },
  };
  const conns = new Map();
  const conn = (ex) => {
    let c = conns.get(ex);
    if (!c) {
      c = { ex, ws: null, open: false, subbed: new Set(), epi: 0, fails: 0, retry: null, pingT: null };
      conns.set(ex, c);
    }
    return c;
  };
  const anyWs = () => [...conns.values()].some((c) => c.ws);
  function closeConn(c) {
    clearTimeout(c.retry);
    clearInterval(c.pingT);
    const w = c.ws;
    c.ws = null;
    c.open = false;
    c.subbed.clear();
    if (w) {
      w.onclose = w.onerror = w.onmessage = w.onopen = null;
      try {
        w.close();
      } catch (_) {}
    }
  }
  function closeAll() {
    for (const c of conns.values()) closeConn(c);
    gotTick = false;
    tag(false);
  }
  const sendTo = (c, obj) => {
    try {
      if (c.ws && c.ws.readyState === 1) c.ws.send(typeof obj === "string" ? obj : JSON.stringify(obj));
    } catch (_) {}
  };
  function connectConn(c) {
    if (c.ws || document.hidden || saveData() || navigator.onLine === false) return;
    const spec = EXS[c.ex];
    if (!spec || !(wantAll().get(c.ex) || new Map()).size) return;
    let w;
    try {
      w = new WebSocket(spec.eps[c.epi % spec.eps.length]);
    } catch (_) {
      return failConn(c);
    }
    c.ws = w;
    dbg(c.ex, "connecting");
    const guardT = setTimeout(() => {
      if (c.ws === w && !c.open) {
        closeConn(c);
        failConn(c);
      }
    }, 6000);
    w.onopen = () => {
      clearTimeout(guardT);
      c.open = true;
      c.fails = 0;
      dbg(c.ex, "connected");
      if (spec.ping) c.pingT = setInterval(() => sendTo(c, spec.ping()), 20000);
      sync();
    };
    w.onmessage = (e) => {
      let m;
      if (DEBUG && !exRaw[c.ex] && typeof e.data === "string") exRaw[c.ex] = e.data.slice(0, 90);
      try {
        m = JSON.parse(e.data);
      } catch (_) {
        return;
      }
      if (m && m.action === "ping" && m.ping) { // LBank checks that we are still there: answer its ping
        sendTo(c, { action: "pong", pong: m.ping });
        return;
      }
      const r = spec.parse(m);
      if (r && Array.isArray(r[0])) r.forEach((x) => tick(c.ex, x[0], x[1], x[2])); // several coins in one message
      else if (r && r[0]) tick(c.ex, r[0], r[1], r[2]);
    };
    w.onclose = () => {
      clearTimeout(guardT);
      if (c.ws === w) {
        closeConn(c);
        failConn(c);
      }
    };
    w.onerror = () => {
      try {
        w.close();
      } catch (_) {}
    };
  }
  function failConn(c) {
    c.fails++;
    dbg(c.ex, "failed (" + c.fails + ")");
    const spec = EXS[c.ex];
    let wait = Math.min(30000, 1500 * 2 ** c.fails);
    if (c.fails >= 2) {
      c.fails = 0;
      c.epi++;
      if (c.epi >= spec.eps.length) {
        c.epi = 0;
        wait = 120000; // all addresses failed: try again in 2 minutes
        blocked.set(c.ex, Date.now() + 120000); // meanwhile the coins use another exchange where possible
        wantCache = null;
        setTimeout(sync, 50);
      } else wait = 1500;
    }
    clearTimeout(c.retry);
    c.retry = setTimeout(() => connectConn(c), wait);
  }
  function sync() {
    clearTimeout(syncT);
    syncT = setTimeout(() => {
      wantCache = null;
      const want = wantAll();
      for (const ex of new Set([...want.keys(), ...conns.keys()])) {
        const c = conn(ex);
        const syms = want.get(ex) || new Map();
        if (!syms.size) {
          if (c.ws) setTimeout(() => !(wantAll().get(ex) || new Map()).size && closeConn(c), 15000);
          continue;
        }
        if (isBlocked(ex) && !c.ws) continue;
        if (!c.ws) {
          connectConn(c);
          continue;
        }
        if (!c.open) continue;
        const spec = EXS[ex];
        const add = [...syms.keys()].filter((s) => !c.subbed.has(s));
        const del = [...c.subbed].filter((s) => !syms.has(s));
        if (del.length) spec.sub(del, false).forEach((msg) => sendTo(c, msg));
        if (add.length) spec.sub(add, true).forEach((msg) => sendTo(c, msg));
        del.forEach((s) => c.subbed.delete(s));
        add.forEach((s) => c.subbed.add(s));
      }
    }, 300);
  }

  let lastTickAt = 0;
  const exTicks = {};
  function tick(ex, sym, price, pct) {
    if (!(price > 0)) return;
    lastTickAt = Date.now();
    exTicks[ex] = (exTicks[ex] || 0) + 1;
    const ids = (wantAll().get(ex) || new Map()).get(sym);
    if (!ids) return;
    for (const id of ids) {
      const c = state.coinMap.get(id);
      if (!c) continue;
      const old = Number(c.price_usd);
      const ref = lastOk.get(sym) || old;
      let tol = 0.03;
      if (!lastOk.has(sym)) {
        const age = c.last_updated ? Math.max(0, (Date.now() - new Date(c.last_updated).getTime()) / 60000) : 10;
        tol = 0.02 + Math.min(0.03, age * 0.002);
      }
      if (ref > 0 && Math.abs(price / ref - 1) > tol) continue; // looks wrong: ignore this tick
      lastOk.set(sym, price);
      if (price === old) continue;
      if (!painted.has(id)) painted.set(id, old);
      if (c.price_ngn != null && old > 0) c.price_ngn = Number(c.price_ngn) * (price / old);
      c.price_usd = price;
      if (pct != null && isFinite(pct)) c.change_24h_pct = pct;
      queue(id);
    }
    if (!gotTick) {
      gotTick = true;
      tag(true);
      dbg("live", "first price received");
    }
  }
  // CoinMarketCap updates the whole screen together about every 3 seconds, and only the prices that changed flash.
  const dirty = new Set();
  let flushT = null;
  function queue(id) {
    dirty.add(id);
    if (!flushT)
      flushT = setInterval(() => {
        if (document.hidden) return;
        for (const cid of dirty) {
          const c = state.coinMap.get(cid);
          const shown = painted.get(cid);
          const now = c ? Number(c.price_usd) : NaN;
          if (c && shown !== undefined && now !== shown) {
            painted.set(cid, now);
            pend.set(cid, now > shown ? "u" : "d");
          }
        }
        dirty.clear();
        if (pend.size && !raf) raf = requestAnimationFrame(paint);
      }, GAP);
  }
  // The coin logo spins like a rolling coin each time its price ticks (like CoinMarketCap)
  function spin(el) {
    if (!el || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    el.classList.remove("lf-spin");
    void el.offsetWidth;
    el.classList.add("lf-spin");
  }
  function flash(el, dir) {
    if (!el) return;
    el.classList.remove("lf-u", "lf-d");
    void el.offsetWidth;
    el.classList.add(dir === "u" ? "lf-u" : "lf-d");
  }
  function paint() {
    raf = 0;
    for (const [id, dir] of pend) {
      const c = state.coinMap.get(id);
      if (!c) continue;
      const d = chg(c.change_24h_pct);
      const btn = [...document.querySelectorAll("#list [data-id]")].find((b) => b.dataset.id === id);
      if (btn) {
        const px = btn.querySelector(".px b");
        const sp = btn.querySelector(".px span");
        const ch = btn.querySelector(".chg");
        if (px) {
          px.textContent = mainPx(c);
          flash(px, dir);
          if (id === "bitcoin") spin(btn.querySelector(".btcb"));
        }
        if (sp) sp.textContent = fmtLocal(secondPrice(c), state.cur);
        if (ch) {
          ch.textContent = chgTxt(d);
          ch.className = "chg " + d.c;
        }
      }
      if (pageCoin && pageCoin.id === id) {
        const big = document.querySelector(".cp-price .big");
        const sub = document.querySelector(".cp-price .sub");
        if (big) {
          big.textContent = mainPx(c);
          flash(big, dir);
          spin(document.querySelector(".cp-head .btcb"));
        }
        if (sub) {
          const m = CURRENCIES[state.cur];
          const pill = sub.querySelector(".cp-pill");
          const first = sub.firstChild;
          if (pill) {
            pill.textContent = d.t;
            pill.className = "cp-pill " + d.c;
          }
        }
      }
    }
    pend.clear();
  }

  function scan() {
    if (!io) {
      if (!("IntersectionObserver" in window)) return;
      io = new IntersectionObserver(
        (es) => {
          let ch = false;
          for (const e of es) {
            const id = e.target.dataset.id;
            if (!id) continue;
            if (e.isIntersecting) {
              if (!vis.has(id)) ch = true;
              vis.add(id);
            } else if (vis.delete(id)) ch = true;
          }
          if (ch) sync();
        },
        { rootMargin: "120px 0px" }
      );
    }
    io.disconnect();
    vis.clear();
    document.querySelectorAll("#list [data-id]").forEach((b) => io.observe(b));
    if (!srcTried) {
      srcTried = true;
      loadSources();
    }
    if (!started) start();
  }
  // Backup for phones or networks where the live stream cannot connect (blocked, data saver): every 15 seconds, while no
  // live price has arrived, read the screen's prices from our own database and flash the ones that changed.
  let pollBusy = false;
  async function pollPrices() {
    if (pollBusy || document.hidden || Date.now() - lastTickAt < 25000 || !vis.size) return;
    pollBusy = true;
    try {
      const ids = [...vis].slice(0, 120);
      const { data, error } = await sb.from("coins").select("id,price_usd,change_24h_pct").in("id", ids);
      if (error || !Array.isArray(data)) return;
      for (const r of data) {
        const c = state.coinMap.get(r.id);
        const p = Number(r.price_usd);
        if (!c || !(p > 0)) continue;
        const old = Number(c.price_usd);
        if (p === old) continue;
        if (!painted.has(r.id)) painted.set(r.id, old);
        if (c.price_ngn != null && old > 0) c.price_ngn = Number(c.price_ngn) * (p / old);
        c.price_usd = p;
        if (r.change_24h_pct != null && isFinite(Number(r.change_24h_pct))) c.change_24h_pct = Number(r.change_24h_pct);
        queue(r.id);
      }
    } catch (_) {
    } finally {
      pollBusy = false;
    }
  }
  function start() {
    started = true;
    setInterval(pollPrices, 15000);
    const act = () => {
      idleAt = Date.now();
      if (!anyWs() && !document.hidden) sync();
    };
    ["touchstart", "scroll", "click", "keydown"].forEach((ev) => window.addEventListener(ev, act, { passive: true }));
    document.addEventListener("visibilitychange", () => (document.hidden ? closeAll() : (idleAt = Date.now(), sync())));
    window.addEventListener("online", () => sync());
    setInterval(() => {
      if (anyWs() && Date.now() - idleAt > 5 * 60000) closeAll(); // nobody is touching the screen: stop using data
    }, 30000);
  }
  return {
    scan,
    page(c) {
      pageCoin = c || null;
      if (pageCoin && !started) start();
      sync();
    },
    clearPage() {
      if (pageCoin) {
        pageCoin = null;
        sync();
      }
    },
    _state: () => ({ conns: [...conns.values()].map((c) => ({ ex: c.ex, open: c.open, subbed: [...c.subbed] })), vis: vis.size, src: SRC.size }),
  };
})();
const rowsHtml = (arr) => {
  queueMicrotask(() => Live.scan());
  return arr.map(coinRow).join("");
};

/* ---------- saved prices (low-data / offline) ---------- */
const CACHE_KEY = "pc_coins_v1";
function saveCoinCache(rows) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), rows }));
  } catch (_) {}
}
function readCoinCache() {
  try {
    const j = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
    if (j && Array.isArray(j.rows) && j.rows.length) return j;
  } catch (_) {}
  return null;
}
function ageText(t) {
  const m = Math.max(1, Math.round((Date.now() - t) / 60000));
  if (m < 60) return m + " min ago";
  const h = Math.round(m / 60);
  return h < 48 ? h + " h ago" : Math.round(h / 24) + " days ago";
}
function setStaleNote(msg) {
  const n = document.querySelector("#staleNote");
  if (!n) return;
  n.textContent = msg || "";
  n.hidden = !msg;
}
window.addEventListener("offline", () => setStaleNote("You're offline. Showing the last prices saved on this phone."));
window.addEventListener("online", () => {
  if (document.querySelector("#list") && state.tab === "all") loadCoins(true);
});

/* ---------- watchlist ---------- */
async function loadWatch() {
  if (!state.user) {
    state.watch = new Set();
    state.watchFor = null;
    return;
  }
  if (state.watchFor === state.user.id) return;
  const { data, error } = await sb.from("watchlist").select("coin_id");
  if (error) return;
  state.watch = new Set(data.map((r) => r.coin_id));
  state.watchFor = state.user.id;
}

function watchStar(id) { return state.watch.has(id) ? "★" : "☆"; }
function watchLabel(id) {
  return state.watch.has(id) ? "★ In your watchlist" : "☆ Add to watchlist";
}

async function toggleWatch(id) {
  if (!state.user) return authSheet("in", "Sign in to save coins to your watchlist.");
  await loadWatch();
  const has = state.watch.has(id);
  const { error } = has
    ? await sb.from("watchlist").delete().eq("user_id", state.user.id).eq("coin_id", id)
    : await sb.from("watchlist").insert({ user_id: state.user.id, coin_id: id });
  if (error) return toast("Could not update watchlist. Try again.");
  if (has) state.watch.delete(id);
  else state.watch.add(id);
  toast(has ? "Removed from watchlist" : "Added to watchlist");
}

/* ---------- coin sheet + alert form ---------- */
async function renderCoin(id) {
  await state.fxReady;
  const my = ++state.req;
  view.innerHTML = `<section class="page"><a href="#market" style="display:inline-block;margin:4px 0 14px;color:#15803d;font-weight:600;text-decoration:none">← All coins</a><div id="coinBody">${skeleton(3)}</div></section>${footer()}`;
  const { data, error } = await sb.from("coins").select(COLS_BASE + ",sparkline,circulating_supply,platforms").eq("id", id).maybeSingle();
  if (my !== state.req || !$("#coinBody")) return;
  if (error || !data) {
    $("#coinBody").innerHTML = emptyBox(error ? "Could not load this coin" : "Coin not found", error ? "Check your connection and try again." : "It may have been removed, or the link is wrong.");
    return;
  }
  state.coinMap.set(data.id, data);
  track("coin_view", data.id);
  paintCoin(data);
  Live.page(state.coinMap.get(data.id) || data);
  // Coming from a coin page on Google: "?alert=1" opens the alert form straight away
  if (/[?&]alert=1/.test(location.hash)) {
    history.replaceState(null, "", location.pathname + "#coin/" + encodeURIComponent(data.id));
    alertForm(data);
  }
}

/* ---------- share card (image) ---------- */
async function priceCardBlob(c, sym, second, d, sp) {
  try {
    const W = 1080, H = 1350, F = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const x = cv.getContext("2d");
    const dk = document.documentElement.classList.contains("dk");
    const T = dk ? { bg: "#0b130f", tx: "#e6f2ea", sub: "#8aa396", p2: "#b6c9bd", bd: "#1f3a2c", gr: "#14231b", bx: "#12201a", fb: "#0e1a14", ft: "#8aa396", upB: "#14532d", upT: "#4ade80", dnB: "#4c1d1d", dnT: "#f87171", ref: "#64748b", dot: "#0b130f", coin: "#162a20", G: "#16c784", R: "#ea3943", wm: "#e6f2ea" }
      : { bg: "#ffffff", tx: "#111827", sub: "#6b7280", p2: "#4b5563", bd: "#e5e7eb", gr: "#eef0f3", bx: "#f6f7f9", fb: "#f3f4f6", ft: "#374151", upB: "#dcf5e5", upT: "#15803d", dnB: "#fdecec", dnT: "#dc2626", ref: "#9ca3af", dot: "#ffffff", coin: "#e8f7ee", G: "#16a34a", R: "#dc2626", wm: "#111827" };
    const green = "#0b7a4b", G = T.G, R = T.R, up = d.c !== "down";
    const load = (src) => new Promise((ok) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; setTimeout(() => ok(null), 4000); });
    const [logoP, coinImg] = await Promise.all([load("icon-green-192.png"), c.id === "bitcoin" ? Promise.resolve(null) : (c.image_url ? load(c.image_url) : Promise.resolve(null))]);
    const rr = (px, py, w, h, r) => { x.beginPath(); x.roundRect ? x.roundRect(px, py, w, h, r) : x.rect(px, py, w, h); };
    x.fillStyle = T.bg; x.fillRect(0, 0, W, H);
    // header
    const hg = x.createLinearGradient(0, 0, W, 0); hg.addColorStop(0, "#0b7a4b"); hg.addColorStop(1, "#0a6a41");
    x.fillStyle = hg; x.fillRect(0, 0, W, 150);
    if (logoP) { x.save(); x.beginPath(); x.arc(93, 75, 37, 0, Math.PI * 2); x.closePath(); x.clip(); x.drawImage(logoP, 56, 38, 74, 74); x.restore(); }
    x.fillStyle = "#fff"; x.textBaseline = "middle"; x.textAlign = "left"; x.font = `800 54px ${F}`;
    x.fillText("PriceCheck NG", logoP ? 146 : 60, 77);
    x.textAlign = "right"; x.font = `500 32px ${F}`; x.globalAlpha = 0.9;
    x.fillText(new Date().toLocaleString([], { dateStyle: "medium", timeStyle: "short" }), W - 60, 77); x.globalAlpha = 1;
    // coin
    x.textAlign = "left";
    const cx = 60 + 62, cy = 262;
    if (coinImg) { x.save(); x.beginPath(); x.arc(cx, cy, 62, 0, Math.PI * 2); x.clip(); x.drawImage(coinImg, cx - 62, cy - 62, 124, 124); x.restore(); }
    else if (c.id === "bitcoin") { x.fillStyle = "#f7931a"; x.beginPath(); x.arc(cx, cy, 62, 0, Math.PI * 2); x.fill(); x.fillStyle = "#fff"; x.font = `800 84px ${F}`; x.textAlign = "center"; x.fillText("₿", cx, cy + 4); x.textAlign = "left"; }
    else { x.fillStyle = T.coin; x.beginPath(); x.arc(cx, cy, 62, 0, Math.PI * 2); x.fill(); x.fillStyle = green; x.font = `800 42px ${F}`; x.textAlign = "center"; x.fillText(sym.slice(0, 4), cx, cy + 2); x.textAlign = "left"; }
    x.fillStyle = T.tx; x.font = `800 66px ${F}`;
    x.fillText(c.name.length > 16 ? c.name.slice(0, 15) + "…" : c.name, 214, 244);
    x.fillStyle = T.sub; x.font = `500 38px ${F}`;
    x.fillText(sym + (c.market_cap_rank && c.kind !== "tokenized" ? "  ·  Rank #" + c.market_cap_rank : ""), 214, 304);
    // price
    x.fillStyle = T.tx; x.font = `800 136px ${F}`;
    x.fillText(fmtUsd(c.price_usd), 60, 436);
    x.fillStyle = T.p2; x.font = `600 52px ${F}`;
    x.fillText(fmtLocal(second, state.cur), 60, 553);
    const pill = `${d.t}  24h`;
    x.font = `700 42px ${F}`;
    const pw = x.measureText(pill).width + 64;
    x.fillStyle = up ? T.upB : T.dnB; rr(60, 586, pw, 76, 38); x.fill();
    x.fillStyle = up ? T.upT : T.dnT; x.fillText(pill, 92, 625);
    // chart box
    const bx = 60, by = 704, bw = W - 120, bh = 420;
    x.strokeStyle = T.bd; x.lineWidth = 2; rr(bx, by, bw, bh, 22); x.stroke();
    if (sp && sp.length > 2) {
      const lo0 = Math.min(...sp), hi0 = Math.max(...sp), pad = (hi0 - lo0) * 0.12 || 1, lo = lo0 - pad, hi = hi0 + pad, rng = hi - lo;
      const gx = bx + 14, gw = bw - 28, top = by + 56, bot = by + bh - 34, gh = bot - top;
      const X = (i) => gx + (i / (sp.length - 1)) * gw, Y = (v) => top + gh - ((v - lo) / rng) * gh, ref = Y(sp[0]);
      x.save(); rr(bx + 2, by + 2, bw - 4, bh - 4, 20); x.clip();
      // soft grid
      x.strokeStyle = T.gr; x.lineWidth = 2;
      for (let k = 1; k <= 3; k++) { const yy = top + (gh * k) / 4; x.beginPath(); x.moveTo(bx, yy); x.lineTo(bx + bw, yy); x.stroke(); }
      const path = () => { x.beginPath(); sp.forEach((v, i) => (i ? x.lineTo(X(i), Y(v)) : x.moveTo(X(i), Y(v)))); };
      const part = (clipUp, col, fillTop, fillBot) => {
        x.save(); x.beginPath();
        if (clipUp) x.rect(bx, by, bw, ref - by); else x.rect(bx, ref, bw, by + bh - ref);
        x.clip();
        path(); x.lineTo(X(sp.length - 1), ref); x.lineTo(X(0), ref); x.closePath();
        const g = x.createLinearGradient(0, clipUp ? top : ref, 0, clipUp ? ref : bot);
        g.addColorStop(0, fillTop); g.addColorStop(1, fillBot); x.fillStyle = g; x.fill();
        path(); x.strokeStyle = col; x.lineWidth = 7; x.lineJoin = "round"; x.lineCap = "round"; x.stroke();
        x.restore();
      };
      const rgb = (h, al) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${al})`; };
      part(false, R, rgb(R, 0), rgb(R, dk ? .28 : .22));
      part(true, G, rgb(G, dk ? .24 : .18), rgb(G, 0));
      // dashed open line
      x.setLineDash([4, 12]); x.strokeStyle = T.ref; x.lineWidth = 3; x.beginPath(); x.moveTo(bx, ref); x.lineTo(bx + bw, ref); x.stroke(); x.setLineDash([]);
      // last price dot
      const lx = X(sp.length - 1), ly = Y(sp[sp.length - 1]), lc = sp[sp.length - 1] >= sp[0] ? G : R;
      x.fillStyle = T.dot; x.beginPath(); x.arc(lx - 6, ly, 13, 0, Math.PI * 2); x.fill();
      x.fillStyle = lc; x.beginPath(); x.arc(lx - 6, ly, 8, 0, Math.PI * 2); x.fill();
      x.restore();
      x.fillStyle = T.sub; x.font = `600 30px ${F}`; x.textAlign = "left"; x.fillText("Past 7 days", bx + 26, by + 34);
      x.textAlign = "right"; x.fillText(`High ${fmtUsd(hi0)}   Low ${fmtUsd(lo0)}`, bx + bw - 26, by + bh - 20);
      x.textAlign = "left";
    }
    // watermark
    x.save(); x.globalAlpha = 0.4; x.textAlign = "right"; x.fillStyle = T.wm; x.font = `700 28px ${F}`;
    const wmx = bx + bw - 26, wmy = by + 34, tw = x.measureText("PriceCheck NG").width;
    x.fillText("PriceCheck NG", wmx, wmy);
    if (logoP) { x.globalAlpha = 0.95; x.save(); x.beginPath(); x.arc(wmx - tw - 25, wmy - 1, 19, 0, Math.PI * 2); x.closePath(); x.clip(); x.drawImage(logoP, wmx - tw - 44, wmy - 20, 38, 38); x.restore(); }
    x.restore(); x.textAlign = "left";
    // stats
    const stat = (px, label, val) => { x.fillStyle = T.bx; rr(px, 1150, (W - 120 - 24) / 2, 112, 22); x.fill(); x.fillStyle = T.sub; x.font = `500 30px ${F}`; x.fillText(label, px + 28, 1186); x.fillStyle = T.tx; x.font = `800 42px ${F}`; x.fillText(val, px + 28, 1230); };
    stat(60, "Market cap", c.market_cap_usd ? mnyBig(c.market_cap_usd) : "–");
    stat(60 + (W - 120 - 24) / 2 + 24, "24h volume", c.volume_24h_usd ? mnyBig(c.volume_24h_usd) : "–");
    // footer
    x.fillStyle = T.fb; x.fillRect(0, 1286, W, 64);
    x.fillStyle = T.ft; x.font = `600 30px ${F}`; x.textAlign = "center";
    x.fillText("Check the price before you buy  ·  pricecheckng.com.ng", W / 2, 1319);
    return await new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
  } catch (_) { return null; }
}

/* ---------- Bybit link (used by the Buy button) ---------- */
const BYBIT_REF = "https://www.bybit.com/invite?ref=EGZLPPX&medium=referral&utm_campaign=evergreen&share_to=post";

// The "Want to start trading?" box was removed. Only the Buy button in the coin list uses the Bybit link now.
function referralCardHtml() { return ""; }

function paintCoin(c) {
  const d = chg(c.change_24h_pct);
  const sym = c.symbol.toUpperCase();
  const m = CURRENCIES[state.cur];
  const sp = Array.isArray(c.sparkline) ? c.sparkline.map(Number).filter((v) => isFinite(v)) : [];
  const second = secondPrice(c);
  const ratio = c.price_usd && second != null ? second / Number(c.price_usd) : 0;
  const sec = (usd) => (state.cur === "USD" ? "" : ratio ? fmtLocal(usd * ratio, state.cur) : "–");
  const secBig = (usd) => (ratio && usd != null ? fmtBig(Number(usd) * ratio, m.sym) : "–");
  const chartHtml = `<h3 style="margin:0 0 6px">${esc(c.name)} to USD Chart</h3><div class="cp-wk" id="cpWk"></div>
    <div id="cpTools" class="cpt">
      <div id="cpRanges" role="group" aria-label="Chart range" class="cpr">${Object.keys(CHART_RANGES).map((k) => `<button type="button" data-r="${k}" aria-pressed="${k === "24h"}">${k}</button>`).join("")}</div>
      <span class="cpd"></span><button type="button" id="cpLog" class="cpb" aria-pressed="false">Log</button><span class="cpd"></span><button type="button" id="cpSet" class="cpb" aria-label="Chart settings" style="flex:0 0 42px;padding:0;display:flex;align-items:center;justify-content:center"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></button>
    </div>
    <div id="cpChart"><p class="muted" style="margin:8px 0 0">Loading chart…</p></div>
    <div id="cpAxis" style="position:relative;height:24px;margin-top:8px;font-size:.95rem;opacity:.75"></div>
    <div id="cpEvt" style="position:relative;height:40px;margin-top:8px"></div><div id="cpPop"></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0 0;align-items:stretch">
      <div id="cpMode" role="group" aria-label="Chart value" class="cps"><button type="button" data-m="price" aria-pressed="true">Price</button><button type="button" data-m="mcap" aria-pressed="false">Market cap</button></div>
      <div id="cpType" role="group" aria-label="Chart type" class="cps"><button type="button" data-t="line" aria-pressed="true" aria-label="Line chart" style="flex:0 0 44px;padding:0"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg></button><button type="button" data-t="candles" aria-pressed="false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M7 3v3M7 14v4M17 5v2M17 15v4"/><rect x="4.5" y="6" width="5" height="8" rx="1"/><rect x="14.5" y="7" width="5" height="8" rx="1"/></svg> Candles</button></div>
    </div>
    <div id="cpRow2" style="display:none;grid-template-columns:2.2fr 1fr;gap:8px;margin:8px 0 0;align-items:stretch">
      <div class="cps"><button type="button" id="cpFx"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V14M9 20V10M14 20V13M19 20V6"/><path d="M3 11l5-4 4 3 7-6"/></svg> Indicators</button></div>
      <div class="cps"><button type="button" id="cpUndo" aria-label="Scroll back"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button><button type="button" id="cpRedo" aria-label="Scroll forward"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>
    </div>
    <div id="cpRow3" class="cps" style="margin:8px 0 0"><button type="button" id="cpCmp" style="justify-content:space-between;padding:0 12px;font-weight:600"><span id="cpCmpT">Compare</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button></div>
    <div class="cp-lh" id="cpLH"></div>
    <p class="muted" id="cpNote" style="margin:10px 0 0;font-size:.85rem"></p>`;
  $("#coinBody").innerHTML = `
    <div class="cp-head">
      ${c.id === "bitcoin" ? btcLogo("logo lg").replace('width="32" height="32"', 'width="48" height="48"') : `<img class="logo lg" src="${esc(c.image_url || "")}" alt="" width="48" height="48">`}
      <div><h1>${esc(c.name)}</h1><p>${esc(sym)}${c.market_cap_rank && c.kind !== "tokenized" ? " · Rank #" + c.market_cap_rank : ""}${c.kind === "tokenized" ? '<em style="font-style:normal;font-size:.72rem;background:rgba(22,163,74,.14);color:#15803d;border-radius:99px;padding:1px 8px;margin-left:6px">Tokenized asset</em>' : ""}</p>${c.kind === "tokenized" ? '<p class="muted" style="font-size:.85rem;margin:6px 0 0">A tokenized asset tracks the value of a fund, bond, stock or similar. Its price does not move like normal crypto and it may trade very little.</p>' : ""}</div>
      <div style="margin-left:auto;display:flex;gap:8px;flex:none;align-self:flex-start">
        <button type="button" id="watchBtn" class="cpa" aria-label="Add to watchlist" style="font-size:1.25rem">${watchStar(c.id)}</button>
        <button type="button" id="shareBtn" class="cpa" aria-label="Share"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/></svg></button>
      </div>
    </div>
    <nav class="cp-tabs" aria-label="Sections"><a href="#" data-go="top">Overview</a><a href="#" data-go="#coinMarkets">Markets</a><a href="#" data-go="#coinNews">News</a><a href="#" data-go="#cpAbout">About</a></nav>
    <div class="cp-price">
      <small>PRICE IN ${esc(state.cur)}</small>
      <div class="big">${mainPx(c)}</div>
      <div class="sub"><span class="cp-pill ${d.c}">${d.t}</span> <span class="muted">24h</span></div>
    </div>
    <div class="cp-card">${chartHtml}</div>
    <div id="coinChanges"></div>
    <div class="cp-stats">
      <div class="cp-stat"><small>Market cap</small><b>${mnyBig(c.market_cap_usd)}</b></div>
      <div class="cp-stat"><small>24h volume</small><b>${mnyBig(c.volume_24h_usd)}</b></div>
      ${Number(c.circulating_supply) > 0 ? `<div class="cp-stat" style="grid-column:1/-1"><small>Circulating supply</small><b>${fmtBig(c.circulating_supply, "")} ${esc(sym)}</b></div>` : ""}
      <div id="coinExtras" style="display:contents"></div>
      <div class="cp-stat" style="grid-column:1/-1"><small>Last updated</small><b>${ago(c.last_updated)}</b></div>
    </div>
    <div id="coinConv"></div>
    <div id="coinVote"></div>
    <div id="coinMarkets"></div>
    <div id="coinNews"></div>
    <div id="cpAbout">${explainerHtml(c, sym)}</div>
    <div id="coinMore"></div>
    `;
  cpLayout();
  loadCoinMore(c);
  loadCoinNews(c);
  loadCoinMarkets(c);
  loadCoinChanges(c);
  loadCoinVote(c);
  loadCoinExtras(c);
  paintConverter(c);
  loadWatch().then(() => {
    const wb = $("#watchBtn");
    if (wb) { wb.textContent = watchStar(c.id); wb.style.color = state.watch.has(c.id) ? "#f5a623" : ""; }
  });
  $("#watchBtn").onclick = async () => {
    await toggleWatch(c.id);
    const wb = $("#watchBtn");
    if (wb) { wb.textContent = watchStar(c.id); wb.style.color = state.watch.has(c.id) ? "#f5a623" : ""; }
  };
  $("#shareBtn").onclick = async () => {
    track("share");
    const url = location.href;
    const arrow = Number(c.change_24h_pct) >= 0 ? "📈" : "📉";
    const label = c.name.toUpperCase() === sym ? c.name : `${c.name} (${sym})`;
    const text = `${arrow} ${label}\n${fmtUsd(c.price_usd)} · ${fmtLocal(second, state.cur)}\n24h: ${d.t}\nLive on PriceCheck NG`;
    try {
      let file = null;
      try {
        const blob = await priceCardBlob(c, sym, second, d, sp);
        if (blob) file = new File([blob], `${sym}-price.png`, { type: "image/png" });
      } catch (_) {}
      if (navigator.share) {
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], text: `${text}\n${url}` });
        } else {
          await navigator.share({ title: `${c.name} price`, text, url });
        }
      } else {
        await navigator.clipboard.writeText(`${text}\n${url}`);
        toast("Copied. Paste it in WhatsApp");
      }
    } catch (_) {}
  };
  initChart(c, sp, sec);
}


/* Coin page: section tabs (all screens) and two-column layout (wide screens only) */
function cpLayout() {
  const body = $("#coinBody");
  if (!body) return;
  body.querySelectorAll(".cp-tabs a").forEach((a) => {
    a.onclick = (e) => {
      e.preventDefault();
      const t = a.dataset.go;
      const el = t === "top" ? null : body.querySelector(t);
      const y = el ? el.getBoundingClientRect().top + window.scrollY - 110 : 0;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      body.querySelectorAll(".cp-tabs a").forEach((x) => x.classList.toggle("on", x === a));
    };
  });
  // Wide screens: same order as CoinMarketCap (converter, then statistics)
  if (window.matchMedia("(min-width: 960px)").matches) {
    const stats = body.querySelector(".cp-stats"), conv = $("#coinConv");
    if (stats && conv) stats.before(conv);
    if (stats && !body.querySelector(".cp-stats-h")) stats.insertAdjacentHTML("beforebegin", `<h2 class="cp-stats-h">${esc(body.querySelector(".cp-head h1")?.textContent || "")} statistics</h2>`);
  }
}

/* Chip sections like CoinMarketCap: price in other currencies, pairs, conversions, similar and trending coins */
async function loadCoinMore(c) {
  try {
    const box = $("#coinMore");
    if (!box) return;
    const px = Number(c.price_usd);
    if (!(px > 0)) return;
    const sym = c.symbol.toUpperCase();
    const chip = (img, a, b) => `<span class="cp-chip">${img ? `<img src="${esc(img)}" alt="" width="18" height="18" loading="lazy">` : ""}<span>${a}</span><b>${b}</b></span>`;
    const link = (id, inner) => `<a class="cp-chipa" href="#coin/${encodeURIComponent(id)}">${inner}</a>`;
    const secs = [];
    // 1. price in other currencies
    const codes = ["NGN", "EUR", "GBP", "GHS", "ZAR", "KES", "CAD", "AUD", "INR", "JPY", "BRL", "CHF", "AED", "CNY"].filter((k) => state.fx[k] && CURRENCIES[k]);
    if (codes.length) secs.push(`<h2>${esc(c.name)} price in other currencies</h2><div class="cp-chips">${codes.map((k) => chip("", `${CURRENCIES[k].flag} ${esc(c.name)} to ${esc(CURRENCIES[k].name)}`, esc(fmtLocal(px * state.fx[k], k)))).join("")}</div>`);
    // coins used for pairs, similar and trending
    const sel = "id,symbol,name,image_url,price_usd,change_24h_pct,market_cap_rank,kind";
    const [ref, near, trend] = await Promise.all([
      sb.from("coins").select(sel).in("id", ["tether", "ethereum", "binancecoin", "bitcoin", "solana", "ripple", "dogecoin", "cardano"]),
      c.market_cap_rank && c.kind !== "tokenized" ? sb.from("coins").select(sel).or("kind.is.null,kind.neq.tokenized").gte("market_cap_rank", Math.max(1, c.market_cap_rank - 4)).lte("market_cap_rank", c.market_cap_rank + 4).neq("id", c.id).order("market_cap_rank") : Promise.resolve({ data: [] }),
      sb.from("coins").select(sel).or("kind.is.null,kind.neq.tokenized").lte("market_cap_rank", 300).gt("volume_24h_usd", 0).order("volume_24h_usd", { ascending: false }).limit(6)
    ]);
    const R = {};
    for (const r of ref.data || []) R[r.id] = r;
    const usdt = R.tether && Number(R.tether.price_usd) > 0 ? Number(R.tether.price_usd) : 1;
    // 2. trading pairs
    const pairs = ["tether", "ethereum", "binancecoin"].filter((id) => id !== c.id && R[id] && Number(R[id].price_usd) > 0);
    if (pairs.length) secs.push(`<h2>${esc(c.name)} trading pairs</h2><div class="cp-chips">${pairs.map((id) => link(id, chip(R[id].image_url, `${esc(c.name)} to ${esc(R[id].name)}`, `${esc((px / Number(R[id].price_usd)).toLocaleString("en-US", { maximumFractionDigits: px / Number(R[id].price_usd) >= 100 ? 2 : 6 }))} ${esc(R[id].symbol.toUpperCase())}`))).join("")}</div>`);
    // 3. popular conversions
    const conv = ["ethereum", "solana", "ripple", "binancecoin", "dogecoin", "cardano"].filter((id) => id !== c.id && R[id] && Number(R[id].price_usd) > 0);
    if (conv.length) secs.push(`<h2>Popular conversions</h2><div class="cp-chips">${conv.map((id) => link(id, chip(R[id].image_url, `${esc(R[id].name)} to Tether`, `${esc((Number(R[id].price_usd) / usdt).toLocaleString("en-US", { maximumFractionDigits: 4 }))} USDT`))).join("")}</div>`);
    // 4. similar coins
    const card = (r) => { const d = chg(r.change_24h_pct); return `<a class="cp-cc" href="#coin/${encodeURIComponent(r.id)}"><span class="cp-cn"><img src="${esc(r.image_url || "")}" alt="" width="24" height="24" loading="lazy"><b>${esc(r.name)}</b></span><span class="cp-cp">${esc(mny(r.price_usd))}</span><span class="cp-pill ${d.c}">${d.t}</span></a>`; };
    const sim = (near.data || []).slice(0, 5);
    if (sim.length) secs.push(`<h2>Similar coins to ${esc(c.name)}</h2><div class="cp-cards">${sim.map(card).join("")}</div>`);
    // 5. trending
    const tr = (trend.data || []).filter((r) => r.id !== c.id).slice(0, 5);
    if (tr.length) secs.push(`<h2>Trending</h2><div class="cp-cards">${tr.map(card).join("")}</div>`);
    if (!$("#coinMore")) return;
    box.innerHTML = secs.join("");
  } catch (_) {}
}

/* ---------- coin news ---------- */
const EX_NAMES = { bitflyer: "bitFlyer", bitbank: "bitbank", btcbox: "BTCBOX", coincheck: "Coincheck", btcmarkets: "BTC Markets", independentreserve: "Independent Reserve", coinjar: "CoinJar", foxbit: "Foxbit", paribu: "Paribu", buda: "Buda.com", deribit: "Deribit", binance: "Binance", bybit: "Bybit", okx: "OKX", kucoin: "KuCoin", gate: "Gate", mexc: "MEXC", bitget: "Bitget", htx: "HTX", cryptocom: "Crypto.com", lbank: "LBank", whitebit: "WhiteBIT", bitmart: "BitMart", coinex: "CoinEx", poloniex: "Poloniex", digifinex: "DigiFinex", xt: "XT", kraken: "Kraken", bitstamp: "Bitstamp", bitfinex: "Bitfinex", bitvavo: "Bitvavo", valr: "VALR", btcturk: "BTCTurk", coinbase: "Coinbase", bingx: "BingX", phemex: "Phemex", bit2me: "Bit2Me", pionex: "Pionex", bigone: "BigONE", coindcx: "CoinDCX", hashkey: "HashKey", wazirx: "WazirX", bitopro: "BitoPro", bitso: "Bitso", luno: "Luno", upbit: "Upbit", bithumb: "Bithumb", coinone: "Coinone", korbit: "Korbit", bitkub: "Bitkub" };
const EX_ORDER = ["binance", "bybit", "okx", "kucoin", "gate", "mexc", "bitget", "htx", "cryptocom", "lbank", "whitebit", "poloniex", "digifinex", "xt", "kraken", "bitstamp", "bitfinex", "bitvavo", "valr", "btcturk", "coinbase", "bingx", "phemex", "bitmart", "coinex", "bit2me", "pionex", "bigone", "coindcx", "hashkey", "wazirx", "bitopro", "bitso", "luno", "upbit", "bithumb", "coinone", "korbit", "bitkub"];
const EX_ORDER2 = ["bitflyer", "bitbank", "btcbox", "coincheck", "btcmarkets", "independentreserve", "coinjar", "foxbit", "paribu", "buda", "deribit"];
function exBadge(key) {
  let h = 0;
  for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const name = EX_NAMES[key] || String(key);
  const k = EX_ORDER.indexOf(key);
  const k2 = EX_ORDER2.indexOf(key);
  const logo = k >= 0 ? `<span style="position:absolute;inset:0;background:url(exchanges.png) no-repeat;background-size:180px 210px;background-position:-${(k % 6) * 30}px -${Math.floor(k / 6) * 30}px"></span>` : k2 >= 0 ? `<span style="position:absolute;inset:0;background:url(exchanges2.png) no-repeat;background-size:180px 60px;background-position:-${(k2 % 6) * 30}px -${Math.floor(k2 / 6) * 30}px"></span>` : "";
  return `<span style="position:relative;flex:none;width:30px;height:30px;border-radius:8px;background:hsl(${h},45%,40%);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:.85rem;overflow:hidden">${esc(name.charAt(0).toUpperCase())}${logo}</span>`;
}
function paintConverter(c) {
  const box = $("#coinConv");
  const px = Number(c.price_usd), second = secondPrice(c);
  if (!box || !(px > 0)) return;
  const cur = CURRENCIES[state.cur] || CURRENCIES.NGN;
  const sym = c.symbol.toUpperCase();
  const rate = second > 0 && state.cur !== "USD" ? second / px : 0;
  const fld = (id, lab) => `<label style="display:block;margin:0 0 8px"><span style="display:block;font-size:.78rem;color:#6b7c72;margin:0 0 3px">${lab}</span><input id="${id}" type="text" inputmode="decimal" autocomplete="off" style="width:100%;padding:11px 12px;border:1px solid var(--line,#e3ece6);border-radius:12px;font-size:1rem;background:#fff;color:inherit"></label>`;
  box.innerHTML = `<div class="cp-card" style="margin:14px 0"><h3 style="margin:0 0 10px">${esc(sym)} converter</h3>${fld("cvCoin", esc(sym))}${fld("cvUsd", "US dollars (USD)")}${rate ? fld("cvNgn", `${esc(cur.name)} (${esc(state.cur)})`) : ""}<p class="muted" style="margin:2px 0 0;font-size:.8rem">Type in any box and the others update. Uses the latest price shown above.</p></div>`;
  const f = { coin: $("#cvCoin"), usd: $("#cvUsd"), ngn: $("#cvNgn") };
  const num = (el) => { const v = parseFloat(String(el.value).replace(/,/g, "")); return isFinite(v) && v >= 0 ? v : null; };
  const put = (el, v, d) => { if (el) el.value = v == null ? "" : Number(v.toFixed(d)).toLocaleString("en-US", { maximumFractionDigits: d, useGrouping: false }); };
  const fill = (from, v) => {
    const coin = from === "coin" ? v : from === "usd" ? v / px : v / rate / px;
    if (from !== "coin") put(f.coin, coin, 8);
    if (from !== "usd") put(f.usd, coin * px, 2);
    if (from !== "ngn") put(f.ngn, coin * px * rate, 2);
  };
  for (const k of ["coin", "usd", "ngn"]) {
    if (!f[k]) continue;
    f[k].addEventListener("input", () => { const v = num(f[k]); if (v == null) { for (const o of ["coin", "usd", "ngn"]) if (o !== k && f[o]) f[o].value = ""; return; } fill(k, v); });
  }
  f.coin.value = "1";
  fill("coin", 1);
}
function explainerHtml(c, sym) {
  const items = [
    ["Price", `What one ${sym} costs right now. The big number is the average from many exchanges, so it is a fair price, not one shop's price.`],
    ["24h change", `How much the price moved in the last 24 hours. Green means it went up, red means it went down. It tells you the mood of the market today, not what happens next.`],
    ["Market cap", `The price of one coin multiplied by how many coins exist. It shows how big ${esc(c.name)} is. A bigger market cap usually means a bigger and steadier coin.`],
    ["24h volume", `The total value of ${sym} bought and sold in the last 24 hours. High volume means many people are trading it, so it is easier to buy or sell quickly.`],
    ["Circulating supply", `How many ${sym} coins are out in the market today. Total and max supply show how many will ever exist, so you can see if more may still be released.`],
    ["Fully diluted value (FDV)", `The value if every coin that will ever exist were already out, at today's price. If it is much bigger than the market cap, many coins are still to come.`],
    ["All-time high (ATH)", `The highest price ${sym} has ever reached. The percentage shows how far today's price is below that peak.`],
    ["Highest and lowest price", `The same coin can cost a little more on one exchange and a little less on another. We show both so you can see the gap and pick the cheaper place to buy.`],
    ["Spread", `The small gap between the price buyers will pay and the price sellers ask on one exchange. A smaller spread is better, because you lose less when you buy and sell. "<0.001%" means almost nothing.`],
    [`Pair (for example ${sym}/USD)`, `The two things being swapped. ${sym}/USD means the coin is priced in US dollars. Some exchanges use other currencies, so the pair tells you which one.`]
  ];
  const row = (t, d) => `<div style="padding:10px 0;border-top:1px solid var(--line,#e3ece6)"><b style="display:block;font-size:.95rem">${t}</b><span style="font-size:.9rem;line-height:1.5;color:#51615a">${d}</span></div>`;
  return `<details class="cp-card" style="padding:0;overflow:hidden;margin-bottom:10px;border-radius:14px;background:#f7fbf8;border-color:#cfe6d7">
    <summary style="list-style:none;cursor:pointer;display:flex;align-items:center;gap:8px;padding:9px 12px;-webkit-tap-highlight-color:transparent">
      <span style="flex:none;width:22px;height:22px;border-radius:50%;background:#0b7a3e;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.78rem">?</span>
      <b style="flex:1;min-width:0;font-size:.88rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">New to crypto? How to read this page</b>
      <span class="exArrow" style="flex:none;color:#0b7a3e;font-size:.9rem">▾</span>
    </summary>
    <div style="padding:0 16px 14px">
      ${items.map((x) => row(x[0], x[1])).join("")}
      <p style="margin:12px 0 0;padding:10px 12px;background:#fff4dc;border-radius:12px;font-size:.85rem;line-height:1.45;color:#7a4b06"><b>Good to know:</b> prices change every minute and can fall as fast as they rise. This page is for information only and is not financial advice. Never invest money you cannot afford to lose.</p>
    </div>
  </details>`;
}

async function loadCoinExtras(c) {
  try {
    const box = $("#coinExtras");
    if (!box) return;
    const { data, error } = await sb.rpc("coin_extras", { p_id: c.id });
    if (error || !data) return;
    const sym = c.symbol.toUpperCase();
    const tile = (lab, val) => `<div class="cp-stat"><small>${lab}</small><b>${val}</b></div>`;
    const t = [];
    if (Number(data.fdv) > 0) t.push(tile("Fully diluted value ($)", fmtBig(data.fdv, "$")));
    if (Number(data.total_supply) > 0) t.push(tile("Total supply", `${fmtBig(data.total_supply, "")} ${esc(sym)}`));
    const ath = Number(data.ath), px0 = Number(c.price_usd);
    if (ath > 0) {
      const below = px0 > 0 ? ((px0 / ath - 1) * 100) : null;
      t.push(`<div class="cp-stat"><small>All-time high</small><b>${mny(ath)}</b>${below != null && below < 0 ? `<small style="color:#b91c1c;font-weight:600">${below.toFixed(1)}% from the peak</small>` : ""}</div>`);
    }
    if (Number(data.exchanges) > 0) t.push(tile("Listed on", `${Number(data.exchanges).toLocaleString("en-US")} exchanges`));
    if (Number(data.age_days) > 0) {
      const y = Math.floor(Number(data.age_days) / 365);
      t.push(tile("Age", y >= 1 ? `${y} year${y === 1 ? "" : "s"}` : `${Number(data.age_days)} days`));
    }
    t.push(tile("Max supply", Number(data.max_supply) > 0 ? `${fmtBig(data.max_supply, "")} ${esc(sym)}` : "Not available"));
    const cats = Array.isArray(data.categories) ? data.categories.filter((x) => typeof x === "string" && x) : [];
    const chips = cats.length ? `<div style="grid-column:1/-1;display:flex;gap:6px;flex-wrap:wrap">${cats.map((x) => `<span style="font-size:.78rem;font-weight:600;color:#15803d;background:#eaf6ee;border-radius:99px;padding:3px 10px">${esc(x.replace(/_/g, " "))}</span>`).join("")}</div>` : "";
    const LN = { website: "Website", whitepaper: "Whitepaper", reddit: "Reddit", twitter: "X (Twitter)", telegram: "Telegram", discord: "Discord", medium: "Medium", youtube: "YouTube", linkedin: "LinkedIn" };
    const lk = data.links && typeof data.links === "object" ? data.links : {};
    const pills = Object.keys(LN).filter((k) => typeof lk[k] === "string" && /^https:\/\//.test(lk[k])).map((k) => `<a href="${esc(lk[k])}" target="_blank" rel="noopener nofollow" style="display:inline-block;padding:7px 14px;border-radius:99px;background:#f1f5f2;color:#15803d;font-weight:600;font-size:.88rem;text-decoration:none">${LN[k]}</a>`).join("");
    const info = pills ? `<div class="cp-stat" style="grid-column:1/-1"><small>Official links</small><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">${pills}</div></div>` : "";
    box.innerHTML = t.join("") + chips + info;
  } catch (_) {}
}
// Quote currency each exchange feed uses (all others are USDT; "" = mixed, show the coin only)
const EX_QUOTE = { bitflyer: "JPY", bitbank: "JPY", btcbox: "JPY", coincheck: "JPY", btcmarkets: "AUD", independentreserve: "AUD", coinjar: "AUD", foxbit: "BRL", paribu: "TRY", buda: "CLP", deribit: "USDC", coinbase: "USD", kraken: "USD", bitstamp: "USD", bitfinex: "USD", bitvavo: "EUR", valr: "", bit2me: "EUR", bitso: "", luno: "", upbit: "KRW", bithumb: "KRW", coinone: "KRW", korbit: "KRW", bitkub: "THB" };
async function loadCoinMarkets(c) {
  try {
    const box = $("#coinMarkets");
    if (!box) return;
    const { data, error } = await sb.rpc("coin_markets", { p_id: c.id });
    if (error || !data || !data.length) return;
    const rowHtml = (list, off) => list
      .map(
        (r, k) => { const i = k + off; return `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;line-height:1.3;border-top:${i ? "1px solid var(--line,#e3ece6)" : "0"}">
          <span style="flex:none;width:22px;color:#6b7c72;font-size:.85rem">${i + 1}</span>
          ${exBadge(r.exchange)}
          <div style="flex:1;min-width:0;line-height:1.25"><b>${esc(EX_NAMES[r.exchange] || r.exchange)}</b><div style="font-size:.74rem;color:#6b7c72;margin-top:1px;white-space:nowrap">${esc(c.symbol.toUpperCase())}${EX_QUOTE[r.exchange] === "" ? "" : "/" + (EX_QUOTE[r.exchange] || "USDT")}${r.spread_pct == null ? "" : ` · ${Number(r.spread_pct) < 0.001 ? "&lt;0.001" : Number(r.spread_pct).toFixed(Number(r.spread_pct) < 0.1 ? 3 : 2)}%`}</div></div>
          <div style="text-align:right;line-height:1.25"><div style="font-weight:700;margin:0">${fmtUsdX(r.price_usd)} <small style="font-weight:600;font-size:.78rem;color:${Number(r.diff_pct) > 0 ? "#15803d" : Number(r.diff_pct) < 0 ? "#b91c1c" : "#6b7c72"}">${r.diff_pct == null ? "" : (Number(r.diff_pct) > 0 ? "+" : "") + Number(r.diff_pct).toFixed(2) + "%"}</small></div><div style="color:#6b7c72;font-size:.82rem;margin:2px 0 0">Vol ${fmtBig(r.volume_usd, "$")} · ${Number(r.share_pct).toFixed(1)}%</div></div>
        </div>`; }
      )
      .join("");
    const PER = 10;
    const EX_LOCAL = { bitvavo: "EUR", bit2me: "EUR", valr: "ZAR", bitso: "MXN", luno: "local currency", upbit: "KRW", bithumb: "KRW", coinone: "KRW", korbit: "KRW", bitkub: "THB" };
    const mainEx = data.filter((r) => !EX_LOCAL[r.exchange]);
    const rankEx = mainEx.length >= 2 ? mainEx : data;
    const localEx = mainEx.length >= 2 ? data.filter((r) => EX_LOCAL[r.exchange]) : [];
    const hi = rankEx.reduce((m, r) => (Number(r.price_usd) > Number(m.price_usd) ? r : m), rankEx[0]);
    const lo = rankEx.reduce((m, r) => (Number(r.price_usd) < Number(m.price_usd) ? r : m), rankEx[0]);
    const gap = Number(lo.price_usd) > 0 ? ((Number(hi.price_usd) - Number(lo.price_usd)) / Number(lo.price_usd)) * 100 : 0;
    const gapHtml = data.length > 1 ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:0 0 4px">
      <div style="background:#eaf6ee;border-radius:10px;padding:6px 10px;line-height:1.25;min-width:0"><span style="display:block;font-size:.66rem;font-weight:700;letter-spacing:.04em;color:#15803d">▲ HIGHEST</span><span style="display:block;font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="font-weight:700">${esc(EX_NAMES[hi.exchange] || hi.exchange)}</span> <span style="color:#15803d">${fmtUsdX(hi.price_usd)}</span></span></div>
      <div style="background:#fbeeee;border-radius:10px;padding:6px 10px;line-height:1.25;min-width:0"><span style="display:block;font-size:.66rem;font-weight:700;letter-spacing:.04em;color:#b91c1c">▼ LOWEST</span><span style="display:block;font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="font-weight:700">${esc(EX_NAMES[lo.exchange] || lo.exchange)}</span> <span style="color:#b91c1c">${fmtUsdX(lo.price_usd)}</span></span></div>
    </div><p style="margin:0 0 6px;font-size:.8rem;color:#6b7c72">Gap: <span style="font-weight:700;display:inline">${gap.toFixed(2)}%</span> between highest and lowest${localEx.length ? ". Left out: exchanges priced in other currencies (" + localEx.slice(0, 3).map((r) => esc(EX_NAMES[r.exchange] || r.exchange) + " " + EX_LOCAL[r.exchange]).join(", ") + (localEx.length > 3 ? " and more" : "") + "), which carry local premiums" : ""}</p>` : "";
    box.innerHTML = `<div class="card" style="margin:14px 0 4px"><h3 style="margin:0 0 4px">Where ${esc(c.symbol.toUpperCase())} is traded</h3><p class="note" style="margin:0 0 6px">Price on each exchange, how far it is from the middle price (small, coloured), 24h volume (Vol) and share of the total. Under each name: the trading pair and its spread, the gap between the best buy and sell price (smaller means a smoother market). Refreshed every 5 minutes. Collected by PriceCheck NG from the exchanges directly.</p>${gapHtml}<div id="mkRows"></div><div id="mkPager"></div></div>`;
    let pg = 0;
    const pages = Math.ceil(data.length / PER);
    const paint = () => {
      $("#mkRows").innerHTML = rowHtml(data.slice(pg * PER, pg * PER + PER), pg * PER);
      const pe = $("#mkPager");
      if (pages < 2) { pe.innerHTML = ""; return; }
      const b = (label, to, on, off) => `<button type="button" data-pg="${to}" ${off ? "disabled" : ""} style="min-width:36px;height:36px;padding:0 10px;border-radius:10px;font:inherit;font-weight:700;border:1px solid ${on ? "#0b7a3e" : "var(--line,#d5e3da)"};background:${on ? "#0b7a3e" : "#fff"};color:${on ? "#fff" : off ? "#b6bcc6" : "#0b7a3e"}">${label}</button>`;
      let h = b("‹", pg - 1, false, pg === 0);
      for (let p = 0; p < pages; p++) h += b(p + 1, p, p === pg, false);
      h += b("›", pg + 1, false, pg === pages - 1);
      pe.innerHTML = `<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin:10px 0 2px">${h}</div><p style="margin:6px 0 0;text-align:center;font-size:.78rem;color:#6b7c72">Showing ${pg * PER + 1}–${Math.min(data.length, pg * PER + PER)} of ${data.length} exchanges</p>`;
      pe.querySelectorAll("button[data-pg]").forEach((el) => { el.onclick = () => { pg = Number(el.dataset.pg); paint(); const t = $("#mkRows"); if (t) t.scrollIntoView({ block: "nearest" }); }; });
    };
    paint();
  } catch (_) {}
}
/* ---------- candles from any exchange: Binance first, then Bybit, OKX, MEXC, Gate, KuCoin (all public, read in the browser) ---------- */
const KL_IV = { "5m": { by: "5", okx: "5m", mx: "5m", gate: "5m", ku: "5min", lb: "minute5", ms: 3e5 }, "15m": { by: "15", okx: "15m", mx: "15m", gate: "15m", ku: "15min", lb: "minute15", ms: 9e5 }, "1h": { by: "60", okx: "1H", mx: "60m", gate: "1h", ku: "1hour", lb: "hour1", ms: 36e5 }, "4h": { by: "240", okx: "4H", mx: "4h", gate: "4h", ku: "4hour", lb: "hour4", ms: 144e5 }, "1d": { by: "D", okx: "1D", mx: "1d", gate: "1d", ku: "1day", lb: "day1", ms: 864e5 }, "1w": { by: "W", okx: "1W", mx: "1W", gate: "7d", ku: "1week", lb: "week1", ms: 6048e5 } };
const klCoin = new Map(); // coin id -> exchange that worked last time
async function klGet(url, ms) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), ms || 6000);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  } finally {
    clearTimeout(to);
  }
}
const KL_SRC = {
  binance: async (S, iv, lim) => {
    const j = await klGet(`https://data-api.binance.vision/api/v3/klines?symbol=${S}USDT&interval=${iv}&limit=${lim}`, 8000);
    return Array.isArray(j) ? j.map((k) => ({ t: k[0], p: Number(k[4]), v: Number(k[7]) })) : null;
  },
  bybit: async (S, iv, lim) => {
    const j = await klGet(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${S}USDT&interval=${KL_IV[iv].by}&limit=${Math.min(lim, 1000)}`);
    const l = j && j.result && j.result.list;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]), p: Number(k[4]), v: Number(k[6]) })).reverse() : null;
  },
  okx: async (S, iv, lim) => {
    const j = await klGet(`https://www.okx.com/api/v5/market/candles?instId=${S}-USDT&bar=${KL_IV[iv].okx}&limit=${Math.min(lim, 300)}`);
    const l = j && j.data;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]), p: Number(k[4]), v: Number(k[7]) })).reverse() : null;
  },
  mexc: async (S, iv, lim) => {
    const j = await klGet(`https://api.mexc.com/api/v3/klines?symbol=${S}USDT&interval=${KL_IV[iv].mx}&limit=${Math.min(lim, 500)}`);
    return Array.isArray(j) ? j.map((k) => ({ t: Number(k[0]), p: Number(k[4]), v: Number(k[7]) })) : null;
  },
  gate: async (S, iv, lim) => {
    const j = await klGet(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${S}_USDT&interval=${KL_IV[iv].gate}&limit=${Math.min(lim, 1000)}`);
    return Array.isArray(j) ? j.map((k) => ({ t: Number(k[0]) * 1000, p: Number(k[2]), v: Number(k[1]) })) : null;
  },
  lbank: async (S, iv, lim) => {
    const start = Math.floor(Date.now() / 1000) - Math.ceil((lim * KL_IV[iv].ms) / 1000);
    const j = await klGet(`https://api.lbkex.com/v2/kline.do?symbol=${S.toLowerCase()}_usdt&size=${Math.min(lim, 2000)}&type=${KL_IV[iv].lb}&time=${start}`);
    const l = j && j.data;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]) * 1000, p: Number(k[4]) })) : null;
  },
  kucoin: async (S, iv, lim) => {
    const end = Math.floor(Date.now() / 1000);
    const j = await klGet(`https://api.kucoin.com/api/v1/market/candles?type=${KL_IV[iv].ku}&symbol=${S}-USDT&startAt=${end - Math.ceil((lim * KL_IV[iv].ms) / 1000)}&endAt=${end}`);
    const l = j && j.data;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]) * 1000, p: Number(k[2]) })).reverse() : null;
  },
};
/* ---------- older history, fetched on demand while the chart is dragged back in time ---------- */
const KL_OLD = {
  binance: async (S, iv, end) => {
    const j = await klGet(`https://data-api.binance.vision/api/v3/klines?symbol=${S}USDT&interval=${iv}&limit=1000&endTime=${end - 1}`, 9000);
    return Array.isArray(j) ? j.map((k) => ({ t: k[0], p: Number(k[4]), v: Number(k[7]) })) : null;
  },
  bybit: async (S, iv, end) => {
    const j = await klGet(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${S}USDT&interval=${KL_IV[iv].by}&limit=1000&end=${end - 1}`, 9000);
    const l = j && j.result && j.result.list;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]), p: Number(k[4]), v: Number(k[6]) })) : null;
  },
  okx: async (S, iv, end) => {
    const j = await klGet(`https://www.okx.com/api/v5/market/history-candles?instId=${S}-USDT&bar=${KL_IV[iv].okx}&limit=100&after=${end}`, 9000);
    const l = j && j.data;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]), p: Number(k[4]), v: Number(k[7]) })) : null;
  },
  mexc: async (S, iv, end) => {
    const j = await klGet(`https://api.mexc.com/api/v3/klines?symbol=${S}USDT&interval=${KL_IV[iv].mx}&limit=500&endTime=${end - 1}`, 9000);
    return Array.isArray(j) ? j.map((k) => ({ t: Number(k[0]), p: Number(k[4]), v: Number(k[7]) })) : null;
  },
  gate: async (S, iv, end) => {
    const to = Math.floor((end - 1) / 1000), from = to - Math.floor((KL_IV[iv].ms * 990) / 1000);
    const j = await klGet(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${S}_USDT&interval=${KL_IV[iv].gate}&from=${from}&to=${to}`, 9000);
    return Array.isArray(j) ? j.map((k) => ({ t: Number(k[0]) * 1000, p: Number(k[2]), v: Number(k[1]) })) : null;
  },
  kucoin: async (S, iv, end) => {
    const to = Math.floor((end - 1) / 1000), from = to - Math.floor((KL_IV[iv].ms * 1400) / 1000);
    const j = await klGet(`https://api.kucoin.com/api/v1/market/candles?type=${KL_IV[iv].ku}&symbol=${S}-USDT&startAt=${from}&endAt=${to}`, 9000);
    const l = j && j.data;
    return Array.isArray(l) ? l.map((k) => ({ t: Number(k[0]) * 1000, p: Number(k[2]) })) : null;
  },
};
async function fetchOlder(c, iv, end) {
  const src = klCoin.get(c.id);
  if (!src || !KL_OLD[src]) return null;
  const S = encodeURIComponent(String(c.symbol || "").toUpperCase());
  const rows = await KL_OLD[src](S, iv, end).catch(() => null);
  if (!rows) return null;
  return rows.filter((o) => isFinite(o.t) && isFinite(o.p) && o.p > 0 && o.t < end).sort((a, b) => a.t - b.t);
}
/* ---------- coins that trade only on DEXes: find the main pool by contract address on GeckoTerminal ---------- */
const GT_NET = { ethereum: "eth", "binance-smart-chain": "bsc", solana: "solana", base: "base", "polygon-pos": "polygon_pos", "arbitrum-one": "arbitrum", "optimistic-ethereum": "optimism", avalanche: "avax", tron: "tron", "the-open-network": "ton", sui: "sui", fantom: "ftm", cronos: "cronos", linea: "linea", blast: "blast", mantle: "mantle", scroll: "scroll", zksync: "zksync", xdai: "xdai", celo: "celo", aptos: "aptos", sonic: "sonic", berachain: "berachain", unichain: "unichain", hyperevm: "hyperevm" };
const GT_TF = { "5m": ["minute", 5], "15m": ["minute", 15], "1h": ["hour", 1], "4h": ["hour", 4], "1d": ["day", 1] };
const gtPool = new Map();
async function dexKlines(c, iv, lim) {
  const pl = c.platforms && typeof c.platforms === "object" ? c.platforms : null;
  if (!pl) return null;
  const key = Object.keys(GT_NET).find((k) => pl[k]);
  if (!key) return null;
  const net = GT_NET[key];
  const addr = pl[key];
  let pool = gtPool.get(c.id);
  if (pool === undefined) {
    const j = await klGet(`https://api.geckoterminal.com/api/v2/networks/${net}/tokens/${encodeURIComponent(addr)}/pools?page=1`, 8000);
    pool = j && Array.isArray(j.data) && j.data[0] && j.data[0].attributes ? j.data[0].attributes.address : null;
    gtPool.set(c.id, pool);
  }
  if (!pool) return null;
  const [tf, ag] = GT_TF[iv];
  const j = await klGet(`https://api.geckoterminal.com/api/v2/networks/${net}/pools/${pool}/ohlcv/${tf}?aggregate=${ag}&limit=${Math.min(lim, 1000)}&currency=usd&token=${encodeURIComponent(addr)}`, 8000);
  const l = j && j.data && j.data.attributes && j.data.attributes.ohlcv_list;
  if (!Array.isArray(l) || l.length < 2) return null;
  const out = l.map((k) => ({ t: Number(k[0]) * 1000, p: Number(k[4]) })).filter((o) => isFinite(o.p) && o.p > 0).sort((a, b) => a.t - b.t);
  if (out.length < 2) return null;
  out.dex = true;
  return out;
}
// returns [{t,p}] oldest first, or null. Rejects a series whose last price is far from our live price (wrong token with the same symbol).
async function fetchKlines(c, iv, lim, want) {
  const S = encodeURIComponent(String(c.symbol || "").toUpperCase());
  if (!S) return null;
  const px = Number(c.price_usd);
  const clean = (rows) => {
    if (!rows) return null;
    const sr = rows.filter((o) => isFinite(o.t) && isFinite(o.p) && o.p > 0);
    if (sr.length < 2) return null;
    const l = sr[sr.length - 1].p;
    return px && !(px / l > 0.8 && px / l < 1.25) ? null : sr;
  };
  const known = klCoin.get(c.id);
  const order = ["binance", "bybit", "okx", "mexc", "gate", "kucoin", "lbank"];
  if (known) order.splice(order.indexOf(known), 1), order.unshift(known);
  const first = clean(await KL_SRC[order[0]](S, iv, lim).catch(() => null));
  if (first && !(want && first.length < want)) { klCoin.set(c.id, order[0]); return first; }
  if (first) {
    // The main exchange has too little history (new listing there): ask the others and keep the longest history.
    const more = await Promise.all(order.slice(1).map((n) => KL_SRC[n](S, iv, lim).then(clean).catch(() => null)));
    let best = first;
    for (const m of more) if (m && m.length > best.length) best = m;
    klCoin.set(c.id, order[0]);
    return best;
  }
  const rest = order.slice(1);
  const res = await Promise.all(rest.map((n) => KL_SRC[n](S, iv, lim).then(clean).catch(() => null)));
  for (let i = 0; i < rest.length; i++) if (res[i]) { klCoin.set(c.id, rest[i]); return res[i]; }
  return await dexKlines(c, iv, lim).catch(() => null);
}
async function loadCoinChanges(c) {
  try {
    const box = $("#coinChanges");
    if (!box) return;
    const px = Number(c.price_usd);
    const get = (iv, lim) => fetchKlines(c, iv, lim);
    const [h, d] = await Promise.all([get("1h", 336), get("1d", 365)]);
    const at = (sr, ms, iv) => {
      if (!sr) return null;
      const target = Date.now() - ms;
      let best = null;
      for (const o of sr) {
        if (o.t + iv <= target) best = o;
        else break;
      }
      if (!best && sr[0].t - target < 5 * 864e5) best = sr[0];
      return best;
    };
    const pct = (sr, ms, iv) => {
      const o = at(sr, ms, iv);
      const now = sr && sr.dex ? sr[sr.length - 1].p : px;
      return o && now ? (now / o.p - 1) * 100 : null;
    };
    const cells = [
      ["1h", pct(h, 36e5, 36e5)],
      ["24h", h && h.dex ? pct(h, 864e5, 36e5) : Number.isFinite(Number(c.change_24h_pct)) ? Number(c.change_24h_pct) : null],
      ["7d", pct(h, 7 * 864e5, 36e5)],
      ["14d", pct(h, 14 * 864e5, 36e5)],
      ["30d", pct(d, 30 * 864e5, 864e5)],
      ["1y", pct(d, 365 * 864e5, 864e5)],
    ];
    if (!cells.some((x) => x[1] != null)) return;
    box.innerHTML = `<div class="cp-card" style="margin-top:12px"><h3 style="margin:0 0 8px">Price change</h3><div style="display:grid;grid-template-columns:repeat(6,1fr);gap:4px;text-align:center">${cells
      .map(([k, v]) => `<div><span style="display:block;font-size:.74rem;color:#6b7c72">${k}</span><span style="display:block;font-weight:700;font-size:.86rem;color:${v == null ? "#6b7c72" : v >= 0 ? "#15803d" : "#b91c1c"}">${v == null ? "–" : (v > 0 ? "+" : "") + v.toFixed(Math.abs(v) >= 100 ? 0 : 1) + "%"}</span></div>`)
      .join("")}</div></div>`;
  } catch (_) {}
}
function voteDevice() {
  try {
    let d = localStorage.getItem("pc_dev");
    if (!d || !/^[A-Za-z0-9_-]{8,64}$/.test(d)) {
      d = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, "");
      localStorage.setItem("pc_dev", d);
    }
    return d;
  } catch (_) {
    return "anon" + Math.random().toString(36).slice(2, 12);
  }
}
async function loadCoinVote(c) {
  try {
    const box = $("#coinVote");
    if (!box) return;
    const sym = esc(c.symbol.toUpperCase());
    const today = new Date().toISOString().slice(0, 10);
    const key = "pc_vote_" + c.id;
    let mine = 0;
    try {
      const raw = localStorage.getItem(key) || "";
      if (raw.split("|")[0] === today) mine = Number(raw.split("|")[1]) || 0;
    } catch (_) {}
    const draw = (bull, bear, voted) => {
      const total = bull + bear;
      const bp = total ? Math.round((bull / total) * 100) : 0;
      const btn = (v, label) => `<button type="button" data-vote="${v}" style="flex:1;padding:10px 8px;border-radius:12px;border:1.5px solid ${voted === v ? (v === 1 ? "#15803d" : "#b91c1c") : "#cfd9d2"};background:${voted === v ? (v === 1 ? "#e8f5ec" : "#fdecec") : "#fff"};font:inherit;font-weight:700;color:inherit">${label}</button>`;
      const bars = voted
        ? `<div style="display:flex;height:10px;border-radius:6px;overflow:hidden;margin:12px 0 6px;background:#e5ebe7"><div style="width:${bp}%;background:#16a34a"></div><div style="width:${100 - bp}%;background:#dc2626"></div></div>
           <div style="display:flex;justify-content:space-between;font-size:.88rem"><span style="color:#15803d;font-weight:700">${bp}% Bullish</span><span style="color:#b91c1c;font-weight:700">${100 - bp}% Bearish</span></div>
           <p class="note" style="margin:6px 0 0">${total} vote${total === 1 ? "" : "s"} today from visitors of this site. You can change your vote today.</p>`
        : `<p class="note" style="margin:8px 0 0">${total ? "Vote to see what others think." : "Be the first to vote today."}</p>`;
      box.innerHTML = `<div class="card" style="margin:14px 0 4px"><h3 style="margin:0 0 8px">How do you feel about ${sym} today?</h3><div style="display:flex;gap:8px">${btn(1, "🚀 Bullish")}${btn(-1, "👎 Bearish")}</div>${bars}</div>`;
      box.querySelectorAll("[data-vote]").forEach((b) => {
        b.onclick = async () => {
          const v = Number(b.getAttribute("data-vote"));
          box.querySelectorAll("button").forEach((x) => (x.disabled = true));
          const { data, error } = await sb.rpc("coin_vote", { p_id: c.id, p_vote: v, p_device: voteDevice() });
          if (error || !data || !data.length) {
            toast(/too many/i.test((error && error.message) || "") ? "Too many votes. Please try again later." : "Could not save your vote. Please try again.");
            draw(bull, bear, voted);
            return;
          }
          try {
            localStorage.setItem(key, today + "|" + v);
          } catch (_) {}
          draw(Number(data[0].bullish) || 0, Number(data[0].bearish) || 0, v);
        };
      });
    };
    const { data, error } = await sb.rpc("coin_sentiment", { p_id: c.id });
    if (error) return;
    const r = (data && data[0]) || { bullish: 0, bearish: 0 };
    draw(Number(r.bullish) || 0, Number(r.bearish) || 0, mine);
  } catch (_) {}
}
async function loadCoinNews(c) {
  const box = $("#coinNews");
  if (!box) return;
  try {
    const { data } = await sb.from("news").select("source,title,url,published_at,image_url").contains("coin_ids", [c.id]).gte("published_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString()).order("published_at", { ascending: false }).limit(5);
    if (!$("#coinNews") || !data || !data.length) return;
    const safe = (u) => (/^https?:\/\//i.test(u || "") ? u : "#");
    box.innerHTML = `<div class="cp-card" style="user-select:auto;-webkit-user-select:auto">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px"><h3 style="margin:0">${esc(c.name)} news</h3><a href="news?coin=${encodeURIComponent(c.id)}" style="font-size:.85rem;font-weight:600;color:#15803d;text-decoration:none">View all →</a></div>
      ${data.map((n) => `<a href="${esc(safe(n.url))}" target="_blank" rel="noopener nofollow" style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid rgba(128,128,128,.2);color:inherit;text-decoration:none">
        <div style="flex:1;min-width:0"><div style="font-weight:600;line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${esc(n.title)}</div>
        <div style="font-size:.8rem;opacity:.65;margin-top:4px"><b>${esc(n.source)}</b> · ${ago(n.published_at)}</div></div>
        ${n.image_url ? `<img src="${esc(n.image_url)}" alt="" width="72" height="72" loading="lazy" referrerpolicy="no-referrer" style="width:72px;height:72px;object-fit:cover;border-radius:12px;flex:none" onerror="this.remove()">` : ""}</a>`).join("")}
      <p class="muted" style="margin:8px 0 0;font-size:.75rem">Headlines from publishers' feeds. Stories open on the publisher's site.</p></div>`;
  } catch (_) {}
}

/* ---------- coin chart (CoinMarketCap-style box: ranges, log, price / market cap, line / candles) ---------- */
const CHART_RANGES = {
  "24h": { iv: "5m", win: 288, buf: 1000, name: "24 hours" },
  "1W": { iv: "1h", win: 168, buf: 1000, name: "7 days" },
  "1M": { iv: "4h", win: 180, buf: 1000, name: "30 days" },
  "1Y": { iv: "1d", win: 365, buf: 1000, name: "1 year" },
  All: { iv: "1w", win: 0, buf: 600, name: "all time" },
};
const chartCache = new Map();
const cpWarm = new Set();
let chartTok = 0;
let cpCompare = null; // {n1,n2,s} while a second coin is drawn on the chart
let cpExp = null;     // {all(), isCap, range} for the download buttons
const CHART_EX = { binance: 1, okx: 1, bybit: 1, gate: 1, mexc: 1 };

// Fallback for assets no exchange lists (tokenized funds, stocks): the prices PriceCheck NG recorded itself.
async function ownSeries(c, r) {
  const span = { "24h": 1, "1W": 7, "1M": 30 }[r];
  // recent days: the live table (about 14 days, finer steps)
  let q = sb.from("price_points").select("ts,price").eq("coin_id", c.id).order("ts", { ascending: true }).limit(1500);
  if (span) q = q.gte("ts", new Date(Date.now() - span * 864e5).toISOString());
  const { data, error } = await q;
  let sr = (!error && Array.isArray(data) ? data : []).map((o) => ({ t: Date.parse(o.ts), p: Number(o.price) })).filter((o) => isFinite(o.t) && o.p > 0);
  // longer ranges: add the saved history (4-hour points kept in the second database), older than the live rows
  if (r === "1M" || r === "1Y" || r === "All") {
    try {
      const days = r === "1M" ? 31 : r === "1Y" ? 366 : 800;
      const res = await fetch(SUPABASE_URL + "/functions/v1/pcn-history?type=points&id=" + encodeURIComponent(c.id) + "&days=" + days, { headers: { apikey: SUPABASE_KEY } });
      const j = res.ok ? await res.json() : null;
      if (j && Array.isArray(j.rows)) {
        const cut = sr.length ? sr[0].t : Infinity;
        const old = j.rows.map((x) => ({ t: Number(x[0]) * 1000, p: Number(x[1]) })).filter((o) => isFinite(o.t) && o.p > 0 && o.t < cut);
        if (old.length) sr = old.concat(sr);
      }
    } catch (_) {}
  }
  const px = Number(c.price_usd);
  if (px > 0 && sr.length) sr.push({ t: Date.now(), p: px });
  if (sr.length < 3) return null;
  sr.dex = true; sr.own = true;
  return sr;
}
async function getSeries(c, r, sp) {
  const key = c.id + ":" + r;
  const hit = chartCache.get(key);
  if (hit && Date.now() - hit.at < (r === "24h" ? 60000 : 300000)) return hit.s;
  const pull = async (iv, lim, want) => {
    const sr = await fetchKlines(c, iv, lim, want);
    if (sr) {
      const px = Number(c.price_usd);
      if (px && !sr.dex) sr[sr.length - 1].p = px;
    }
    return sr;
  };
  let out = null;
  try {
    const { iv, buf } = CHART_RANGES[r];
    out = await pull(iv, buf, r === "1Y" ? 360 : r === "1M" ? 175 : r === "All" ? 200 : 0);
  } catch (_) {}
  if (!out && r === "All") { try { out = await pull("1d", 1000); } catch (_) {} }
  if (!out) { try { out = await ownSeries(c, r); } catch (_) {} }
  if (!out && r === "1W" && sp.length >= 2) {
    const now = Date.now();
    out = sp.map((p, i) => ({ t: now - (sp.length - 1 - i) * 4 * 3600000, p }));
  }
  if (out) chartCache.set(key, { at: Date.now(), s: out });
  return out;
}

const chartNews = new Map();
async function getChartNews(c) {
  if (chartNews.has(c.id)) return chartNews.get(c.id);
  let ev = [];
  try {
    const { data } = await sb.from("news").select("source,title,url,published_at").contains("coin_ids", [c.id]).order("published_at", { ascending: false }).limit(200);
    ev = (data || []).map((r) => ({ t: Date.parse(r.published_at), title: r.title, url: r.url, source: r.source })).filter((r) => isFinite(r.t) && /^https?:\/\//i.test(r.url || ""));
  } catch (_) {}
  chartNews.set(c.id, ev);
  return ev;
}
const axFmt = (v, usd) => {
  if (!isFinite(v)) return "";
  if (usd) return "$" + Number(v).toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
  const a = Math.abs(v);
  if (a >= 1000) return Number(v).toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
  if (a >= 1) return Number(v).toFixed(2);
  return Number(v).toPrecision(3);
};

function initChart(c, sp, sec) {
  const V = { r: "1W", mode: "price", log: false, type: "line", cmp: null };
  const supply = Number(c.circulating_supply) || 0;
  const sym = String(c.symbol || "").toUpperCase();
  let exName = null;
  const q = (s) => document.querySelectorAll(s);
  const paint = () => {
    q("#cpRanges button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.r === V.r)));
    q("#cpMode button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.m === V.mode)));
    q("#cpType button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === V.type)));
    const lg = $("#cpLog"); if (lg) lg.setAttribute("aria-pressed", String(V.log));
    const cd = V.type === "candles";
    ["cpTools", "cpAxis", "cpEvt", "cpPop", "cpRead", "cpLH", "cpWk"].forEach((id) => { const e = $("#" + id); if (e) e.style.display = cd ? "none" : ""; });
    const r2 = $("#cpRow2"); if (r2) r2.style.display = cd ? "grid" : "none";
    const r3 = $("#cpRow3"); if (r3) r3.style.display = cd ? "none" : "flex";
    if (lg) { lg.disabled = !!V.cmp; lg.style.opacity = V.cmp ? ".4" : ""; }
    const ct = $("#cpCmpT"); if (ct) ct.textContent = V.cmp ? "vs " + V.cmp.name + "  ✕" : "Compare";
    const mb = q("#cpMode button[data-m=mcap]")[0]; if (mb) { mb.disabled = !supply; mb.style.opacity = supply ? "" : ".4"; }
    const cb = q("#cpType button[data-t=candles]")[0]; if (cb) { const ok = !!exName && CHART_EX[exName]; cb.disabled = !ok; cb.style.opacity = ok ? "" : ".4"; cb.title = ok ? "" : "Candles are not available for this coin"; }
    const nt = $("#cpNote"); if (nt) nt.textContent = cd ? "" : V.mode === "mcap" ? "Market cap here is price × current circulating supply, so past values are an estimate." : "";
  };
  const load = async () => {
    const my = ++chartTok;
    if (V.type === "candles") {
      V.cmp = null; cpCompare = null;
      paint();
      $("#cpChart").innerHTML = `<iframe title="${esc(sym)} candlestick chart" src="ai-agent-chart?s=${encodeURIComponent(sym)}&i=1h&x=${exName}&m=spot&embed=1" style="width:100%;height:625px;border:1px solid rgba(128,128,128,.25);border-radius:14px;background:#0b130f;display:block" loading="lazy"></iframe>`;
      return;
    }
    paint();
    const cbx = $("#cpChart"); if (cbx) cbx.style.opacity = ".4";
    const s = await getSeries(c, V.r, sp);
    if (cbx) cbx.style.opacity = "";
    if (my !== chartTok || !$("#cpChart")) return;
    if (s && !cpWarm.has(c.id)) { cpWarm.add(c.id); Object.keys(CHART_RANGES).filter((k) => k !== V.r).forEach((k, i) => setTimeout(() => { getSeries(c, k, sp).catch(() => {}); }, 400 + i * 500)); }
    if (s && !s.dex && klCoin.get(c.id) && !exName) { exName = klCoin.get(c.id); paint(); }
    if (!s) {
      const stale = c.last_updated && Date.now() - new Date(c.last_updated).getTime() > 2 * 864e5;
      $("#cpChart").innerHTML = stale
        ? `<p class="muted" style="margin:8px 0 0">No live price for this coin right now. The last price we recorded was on ${esc(new Date(c.last_updated).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }))}, so the price shown above may be out of date and there is no chart.</p>`
        : `<p class="muted" style="margin:8px 0 0">This chart is not available for this coin.</p>`;
      ["cpWk", "cpRead", "cpAxis", "cpLH"].forEach((id) => { const e = $("#" + id); if (e) e.innerHTML = ""; });
      return;
    }
    cpCompare = null;
    if (s.own) { const nt0 = $("#cpNote"); if (nt0) nt0.textContent = "No exchange lists this asset, so this chart uses prices recorded by PriceCheck NG since " + new Date(s[0].t).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + "."; }
    if (V.cmp) {
      let cs = null; try { cs = await getSeries(V.cmp, V.r, []); } catch (_) {}
      if (my !== chartTok || !$("#cpChart")) return;
      if (cs && cs.length > 1) cpCompare = { n1: c.name, n2: V.cmp.name, s: cs };
      else { const nm2 = V.cmp.name; V.cmp = null; paint(); const nt = $("#cpNote"); if (nt) nt.textContent = "Could not load " + nm2 + " for this range."; }
    }
    const mc = V.mode === "mcap" && supply > 0;
    const series = s.map((o) => ({ t: o.t, p: mc ? o.p * supply : o.p, v: o.v }));
    const fm = mc ? (v) => fmtBig(v, "$") : mny;
    const nm = CHART_RANGES[V.r].name;
    const onWin = (sl) => {
      const vals = sl.map((o) => o.p);
      const lo = Math.min(...vals), hi = Math.max(...vals);
      const wd = chg((vals[vals.length - 1] / vals[0] - 1) * 100);
      $("#cpWk").innerHTML = `<span class="cp-pill ${wd.c}">${wd.t}</span> <span class="muted">over ${nm}</span>`;
      $("#cpLH").innerHTML = `<div><small>${V.r} low</small><b>${fm(lo)}</b></div><div><small>${V.r} high</small><b>${fm(hi)}</b></div>`;
    };
    const iv = CHART_RANGES[V.r].iv;
    const events = [];
    const loadOlder = cpCompare || V.r === "All" || s.dex || !klCoin.get(c.id) ? null : async (before) => { const rows = await fetchOlder(c, iv, before); return rows && rows.map((o) => ({ t: o.t, p: mc ? o.p * supply : o.p, v: o.v })); };
    mountChart(series, V.r, V.log, fm, mc, CHART_RANGES[V.r].win, onWin, loadOlder, events);
  };
  q("#cpRanges button").forEach((b) => (b.onclick = () => { V.r = b.dataset.r; load(); }));
  q("#cpMode button").forEach((b) => (b.onclick = () => { if (b.disabled) return; V.mode = b.dataset.m; if (V.mode === "mcap") V.type = "line"; load(); }));
  q("#cpType button").forEach((b) => (b.onclick = () => { if (b.disabled) return; V.type = b.dataset.t; if (V.type === "candles") V.mode = "price"; load(); }));
  const ifw = () => { const f = document.querySelector("#cpChart iframe"); try { return f && f.contentWindow.document; } catch (_) { return null; } };
  const fwd = (id) => { const d = ifw(), e = d && d.getElementById(id); if (e) e.click(); };
  const fx = $("#cpFx"), un = $("#cpUndo"), re = $("#cpRedo");
  if (fx) fx.onclick = () => fwd("fxBtn");
  const pan = (d) => { const f = document.querySelector("#cpChart iframe"); try { f.contentWindow.PCN_pan(d); } catch (_) {} };
  if (un) un.onclick = () => pan(-1);
  if (re) re.onclick = () => pan(1);
  const hist = setInterval(() => { if (!$("#cpRow2")) return clearInterval(hist); const d = ifw(); let ok = [true, true]; try { const f = document.querySelector("#cpChart iframe"); ok = f.contentWindow.PCN_panOk(); } catch (_) {} [un, re].forEach((b, k) => { if (b) b.style.opacity = ok[k] ? "" : ".4"; }); }, 500);
  const lg = $("#cpLog"); if (lg) lg.onclick = () => { if (V.cmp) return; V.log = !V.log; load(); };
  const cmpB = $("#cpCmp");
  if (cmpB) cmpB.onclick = () => {
    if (V.cmp) { V.cmp = null; load(); return; }
    coinPickSheet(async (pick) => {
      closeSheet();
      if (!pick || pick.id === c.id) return;
      let full = pick; try { const { data } = await sb.from("coins").select("*").eq("id", pick.id).maybeSingle(); if (data) full = data; } catch (_) {}
      V.cmp = full; V.log = false; load();
    });
  };
  const setB = $("#cpSet");
  if (setB) setB.onclick = () => {
    const ok = !!cpExp;
    const row = (id, label, svg) => `<button type="button" class="pf-res" data-dl="${id}"${ok ? "" : " disabled"} style="width:100%;display:flex;align-items:center;gap:12px;text-align:left">${svg}<span>${label}</span></button>`;
    const IMG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 9"/></svg>';
    const CSV = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>';
    openSheet(`<div class="sheet-head"><span></span><div><h2 id="sheetTitle">Chart</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
      <div style="display:grid;gap:8px">${row("jpg", "Download chart (.jpg)", IMG)}${row("png", "Download chart (.png)", IMG)}${row("csv", "Download price history (.csv)", CSV)}</div>
      <button type="button" class="btn ghost" data-close style="width:100%;margin-top:12px">Close</button>`);
    const out = $("#sheetBody");
    out.onclick = async (e) => {
      const b = e.target.closest("[data-dl]"); if (!b || b.disabled) return;
      const kind = b.dataset.dl;
      const nm = String(c.name || sym).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const base = `${nm}-${V.r}-${V.mode === "mcap" ? "market-cap" : "price"}`;
      try {
        if (kind === "csv") saveBlob(new Blob([chartCsv(c)], { type: "text/csv" }), base + ".csv");
        else saveBlob(await chartImage(c, kind), base + "." + kind);
        closeSheet();
      } catch (_) { b.querySelector("span").textContent = "Could not download. Try again."; }
    };
  };
  load();
}

function saveBlob(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function chartCsv(c) {
  const e = cpExp; if (!e) throw new Error("no chart");
  const lab = e.isCap ? "market_cap_usd" : "price_usd";
  return "time_utc," + lab + ",volume_usd\n" + e.all().map((o) => new Date(o.t).toISOString() + "," + o.p + "," + (Number(o.v) || 0)).join("\n") + "\n";
}
async function chartImage(c, kind) {
  const svg = document.querySelector("#cpSvg"), e = cpExp; if (!svg || !e) throw new Error("no chart");
  const dk = document.documentElement.classList.contains("dk"), bg = dk ? "#0b130f" : "#ffffff", fg = dk ? "#e6f2ea" : "#0e1a13";
  const cl = svg.cloneNode(true);
  cl.setAttribute("xmlns", "http://www.w3.org/2000/svg"); cl.setAttribute("width", 1200); cl.setAttribute("height", 800);
  cl.removeAttribute("style"); cl.setAttribute("font-family", "Arial, Helvetica, sans-serif");
  const ln = cl.querySelector("#cpLine"); if (ln) ln.remove();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(cl)], { type: "image/svg+xml" }));
  const load = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src; });
  const img = await load(url); URL.revokeObjectURL(url);
  let logo = null; try { logo = await load("logo-p.png"); } catch (_) {}
  const HT = 70, AX = 60, cv = document.createElement("canvas"); cv.width = 1200; cv.height = HT + 800 + AX;
  const g = cv.getContext("2d");
  g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = fg; g.font = "bold 34px Arial, Helvetica, sans-serif"; g.textBaseline = "middle";
  g.fillText(c.name + " to USD Chart  ·  " + e.range + (cpCompare ? "  ·  vs " + cpCompare.n2 : ""), 24, HT / 2);
  g.drawImage(img, 0, HT, 1200, 800);
  g.globalAlpha = 0.45; g.textAlign = "right"; g.font = "bold 28px Arial, Helvetica, sans-serif";
  const wy = HT + 800 * 0.74; g.fillStyle = fg; g.fillText("PriceCheck NG", 1176, wy);
  if (logo) { let src = logo; if (!dk) { src = document.createElement("canvas"); src.width = src.height = 68; const t = src.getContext("2d"); t.drawImage(logo, 0, 0, 68, 68); t.globalCompositeOperation = "source-in"; t.fillStyle = "#0a7a3d"; t.fillRect(0, 0, 68, 68); } if (!dk) g.globalAlpha = 0.85; g.drawImage(src, 1176 - g.measureText("PriceCheck NG").width - 46, wy - 21, 42, 42); }
  g.globalAlpha = 0.75; g.fillStyle = fg; g.textAlign = "center"; g.font = "26px Arial, Helvetica, sans-serif";
  document.querySelectorAll("#cpAxis > span").forEach((sp) => { const pc = parseFloat(sp.style.left); if (isFinite(pc)) g.fillText(sp.textContent, (pc / 100) * 1200, HT + 800 + AX / 2); });
  return await new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("blob"))), kind === "jpg" ? "image/jpeg" : "image/png", 0.92));
}

function mountChart(all, range, log, fm, isCap, winN, onWin, loadOlder, events) {
  let N = all.length;
  const win = winN || N, maxOf = () => Math.max(0, N - win);
  let loading = false, exhausted = !loadOlder || !winN;
  const W = 600, H = 400, T = 16, PB = Math.round(H * 0.8), VT = Math.round(H * 0.84), VB = H - 2;
  const G = "#16c784", R = "#ea3943";
  let off = 0, cur = null, raf = 0;
  cpExp = { all: () => all, isCap, range };
  $("#cpChart").innerHTML = `<div id="cpBox" style="position:relative;border:1px solid rgba(148,163,184,.3);border-radius:6px;overflow:hidden;touch-action:pan-y;user-select:none;-webkit-user-select:none">
    <div id="cpHost"></div>
    <div id="cpOpen" style="position:absolute;left:6px;top:0;transform:translateY(-50%);padding:2px 6px;border-radius:6px;background:rgba(100,116,139,.55);color:#fff;font-size:.7rem;font-weight:700;pointer-events:none;display:none"></div>
    <div id="cpTip" style="display:none;position:absolute;top:8px;z-index:2;padding:6px 10px;border-radius:9px;background:rgba(10,18,14,.94);border:1px solid rgba(148,163,184,.35);color:#e6f2ea;font-size:.82rem;line-height:1.35;white-space:nowrap;pointer-events:none"></div>
    <div id="cpLoad" style="display:none;position:absolute;left:8px;top:8px;padding:4px 10px;border-radius:12px;background:rgba(100,116,139,.7);color:#fff;font-size:.8rem;pointer-events:none">Loading older data…</div>
    <div id="cpDot" style="position:absolute;width:11px;height:11px;margin:-5.5px 0 0 -5.5px;border-radius:50%;border:2px solid #fff;visibility:hidden;pointer-events:none"></div>
    <div style="position:absolute;right:8px;bottom:22%;display:flex;align-items:center;gap:5px;opacity:.7;pointer-events:none"><span class="cpwm" style="width:24px;height:24px;display:block"></span><span style="font-weight:700;font-size:.8rem;letter-spacing:-.2px;opacity:.65">PriceCheck NG</span></div>
  </div>`;
  const box = $("#cpBox"), host = $("#cpHost"), dot = $("#cpDot"), tip = $("#cpTip"), opn = $("#cpOpen"), ax = $("#cpAxis"), lo = $("#cpLoad"), evt = $("#cpEvt"), pop = $("#cpPop");

  const lab = (sl, i, short) => {
    const dt = new Date(sl[i].t);
    if (range === "24h") return dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + (short ? "" : ", " + dt.toLocaleDateString([], { month: "short", day: "numeric" }));
    if (range === "All") return short ? String(dt.getFullYear()) : dt.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
    if (range === "1Y") return dt.toLocaleDateString([], short ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric", year: "numeric" });
    const day = dt.toLocaleDateString([], { month: "short", day: "numeric" });
    return short ? day : `${day}, ${dt.toLocaleTimeString([], { hour: "numeric" })}`;
  };
  const ticks = (sl) => {
    const t0 = sl[0].t, t1 = sl[sl.length - 1].t, span = t1 - t0, out = [];
    if (span <= 0) return "";
    const add = (t, txt) => { const pc = ((t - t0) / span) * 100; if (pc > 7 && pc < 93) out.push([pc, txt]); };
    const dm = (d) => d.toLocaleDateString([], { month: "short", day: "numeric" });
    const walk = (d, step, fmt) => { for (let g = 0; d.getTime() <= t1 && g < 60; g++) { add(d.getTime(), fmt(d)); step(d); } };
    const s0 = new Date(t0);
    if (range === "24h") { s0.setMinutes(0, 0, 0); s0.setHours(Math.ceil((s0.getHours() + (t0 % 3600000 ? 0.01 : 0)) / 6) * 6); walk(s0, (d) => d.setHours(d.getHours() + 6), (d) => (d.getHours() === 0 ? dm(d) : d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))); }
    else if (range === "1W") { s0.setHours(24, 0, 0, 0); walk(s0, (d) => d.setDate(d.getDate() + 2), dm); }
    else if (range === "1M") { s0.setHours(24, 0, 0, 0); walk(s0, (d) => d.setDate(d.getDate() + 7), dm); }
    else if (range === "1Y") { s0.setDate(1); s0.setHours(0, 0, 0, 0); s0.setMonth(s0.getMonth() + 1); walk(s0, (d) => d.setMonth(d.getMonth() + 3), (d) => (d.getMonth() === 0 ? String(d.getFullYear()) : d.toLocaleDateString([], { month: "short" }))); }
    else { const yrs = span / 31557600000; s0.setMonth(0, 1); s0.setHours(0, 0, 0, 0); s0.setFullYear(s0.getFullYear() + 1); walk(s0, (d) => d.setFullYear(d.getFullYear() + (yrs > 8 ? 2 : 1)), (d) => String(d.getFullYear())); }
    if (out.length < 2) return [0.1, 0.37, 0.63, 0.9].map((fr) => `<span style="position:absolute;left:${(fr * 100).toFixed(1)}%;transform:translateX(-50%);white-space:nowrap">${lab(sl, Math.min(sl.length - 1, Math.round(fr * (sl.length - 1))), true)}</span>`).join("");
    const keep = out.length > 5 ? out.filter((_, i) => i % Math.ceil(out.length / 4) === 0) : out;
    return keep.map(([pc, txt]) => `<span style="position:absolute;left:${pc.toFixed(1)}%;transform:translateX(-50%);white-space:nowrap">${txt}</span>`).join("");
  };

  const DOC = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>';
  const HIST = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/></svg>';
  let shown = [], openG = -1;
  function drawEvt(sl) {
    if (!evt) return;
    if (pop) pop.innerHTML = "";
    openG = -1;
    const t0 = sl[0].t, t1 = sl[sl.length - 1].t, span = t1 - t0 || 1;
    const vis = (events || []).filter((e) => e.t >= t0 && e.t <= t1).sort((a, b) => a.t - b.t);
    // stories on the left quarter are hidden (the pill lives there); the rest merge until the icons are at least 20% apart
    const cl = [];
    vis.forEach((e) => {
      const pc = ((e.t - t0) / span) * 100;
      if (pc <= 26 || pc >= 96) return;
      const last = cl[cl.length - 1];
      if (last && pc - last.pc < 20) { last.pc = (last.pc * last.items.length + pc) / (last.items.length + 1); last.items.push(e); }
      else cl.push({ pc, items: [e] });
    });
    shown = [];
    if (off <= 0) { evt.innerHTML = ""; evt.style.height = "0"; evt.style.marginTop = "0"; return; }
    evt.style.height = "40px"; evt.style.marginTop = "8px";
    evt.innerHTML = `<button type="button" id="cpPill" aria-label="Back to latest" style="position:absolute;left:0;top:4px;display:flex;align-items:center;gap:6px;height:32px;padding:0 12px 0 10px;border:0;border-radius:16px;background:rgba(100,116,139,.35);color:inherit;font-weight:700;font-size:.85rem">${HIST}Latest</button>`;
    const pl = evt.querySelector("#cpPill"); if (pl) pl.onclick = () => { if (off > 0) { off = 0; render(); } };
  }
  const pctF = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0) + "%";
  function renderCmp(sl, n, sp) {
    const cs = cpCompare.s, b0p = sp[0];
    const pa = sp.map((v) => (v / b0p - 1) * 100);
    const gap = n > 1 ? (sl[n - 1].t - sl[0].t) / (n - 1) : 0;
    let j = 0;
    const raw = sl.map((o) => {
      if (o.t < cs[0].t - gap) return null;
      while (j < cs.length - 1 && Math.abs(cs[j + 1].t - o.t) <= Math.abs(cs[j].t - o.t)) j++;
      return cs[j].p;
    });
    const b0 = raw.find((v) => v != null);
    const pb = raw.map((v) => (v == null || !b0 ? null : (v / b0 - 1) * 100));
    const vals = pa.concat(pb.filter((v) => v != null)); vals.push(0);
    let min = Math.min(...vals), max = Math.max(...vals);
    const pad = (max - min) * 0.06 || 1; min -= pad; max += pad;
    const rng = max - min;
    const x = (i) => (n > 1 ? (i / (n - 1)) * W : 0);
    const yp = (p) => T + (1 - (p - min) / rng) * (PB - T);
    const C1 = "#3861fb", C2 = "#f7931a";
    const line = (arr, col) => { const pts = arr.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${yp(v).toFixed(1)}`)).filter(Boolean).join(" "); return pts ? `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` : ""; };
    let grid = "";
    for (let k = 1; k <= 3; k++) { const fr = k / 4, yy = T + (1 - fr) * (PB - T); grid += `<line x1="0" x2="${W}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#94a3b8" stroke-opacity=".16"/><text x="${W - 6}" y="${(yy - 6).toFixed(1)}" font-size="27" text-anchor="end" fill="#94a3b8">${pctF(min + rng * fr)}</text>`; }
    const vs = sl.map((o) => Number(o.v) || 0), vmax = Math.max(...vs);
    let bars = "";
    if (vmax > 0) { const bw = Math.max(1.2, W / n); bars = vs.map((v, i) => (v > 0 ? `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(VB - (v / vmax) * (VB - VT - 2)).toFixed(1)}" width="${bw.toFixed(1)}" height="${((v / vmax) * (VB - VT - 2)).toFixed(1)}"/>` : "")).join(""); }
    const y0 = yp(0);
    host.innerHTML = `<svg id="cpSvg" class="cp-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${range} comparison chart" style="display:block;width:100%;height:auto;aspect-ratio:${W}/${H}">
      ${grid}
      <line x1="0" x2="${W}" y1="${VT}" y2="${VT}" stroke="#94a3b8" stroke-opacity=".3"/>
      <g fill="#5b6fb5" opacity=".5">${bars}</g>
      <line x1="0" x2="${W}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="#94a3b8" stroke-dasharray="2 4" stroke-opacity=".8" vector-effect="non-scaling-stroke"/>
      ${line(pb, C2)}${line(pa, C1)}
      <line id="cpLine" x1="0" x2="0" y1="${T}" y2="${VB}" stroke="#94a3b8" stroke-width="1" visibility="hidden" vector-effect="non-scaling-stroke"/>
    </svg><div style="position:absolute;left:8px;top:8px;display:flex;gap:10px;font-size:.78rem;font-weight:700;pointer-events:none"><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${C1};margin-right:4px"></i>${esc(cpCompare.n1)}</span><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${C2};margin-right:4px"></i>${esc(cpCompare.n2)}</span></div>`;
    dot.style.background = C1; opn.style.display = "none";
    cur = { sl, n, sp, vs, x, y: (v) => yp((v / b0p - 1) * 100), cmp: { pa, pb, C1, C2 } };
    if (ax) ax.innerHTML = ticks(sl);
    drawEvt(sl);
    if (onWin) onWin(sl);
    show(n - 1, false);
    ensure();
  }
  function render() {
    const sl = all.slice(Math.max(0, N - win - off), N - off), n = sl.length, sp = sl.map((o) => o.p);
    if (cpCompare && cpCompare.s) return renderCmp(sl, n, sp);
    const useLog = log && sp.every((v) => v > 0);
    const f = useLog ? Math.log : (v) => v;
    const fv = sp.map(f);
    let min = Math.min(...fv), max = Math.max(...fv);
    const pad = (max - min) * 0.06 || Math.abs(max) * 0.005 || 1; min -= pad; max += pad;
    const rng = max - min;
    const x = (i) => (n > 1 ? (i / (n - 1)) * W : 0);
    const y = (v) => T + (1 - (f(v) - min) / rng) * (PB - T);
    const ref = Math.min(PB, Math.max(T, y(sp[0])));
    const up = sp[n - 1] >= sp[0];
    const pts = sp.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
    const area = `M${pts.split(" ").join(" L")} L${x(n - 1).toFixed(1)},${ref.toFixed(1)} L0,${ref.toFixed(1)} Z`;
    let grid = "";
    for (let k = 1; k <= 3; k++) {
      const fr = k / 4, val = useLog ? Math.exp(min + rng * fr) : min + rng * fr, yy = T + (1 - fr) * (PB - T);
      grid += `<line x1="0" x2="${W}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#94a3b8" stroke-opacity=".16"/><text x="${W - 6}" y="${(yy - 6).toFixed(1)}" font-size="27" text-anchor="end" fill="#94a3b8">${axFmt(val, isCap)}</text>`;
    }
    const vs = sl.map((o) => Number(o.v) || 0), vmax = Math.max(...vs);
    let bars = "";
    if (vmax > 0) {
      const bw = Math.max(1.2, W / n);
      bars = vs.map((v, i) => (v > 0 ? `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${(VB - (v / vmax) * (VB - VT - 2)).toFixed(1)}" width="${bw.toFixed(1)}" height="${((v / vmax) * (VB - VT - 2)).toFixed(1)}"/>` : "")).join("");
    }
    host.innerHTML = `<svg id="cpSvg" class="cp-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${range} price chart" style="display:block;width:100%;height:auto;aspect-ratio:${W}/${H}">
      <defs>
        <linearGradient id="cgU" gradientUnits="userSpaceOnUse" x1="0" y1="${T}" x2="0" y2="${ref.toFixed(1)}"><stop offset="0" stop-color="${G}" stop-opacity=".4"/><stop offset="1" stop-color="${G}" stop-opacity=".02"/></linearGradient>
        <linearGradient id="cgD" gradientUnits="userSpaceOnUse" x1="0" y1="${ref.toFixed(1)}" x2="0" y2="${PB}"><stop offset="0" stop-color="${R}" stop-opacity=".02"/><stop offset="1" stop-color="${R}" stop-opacity=".4"/></linearGradient>
        <clipPath id="cpUp"><rect x="0" y="0" width="${W}" height="${ref.toFixed(1)}"/></clipPath>
        <clipPath id="cpDn"><rect x="0" y="${ref.toFixed(1)}" width="${W}" height="${H}"/></clipPath>
      </defs>
      ${grid}
      <line x1="0" x2="${W}" y1="${VT}" y2="${VT}" stroke="#94a3b8" stroke-opacity=".3"/>
      <g fill="#5b6fb5" opacity=".5">${bars}</g>
      <path d="${area}" fill="url(#cgU)" clip-path="url(#cpUp)"/>
      <path d="${area}" fill="url(#cgD)" clip-path="url(#cpDn)"/>
      <polyline points="${pts}" fill="none" stroke="${G}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#cpUp)" vector-effect="non-scaling-stroke"/>
      <polyline points="${pts}" fill="none" stroke="${R}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" clip-path="url(#cpDn)" vector-effect="non-scaling-stroke"/>
      <line x1="0" x2="${W}" y1="${ref.toFixed(1)}" y2="${ref.toFixed(1)}" stroke="#94a3b8" stroke-dasharray="2 4" stroke-opacity=".8" vector-effect="non-scaling-stroke"/>
      <line id="cpLine" x1="0" x2="0" y1="${T}" y2="${VB}" stroke="#94a3b8" stroke-width="1" visibility="hidden" vector-effect="non-scaling-stroke"/>
    </svg>`;
    dot.style.background = up ? G : R;
    opn.textContent = axFmt(sp[0], isCap); opn.style.display = "block"; opn.style.top = ((Math.min(PB - 12, Math.max(T + 12, ref)) / H) * 100).toFixed(2) + "%";
    cur = { sl, n, sp, vs, x, y };
    if (ax) ax.innerHTML = ticks(sl);
    drawEvt(sl);
    if (onWin) onWin(sl);
    show(n - 1, false);
    ensure();
  }
  async function ensure() {
    if (exhausted || loading || N - win - off > win * 0.3) return;
    loading = true; lo.style.display = "block";
    let more = null;
    try { more = await loadOlder(all[0].t); } catch (_) {}
    loading = false; lo.style.display = "none";
    if (!box.isConnected) return;
    const first = all[0].t, add = (more || []).filter((o) => o.t < first);
    if (!add.length) { exhausted = true; if (maxOf() === 0) render(); return; }
    all = add.concat(all); N = all.length;
    render();
  }
  function show(i, active) {
    if (!cur) return;
    const { sl, n, sp, vs, x, y } = cur;
    if (active) {
      const lx = (x(i) / W) * 100;
      if (cur.cmp) { const k = cur.cmp, d = (a, nm, col) => `<span style="color:${col}">●</span> ${esc(nm)} <b>${a == null ? "–" : pctF(a)}</b>`; tip.innerHTML = `${d(k.pa[i], cpCompare.n1, k.C1)}<br>${d(k.pb[i], cpCompare.n2, k.C2)}<br><span style="opacity:.75">${lab(sl, i)}</span>`; }
      else tip.innerHTML = `<b style="font-size:1rem">${fm(sp[i])}</b><br><span style="opacity:.75">${lab(sl, i)}${vs[i] > 0 ? " · Vol " + fmtBig(vs[i], "$") : ""}</span>`;
      tip.style.display = "block";
      tip.style.left = lx + "%";
      tip.style.transform = lx > 55 ? "translateX(calc(-100% - 12px))" : "translateX(12px)";
    } else tip.style.display = "none";
    const ln = host.querySelector("#cpLine"), v = active ? "visible" : "hidden";
    if (ln) { ln.setAttribute("visibility", v); if (active) { ln.setAttribute("x1", x(i)); ln.setAttribute("x2", x(i)); } }
    dot.style.visibility = v;
    if (active) { dot.style.left = (x(i) / W) * 100 + "%"; dot.style.top = (y(sp[i]) / H) * 100 + "%"; }
  }
  const at = (e) => {
    const r = host.getBoundingClientRect();
    const fr = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    show(Math.round(fr * (cur.n - 1)), true);
  };
  let down = false, mode = null, sx = 0, so = 0, timer = 0, last = null;
  const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); };
  box.addEventListener("pointerdown", (e) => {
    if (e.target.closest("#cpLatest")) return;
    down = true; mode = null; sx = e.clientX; so = off; last = e; clearTimeout(timer);
    if (maxOf() > 0 || !exhausted) timer = setTimeout(() => { if (down && !mode) { mode = "cross"; at(last); } }, 320);
    else { mode = "cross"; at(e); }
  });
  box.addEventListener("pointermove", (e) => {
    last = e;
    if (!down) { if (e.pointerType === "mouse") at(e); return; }
    if (mode === "cross") { at(e); return; }
    if ((maxOf() > 0 || !exhausted) && (mode === "pan" || Math.abs(e.clientX - sx) > 8)) {
      if (mode !== "pan") { mode = "pan"; clearTimeout(timer); try { box.setPointerCapture(e.pointerId); } catch (_) {} }
      const no = Math.max(0, Math.min(maxOf(), so + Math.round(((e.clientX - sx) / box.clientWidth) * win)));
      if (no !== off) { off = no; redraw(); }
    }
  });
  const end = () => { down = false; mode = null; clearTimeout(timer); if (cur) show(cur.n - 1, false); };
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", end);
  box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") end(); });
  render();
}

function alertForm(c) {
  const sym = c.symbol.toUpperCase();
  let cur = "usd";
  const second = state.cur.toLowerCase();
  const sm = CURRENCIES[state.cur];
  const price = () => Number(cur === "usd" ? c.price_usd : secondPrice(c, cur.toUpperCase()));
  openSheet(`
    <div class="sheet-head">
      <img class="logo lg" src="${esc(c.image_url || "")}" alt="" width="48" height="48">
      <div><h2 id="sheetTitle">${esc(sym)} price alert</h2><p class="muted" id="curNow"></p></div>
      <button class="x" type="button" data-close aria-label="Close">×</button>
    </div>
    <div class="seg" role="group" aria-label="Currency">
      <button type="button" data-cur="usd" aria-pressed="true">🇺🇸 USD</button>
      ${state.cur === "USD" ? "" : `<button type="button" data-cur="${second}" aria-pressed="false">${sm.flag} ${state.cur}</button>`}
    </div>
    <label class="field"><span>Target price</span>
      <input id="target" inputmode="decimal" autocomplete="off" placeholder="Enter price"></label>
    <p class="hint" id="hint">Enter the price you want to be alerted at.</p>
    ${state.pushOn ? "" : `<p class="hint">Alerts are sent through Telegram. Connect it first in the Alerts tab.</p>`}
    <p class="err" id="err" hidden></p>
    <button class="btn" type="button" id="saveAlert">Create alert</button>`);

  const hint = $("#hint");
  const parse = () => parseFloat(($("#target").value || "").replace(/,/g, ""));
  const refresh = () => {
    $("#curNow").textContent = `Current price: ${fmtCur(price(), cur)}`;
    const t = parse();
    if (!(t > 0)) {
      hint.textContent = "Enter the price you want to be alerted at.";
      return;
    }
    const p = price();
    if (t === p) {
      hint.textContent = "That is the current price. Pick a higher or lower target.";
      return;
    }
    const pct = (t / p - 1) * 100;
    hint.textContent = `We’ll alert you when ${sym} ${t > p ? "rises to" : "falls to"} ${fmtCur(t, cur)} (${pct > 0 ? "+" : ""}${pct.toFixed(2)}% from now).`;
  };
  refresh();
  $("#target").addEventListener("input", refresh);
  document.querySelectorAll("[data-cur]").forEach((b) => {
    b.onclick = () => {
      cur = b.dataset.cur;
      document.querySelectorAll("[data-cur]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      refresh();
    };
  });
  $("#saveAlert").onclick = async () => {
    const err = $("#err");
    err.hidden = true;
    const t = parse();
    const p = price();
    if (!(t > 0)) return showErr(err, "Enter a target price greater than zero.");
    if (t === p) return showErr(err, "Target price equals the current price.");
    if (!state.user) return authSheet("in", "Sign in to save your alert.");
    if (!state.user.email_confirmed_at) return showErr(err, "Confirm your email first. Check your inbox for the confirmation link.");
    if (needsIosInstall()) return showErr(err, IOS_MSG);
    if (!(await ensurePush())) return showErr(err, NEED_PUSH_MSG);
    const btn = $("#saveAlert");
    btn.disabled = true;
    btn.textContent = "Saving…";
    const { error } = await sb.from("price_alerts").insert({
      user_id: state.user.id,
      coin_id: c.id,
      target_price: t,
      currency: cur,
      direction: t > p ? "above" : "below",
    });
    if (error) {
      btn.disabled = false;
      btn.textContent = "Create alert";
      if (/limit/i.test(error.message || "")) return showErr(err, `You can have up to ${PRICE_ALERT_LIMIT} active coin price alerts. Cancel one first.`);
      if (error.code === "42501") {
        const { data: fl } = await sb.from("user_flags").select("banned,alerts_blocked").maybeSingle();
        if (fl && (fl.banned || fl.alerts_blocked)) return showErr(err, "Alerts are turned off for your account.");
        const { data: hp } = await sb.rpc("has_push");
        return showErr(err, hp === false ? NEED_PUSH_MSG : "Confirm your email before setting alerts.");
      }
      return showErr(err, "Could not save the alert. Please try again.");
    }
    if ($("#alerts")) renderAlerts();
    alertDone(c, t, cur, t > p);
  };
}
const showErr = (el, msg) => {
  el.textContent = msg;
  el.hidden = false;
};

function alertDone(c, t, cur, up) {
  const sym = c.symbol.toUpperCase();
  openSheet(`
    <div class="done">
      <div class="big">✅</div>
      <h2 id="sheetTitle">Alert set</h2>
      <p>We’ll notify you when ${esc(sym)} ${up ? "rises to" : "falls to"} ${esc(fmtCur(t, cur))}.</p>
      ${state.pushOn ? "" : `<button class="btn" type="button" id="pushBtn">Connect Telegram</button><div style="height:10px"></div>`}
      <button class="btn ghost" type="button" data-close>Done</button>
    </div>`);
  const pb = $("#pushBtn");
  if (pb) pb.onclick = async () => {
    if (await enablePush()) closeSheet();
  };
}

/* ---------- auth ---------- */
function authSheet(mode = "in", msg = "") {
  openSheet(`
    <div class="sheet-head">
      <span></span><div><h2 id="sheetTitle">Sign in</h2></div>
      <button class="x" type="button" data-close aria-label="Close">×</button>
    </div>
    ${msg ? `<p class="hint" style="margin-top:0">${esc(msg)}</p>` : ""}
    <button class="btn google" type="button" id="googleBtn">
      <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
      Continue with Google
    </button>
    <p class="hint" style="text-align:center;margin:14px 0">or use your email</p>
    <form id="emailForm" novalidate>
      <label class="field"><span>Email</span><input id="emailIn" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" required></label>
      <div id="cfBox" style="margin:6px 0"></div>
      <button class="btn" type="submit" id="emailBtn">Email me a code</button>
    </form>
    <form id="codeForm" novalidate hidden>
      <p class="hint" id="codeMsg" style="margin-top:0"></p>
      <label class="field"><span>Code from your email</span><input id="codeIn" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="12345678" required></label>
      <button class="btn" type="submit" id="codeBtn">Verify and sign in</button>
      <p style="text-align:center;margin:14px 0 0;font-size:14px"><button type="button" id="codeBack" style="background:none;border:0;padding:6px 8px;font:inherit;font-weight:700;color:var(--green);text-decoration:underline;cursor:pointer">Use a different email</button></p>
    </form>
    <p class="err" id="err" hidden></p>
    <p class="hint" style="text-align:center;margin-top:14px">New here? Pick Google or email and your account is created automatically. No password needed.</p>`);
  $("#googleBtn").onclick = async () => {
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + "/" } });
    if (error) showErr($("#err"), "Google sign-in is not available right now. Please try again in a moment.");
  };
  let mail = "";
  $("#emailForm").onsubmit = async (e) => {
    e.preventDefault();
    mail = $("#emailIn").value.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(mail)) return showErr($("#err"), "Enter a valid email address.");
    $("#err").hidden = true;
    $("#emailBtn").disabled = true;
    $("#emailBtn").textContent = "Sending…";
    const captchaToken_ = await captchaToken($("#cfBox"));
    const { error } = await sb.auth.signInWithOtp({ email: mail, options: captchaToken_ ? { shouldCreateUser: true, captchaToken: captchaToken_ } : { shouldCreateUser: true } });
    $("#emailBtn").disabled = false;
    $("#emailBtn").textContent = "Email me a code";
    if (error) return showErr($("#err"), /rate|second|limit/i.test(error.message) ? "Please wait a minute before asking for another code." : /permanent email|already has an account/i.test(error.message) ? error.message : /captcha/i.test(error.message) ? "Could not confirm you are human. Please try again. (" + (captchaToken_ ? "server: " + error.message : "Cloudflare: " + (window.__tsErr || "no token")) + ")" : "Could not send the code. Check the email and try again.");
    $("#err").hidden = true;
    $("#emailForm").hidden = true;
    $("#codeForm").hidden = false;
    $("#codeMsg").textContent = "We sent a code to " + mail + ". It can take a minute. Check your spam folder too.";
    $("#codeIn").focus();
  };
  $("#codeForm").onsubmit = async (e) => {
    e.preventDefault();
    const token = $("#codeIn").value.replace(/\D/g, "");
    if (token.length < 6) return showErr($("#err"), "Enter the code from your email.");
    $("#err").hidden = true;
    $("#codeBtn").disabled = true;
    const { error } = await sb.auth.verifyOtp({ email: mail, token, type: "email" });
    $("#codeBtn").disabled = false;
    if (error) return showErr($("#err"), "That code is wrong or expired. Try again or ask for a new one.");
    closeSheet();
    toast("Signed in");
    route();
  };
  $("#codeBack").onclick = () => {
    $("#codeForm").hidden = true;
    $("#emailForm").hidden = false;
    $("#err").hidden = true;
  };
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-auth]")) authSheet("in");
});

function recoverySheet() {
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">New password</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <form id="pwForm" novalidate>
      <label class="field"><span>New password</span><input id="npw" type="password" autocomplete="new-password" minlength="8" required></label>
      <p class="err" id="err" hidden></p>
      <button class="btn" type="submit">Save password</button>
    </form>`);
  $("#pwForm").onsubmit = async (e) => {
    e.preventDefault();
    const pw = $("#npw").value;
    if (pw.length < 8) return showErr($("#err"), "Password must be at least 8 characters.");
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) return showErr($("#err"), error.message);
    closeSheet();
    toast("Password updated");
  };
}

/* ---------- alerts view ---------- */
async function renderAlerts() {
  if (!state.user) {
    view.innerHTML = gate("Sign in to set and manage your alerts.");
    return;
  }
  acctCss();
  await loadPlan();
  if (!$("#alerts")) {
    view.innerHTML = `<section class="page"><h1>Alerts</h1><div id="alerts" class="list">${skeleton(3)}</div></section>${footer()}`;
  }
  const [pa, po, pp, pt, ps] = await Promise.all([
    sb
      .from("price_alerts")
      .select("id,target_price,currency,direction,status,created_at,triggered_at,coins(name,symbol,image_url)")
      .order("created_at", { ascending: false }),
    sb.from("portfolio_alerts").select("id,target_value,currency,direction,status,created_at,triggered_at").order("created_at", { ascending: false }),
    sb
      .from("percent_alerts")
      .select("id,pct,base_price,direction,status,created_at,triggered_at,coins(name,symbol,image_url)")
      .order("created_at", { ascending: false }),
    sb.from("token_alerts").select("id,chain,symbol,name,target_price,direction,status,created_at,triggered_at").order("created_at", { ascending: false }),
    sb.from("ai_schedules").select("id,title,freq,run_at,status,last_run_at,created_at").order("created_at", { ascending: false }),
  ]);
  const box = $("#alerts");
  if (!box) return;
  if (pa.error) {
    box.innerHTML = emptyBox("Could not load alerts", "Check your connection and try again.");
    return;
  }
  const items = [...(pa.data || []).map((a) => ({ kind: "price", a })), ...(po.data || []).map((a) => ({ kind: "portfolio", a })), ...(pp.data || []).map((a) => ({ kind: "percent", a })), ...(pt.data || []).map((a) => ({ kind: "token", a })), ...(ps.data || []).map((a) => ({ kind: "sched", a }))].sort(
    (x, y) => new Date(y.a.created_at) - new Date(x.a.created_at)
  );
  lastAlertItems = items;
  if (!items.length) {
    box.innerHTML = emptyBox("No alerts yet", "Open any coin and tap Set price alert, or use AI Alerts from the menu.");
    return;
  }
  const pfActive = (po.data || []).filter((a) => a.status === "active").length;
  const cnt = (arr) => (arr || []).filter((a) => a.status === "active").length;
  const countLine = `<p class="muted" style="margin:0;padding:12px 14px;font-size:.88rem;border-bottom:1px solid rgba(127,127,127,.18)">Active: coin ${cnt(pa.data)}/${PRICE_ALERT_LIMIT} · move ${cnt(pp.data)}/${PCT_ALERT_LIMIT} · portfolio ${pfActive}/${PORTFOLIO_ALERT_LIMIT}${(pt.data || []).length ? ` · token ${cnt(pt.data)}` : ""}</p>`;
  box.innerHTML =
    countLine +
    items
      .map(({ kind, a }) => {
        const when = a.status === "triggered" ? `Triggered ${ago(a.triggered_at)}` : `Created ${ago(a.created_at)}`;
        const del = `<button class="link" data-act="delete" data-aid="${a.id}" data-kind="${kind}">Delete</button>`;
        const act =
          kind === "sched"
            ? (a.status === "active"
                ? `<button class="link" data-act="pause" data-aid="${a.id}" data-kind="${kind}">Pause</button>`
                : a.status === "paused"
                  ? `<button class="link" data-act="resume" data-aid="${a.id}" data-kind="${kind}">Resume</button>`
                  : "") + del
            : a.status === "active"
              ? `<button class="link" data-act="cancel" data-aid="${a.id}" data-kind="${kind}">Cancel</button>`
              : del;
        const chip = `<span class="chip ${a.status}">${a.status[0].toUpperCase() + a.status.slice(1)}</span>`;
        if (kind === "sched") {
          const fq = a.freq === "daily" ? "Every day" : a.freq === "weekly" ? "Every week" : "Once";
          const nx = a.status === "active" ? ` · next ${new Date(a.run_at).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : a.status === "paused" ? " · paused" : "";
          return `<div class="alert">
            <div class="logo" aria-hidden="true" style="display:flex;align-items:center;justify-content:center;background:#effcf3;border-radius:50%;font-size:20px;width:40px;height:40px">🤖</div>
            <div class="meta"><b>${esc(a.title)}</b><span>AI alert · ${fq}${nx}${a.last_run_at ? " · last sent " + ago(a.last_run_at) : ""}</span></div>
            <div class="acts">${chip}${act}</div>
          </div>`;
        }
        if (kind === "portfolio") {
          return `<div class="alert">
            <div class="logo" aria-hidden="true" style="display:flex;align-items:center;justify-content:center;background:#effcf3;border-radius:50%;font-size:20px;width:40px;height:40px">📊</div>
            <div class="meta"><b>Portfolio ${a.direction === "above" ? "rises to" : "falls to"} ${esc(fmtCur(a.target_value, a.currency))}</b><span>${when}</span></div>
            <div class="acts">${chip}${act}</div>
          </div>`;
        }
        if (kind === "percent") {
          const psym = (a.coins?.symbol || "").toUpperCase();
          const pv = Number(a.pct);
          const verb = a.direction === "up" ? "rises" : a.direction === "down" ? "falls" : "moves";
          return `<div class="alert">
            <img class="logo" src="${esc(a.coins?.image_url || "")}" alt="" loading="lazy" width="40" height="40">
            <div class="meta"><b>${esc(psym)} ${verb} ${pv}%</b><span>From ${esc(fmtUsd(Number(a.base_price)))} · ${when}</span></div>
            <div class="acts">${chip}${act}</div>
          </div>`;
        }
        if (kind === "token") {
          const tsym = (a.symbol || a.name || "Token").toUpperCase();
          const tstat = a.status === "paused" ? ` · pool not found` : "";
          return `<div class="alert">
            <div class="logo" aria-hidden="true" style="display:flex;align-items:center;justify-content:center;background:#effcf3;border-radius:50%;font-size:20px;width:40px;height:40px">🔍</div>
            <div class="meta"><b>${esc(tsym)} ${a.direction === "above" ? "rises to" : "falls to"} ${esc(fmtUsd(Number(a.target_price)))}</b><span>${esc(a.chain)} token · ${when}${tstat}</span></div>
            <div class="acts">${chip}${act}</div>
          </div>`;
        }
        const sym = (a.coins?.symbol || "").toUpperCase();
        return `<div class="alert">
          <img class="logo" src="${esc(a.coins?.image_url || "")}" alt="" loading="lazy" width="40" height="40">
          <div class="meta"><b>${esc(sym)} ${a.direction === "above" ? "rises to" : "falls to"} ${esc(fmtCur(a.target_price, a.currency))}</b><span>${when}</span></div>
          <div class="acts">${chip}${act}</div>
        </div>`;
      })
      .join("") +
    `<div style="padding:12px 14px"><button class="ac-btn" type="button" data-export="alerts">⬇ Download alerts history (CSV)</button></div>` +
    referralCardHtml();
  box.onclick = async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const aid = b.dataset.aid;
    const kind = b.dataset.kind;
    const table = kind === "portfolio" ? "portfolio_alerts" : kind === "percent" ? "percent_alerts" : kind === "token" ? "token_alerts" : kind === "sched" ? "ai_schedules" : "price_alerts";
    if (b.dataset.act === "pause" || b.dataset.act === "resume") {
      const { error: er } = await sb.rpc("set_ai_schedule_status", { p_id: aid, p_status: b.dataset.act === "pause" ? "paused" : "active" });
      if (er) return toast(/past/i.test(er.message || "") ? "That time has passed. Delete it and create a new one." : "Could not change it. Please try again.");
      return renderAlerts();
    }
    if (b.dataset.act === "cancel") {
      const { error: er } =
        kind === "percent" ? await sb.from(table).delete().eq("id", aid) : await sb.from(table).update({ status: "cancelled" }).eq("id", aid);
      if (er) return toast("Could not cancel the alert.");
    } else {
      if (!confirm("Delete this alert?")) return;
      const { error: er } = await sb.from(table).delete().eq("id", aid);
      if (er) return toast("Could not delete the alert.");
    }
    renderAlerts();
  };
}

function newAlertSheet() {
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">New alert</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <button class="btn" type="button" id="naCoin">🪙 Coin price alert</button>
    <p class="hint" style="margin-top:6px">Get notified when one coin reaches a price.</p>
    <div style="height:10px"></div>
    <button class="btn ghost" type="button" id="naPf">📊 Portfolio alert</button>
    <p class="hint" style="margin-top:6px">Get notified when your total portfolio value reaches an amount.</p>
    <div style="height:10px"></div>
    <button class="btn ghost" type="button" id="naPct">📈 Percent move alert</button>
    <p class="hint" style="margin-top:6px">Get notified when a coin moves up or down by a percent, like BTC drops 5%.</p>`);
  $("#naCoin").onclick = () => coinPickSheet();
  $("#naPct").onclick = () => coinPickSheet(percentAlertSheet);
  $("#naPf").onclick = async () => {
    const { data, error } = await sb.from("portfolio_holdings").select("amount,coins(price_usd)");
    if (error) return toast("Could not load your portfolio. Please try again.");
    let total = 0;
    for (const r of data || []) total += Number(r.amount) * Number(r.coins?.price_usd || 0);
    if (!(total > 0)) {
      closeSheet();
      toast("Add a holding in Portfolio first");
      location.hash = "#portfolio";
      return;
    }
    pf.total = total;
    portfolioAlertSheet();
  };
}

function coinPickSheet(next) {
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">Pick a coin</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <label class="field"><span>Coin</span><input id="cpSearch" type="search" autocomplete="off" placeholder="Search Bitcoin, ETH, Solana…"></label>
    <div id="cpResults"></div>`);
  const go = async () => {
    const input = $("#cpSearch");
    if (!input) return;
    const term = input.value.replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim();
    let q = sb.from("coins").select("id,symbol,name,image_url,price_usd,price_ngn").order("market_cap_rank", { ascending: true, nullsFirst: false }).limit(8);
    if (term) q = q.or(`name.ilike.%${term}%,symbol.ilike.%${term}%`);
    const { data } = await q;
    const out = $("#cpResults");
    if (!out) return;
    out.innerHTML = (data || []).length
      ? data.map((c) => `<button type="button" class="pf-res" data-pick="${esc(c.id)}"><img class="logo" src="${esc(c.image_url || "")}" alt="" width="32" height="32"><span><b>${esc(c.name)}</b> <span class="muted">${esc(c.symbol.toUpperCase())}</span></span></button>`).join("")
      : `<p class="muted">No coins found.</p>`;
    out.onclick = (e) => {
      const b = e.target.closest("[data-pick]");
      if (!b) return;
      const coin = data.find((c) => c.id === b.dataset.pick);
      if (coin) (next || alertForm)(coin);
    };
  };
  $("#cpSearch").addEventListener("input", debounce(go, 250));
  go();
}

/* ---------- portfolio ---------- */
const pf = { rows: [], open: new Set(), alerts: [], total: 0 };
const fmtAmt = (n) => Number(n).toLocaleString("en-US", { maximumFractionDigits: 8 });
const signedUsd = (n) => (n >= 0 ? "+" : "−") + mny(Math.abs(n));

function addPortfolioTab() {
  const src = document.querySelector('.tabs a[data-tab="alerts"]');
  if (!src || document.querySelector('.tabs a[data-tab="portfolio"]')) return;
  const t = src.cloneNode(true);
  t.setAttribute("href", "#portfolio");
  t.dataset.tab = "portfolio";
  t.classList.remove("on");
  const svg = t.querySelector("svg");
  if (svg) svg.innerHTML = '<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>';
  const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    if (n.nodeValue.trim()) {
      n.nodeValue = "Portfolio";
      break;
    }
  }
  const bar = src.parentElement;
  bar.style.display = "grid";
  bar.style.gridAutoFlow = "column";
  bar.style.gridAutoColumns = "1fr";
  src.before(t);
}

// Empty (or signed-out) watchlist: show the top coins as cards with a + button.
async function paintWatchSuggest(list, id) {
  list.innerHTML = emptyBox("Add coins to your watchlist", "Tap + on a coin below, or search for more.");
  const { data: sg } = await sb.from("coins").select(COLS_BASE + ",sparkline").not("market_cap_rank", "is", null).order("market_cap_rank", { ascending: true }).limit(8);
  if (id !== state.req || !$("#list") || state.watch.size) return;
  if (sg && sg.length) {
    for (const c of sg) state.coinMap.set(c.id, c);
    state.coins = sg;
    list.innerHTML = emptyBox("Add coins to your watchlist", "Tap + on a coin below, or search for more.") + '<div class="wsug">' + sg.map(wCard).join("") + "</div>";
  }
}

// Suggestion card for an empty watchlist: name, price, 24h change, small 7-day line and a + button.
function wCard(c) {
  const sp = Array.isArray(c.sparkline) ? c.sparkline.map(Number).filter((v) => isFinite(v) && v > 0) : [];
  const ch = Number(c.change_24h_pct);
  const up = !(ch < 0);
  let svg = "";
  if (sp.length >= 10) {
    const W = 320, H = 56, mn = Math.min(...sp), mx = Math.max(...sp), rg = mx - mn || 1;
    const step = Math.max(1, Math.floor(sp.length / 50));
    const pts = [];
    for (let i = 0; i < sp.length; i += step) pts.push(((i / (sp.length - 1)) * W).toFixed(1) + "," + (H - 3 - ((sp[i] - mn) / rg) * (H - 6)).toFixed(1));
    pts.push(W + "," + (H - 3 - ((sp[sp.length - 1] - mn) / rg) * (H - 6)).toFixed(1));
    svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(" ")}" fill="none" stroke="${sp[sp.length - 1] >= sp[0] ? "#16a34a" : "#dc2626"}" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
  }
  return `<div class="wcard" data-id="${esc(c.id)}" role="button" tabindex="0">
    <div class="wc-top"><img class="logo" src="${esc(c.image_url || "")}" alt="" width="22" height="22"><b>${esc(c.name)}</b><button type="button" class="wc-add" data-star="${esc(c.id)}" aria-label="Add ${esc(c.name)} to watchlist" aria-pressed="false">+</button></div>
    <div class="wc-px"><b>${fmtUsd(c.price_usd)}</b>${isFinite(ch) ? `<span class="${up ? "up" : "down"}">${up ? "▲" : "▼"} ${Math.abs(ch).toFixed(2)}%</span>` : ""}</div>
    <div class="wc-sp">${svg}</div></div>`;
}

const pfStartHtml = () => `<svg class="pf-hero" viewBox="0 0 260 190" role="img" aria-label="A wallet with coins and a rising chart" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="pfg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#17c485"/><stop offset="1" stop-color="#0b7a4b"/></linearGradient>
    <linearGradient id="pfg2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f8a58"/><stop offset="1" stop-color="#075a38"/></linearGradient>
    <linearGradient id="pfg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd86b"/><stop offset="1" stop-color="#f3a712"/></linearGradient>
    <radialGradient id="pfg4" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#14b87a" stop-opacity=".30"/><stop offset="1" stop-color="#14b87a" stop-opacity="0"/></radialGradient>
  </defs>
  <circle cx="130" cy="96" r="92" fill="url(#pfg4)"/>
  <ellipse cx="130" cy="176" rx="74" ry="7" fill="#000" opacity=".25"/>
  <path d="M30 92 L66 70 L92 80 L128 40 L154 54 L196 18" fill="none" stroke="#17c485" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>
  <path d="M204 12 L206 30 L188 24 Z" fill="#17c485" opacity=".8"/>
  <g transform="translate(46 84)">
    <rect x="4" y="-6" width="140" height="40" rx="12" fill="url(#pfg2)" transform="rotate(-7 74 14)"/>
    <rect x="0" y="6" width="168" height="84" rx="18" fill="url(#pfg1)"/>
    <path d="M0 24h168" stroke="#fff" stroke-opacity=".12" stroke-width="2"/>
    <rect x="102" y="36" width="66" height="34" rx="14" fill="#075a38"/>
    <circle cx="124" cy="53" r="8" fill="url(#pfg3)"/>
    <rect x="14" y="66" width="54" height="6" rx="3" fill="#fff" opacity=".25"/>
    <rect x="14" y="76" width="34" height="6" rx="3" fill="#fff" opacity=".15"/>
  </g>
  <g>
    <circle cx="208" cy="82" r="22" fill="url(#pfg3)"/><circle cx="208" cy="82" r="16" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>
    <text x="208" y="90" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="800" fill="#fff">$</text>
  </g>
  <g>
    <circle cx="48" cy="60" r="17" fill="#5b8cff"/><circle cx="48" cy="60" r="12" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>
    <path d="M48 51l-5.5 9 5.5 3.2 5.5-3.2zM48 64.5l-5.5-3.2 5.5 8 5.5-8z" fill="#fff"/>
  </g>
  <g fill="#fff"><path d="M236 128l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" opacity=".9"/><path d="M18 120l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity=".7"/><circle cx="162" cy="18" r="2.5" opacity=".7"/><circle cx="88" cy="22" r="2" opacity=".6"/></g>
</svg>
      <div class="empty pf-head"><b>Let's get started with your first portfolio</b>Track your profit, loss and value in one place.</div>
      <div class="pf-start">
        <button type="button" class="pf-opt" id="pfWallet"><span class="pf-ic i1"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5A2.5 2.5 0 0 1 6 6h11a2 2 0 0 1 2 2v1.5"/><path d="M3.5 8.5V17a2 2 0 0 0 2 2H18a2 2 0 0 0 2-2v-6a1.5 1.5 0 0 0-1.5-1.5H6a2.5 2.5 0 0 1-2.5-1z"/><circle cx="16" cy="14" r="1.1" fill="currentColor" stroke="none"/></svg></span><span><b>Connect your wallet</b><small>Paste your wallet address (no signature needed) and we find your coins.</small></span></button>
        <button type="button" class="pf-opt" id="pfAdd"><span class="pf-ic i2"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l4-1 11-11a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/><path d="M14 7l3 3"/></svg></span><span><b>Add holdings manually</b><small>Pick a coin and type how much you own, at your own pace.</small></span></button>
        <div class="pf-opt off"><span class="pf-soon">Coming soon</span><span class="pf-ic i3"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></span><span><b>Connect Binance or OKX</b><small>Sync your exchange balance automatically, read-only.</small></span></div>
      </div>`;

async function renderPortfolio() {
  if (!state.user) {
    view.innerHTML = `<section class="page"><h1>Portfolio</h1><div id="pf">${pfStartHtml()}</div></section>${footer()}`;
    const need = () => authSheet("in", "Sign in to track the coins you own and see your profit and loss.");
    $("#pfAdd").onclick = need;
    $("#pfWallet").onclick = need;
    return;
  }
  await state.fxReady;
  view.innerHTML = `<section class="page"><h1>Portfolio</h1><div id="pf">${skeleton(3)}</div></section>${footer()}`;
  await loadPortfolio();
}

async function loadPortfolio() {
  const { data, error } = await sb
    .from("portfolio_holdings")
    .select("id,coin_id,amount,buy_price_usd,created_at,coins(id,name,symbol,image_url,price_usd,change_24h_pct)")
    .order("created_at", { ascending: false });
  const box = $("#pf");
  if (!box) return;
  if (error) {
    box.innerHTML = emptyBox("Could not load your portfolio", "Check your connection and try again.");
    return;
  }
  pf.rows = data || [];
  const { data: al } = await sb
    .from("portfolio_alerts")
    .select("id,target_value,currency,direction,status,created_at,triggered_at")
    .order("created_at", { ascending: false })
    .limit(20);
  pf.alerts = al || [];
  paintPortfolio();
  box.onclick = onPortfolioClick;
}

function paintPortfolio() {
  const box = $("#pf");
  if (!box) return;
  acctCss();
  const rows = pf.rows.filter((r) => r.coins);
  if (!rows.length) {
    box.innerHTML = pfStartHtml();
    $("#pfAdd").onclick = () => holdingSheet();
    $("#pfWallet").onclick = () => walletSheet();
    return;
  }
  const rate = state.fx[state.cur];
  const sec = (usd) => (state.cur === "USD" ? "" : rate ? fmtLocal(usd * rate, state.cur) : "–");
  let total = 0, chg24 = 0, cost = 0, costVal = 0;
  const items = rows.map((r) => {
    const price = Number(r.coins.price_usd);
    const amt = Number(r.amount);
    const val = isFinite(price) ? amt * price : 0;
    const ch = r.coins.change_24h_pct != null ? Number(r.coins.change_24h_pct) : 0;
    const d = 1 + ch / 100;
    total += val;
    chg24 += d > 0 ? val - val / d : 0;
    let pnl = null, pct = null;
    if (r.buy_price_usd != null && Number(r.buy_price_usd) > 0) {
      const c = amt * Number(r.buy_price_usd);
      pnl = val - c;
      pct = (pnl / c) * 100;
      cost += c;
      costVal += val;
    }
    return { r, val, pnl, pct };
  });
  items.sort((a, b) => b.val - a.val);
  pf.total = total;
  const prev = total - chg24;
  const day = prev > 0 ? chg(((chg24 / prev) * 100)) : null;
  const pnlTotal = cost > 0 ? costVal - cost : null;
  const pnlPct = cost > 0 ? chg((pnlTotal / cost) * 100) : null;
  const m = CURRENCIES[state.cur];
  const byCoin = new Map();
  for (const it of items) {
    const k = it.r.coin_id;
    const o = byCoin.get(k) || { name: it.r.coins.symbol.toUpperCase(), val: 0 };
    o.val += it.val;
    byCoin.set(k, o);
  }
  let parts = [...byCoin.values()].filter((x) => x.val > 0).sort((a, b) => b.val - a.val);
  if (parts.length > 6) {
    const rest = parts.slice(5).reduce((a, x) => a + x.val, 0);
    parts = [...parts.slice(0, 5), { name: "Others", val: rest }];
  }
  const activeAlerts = pf.alerts.filter((a) => a.status === "active").length;
  const alertsLine = activeAlerts
    ? `<p style="margin:12px 2px 0"><a href="#alerts" style="color:#15803d;font-weight:600;text-decoration:none">🔔 ${activeAlerts} active portfolio alert${activeAlerts === 1 ? "" : "s"}</a> <span class="muted" style="display:inline">· manage them in Alerts</span></p>`
    : "";
  let allocHtml = "";
  if (parts.length >= 2 && total > 0) {
    const COLORS = ["#15803d", "#0ea5e9", "#f59e0b", "#8b5cf6", "#ef4444", "#94a3b8"];
    let acc = 0;
    const arcs = parts
      .map((x, i) => {
        const pct = (x.val / total) * 100;
        const a = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${COLORS[i]}" stroke-width="6" stroke-dasharray="${pct.toFixed(3)} ${(100 - pct).toFixed(3)}" stroke-dashoffset="${(25 - acc).toFixed(3)}"/>`;
        acc += pct;
        return a;
      })
      .join("");
    const legend = parts.map((x, i) => `<div><i style="background:${COLORS[i]}"></i>${esc(x.name)}<span>${((x.val / total) * 100).toFixed(1)}%</span></div>`).join("");
    allocHtml = `<div style="height:14px"></div><div class="cp-card"><h3>Allocation</h3><div class="pf-alloc"><svg viewBox="0 0 42 42" role="img" aria-label="Portfolio allocation">${arcs}</svg><div class="pf-leg">${legend}</div></div></div>`;
  }
  const groups = new Map();
  for (const it of items) {
    const k = it.r.coin_id;
    const g = groups.get(k) || { id: k, coin: it.r.coins, lots: [], amt: 0, val: 0, cost: 0, costVal: 0, costAmt: 0 };
    g.lots.push(it);
    g.amt += Number(it.r.amount);
    g.val += it.val;
    if (it.r.buy_price_usd != null && Number(it.r.buy_price_usd) > 0) {
      g.cost += Number(it.r.amount) * Number(it.r.buy_price_usd);
      g.costVal += it.val;
      g.costAmt += Number(it.r.amount);
    }
    groups.set(k, g);
  }
  const lotRow = ({ r, pnl, pct }, sym) => {
    const p = pnl != null ? chg(pct) : null;
    const bp = r.buy_price_usd != null && Number(r.buy_price_usd) > 0 ? `bought at ${mny(r.buy_price_usd)}` : "no buy price";
    return `<div class="pf-lot"><div><b>${fmtAmt(r.amount)} ${esc(sym)}</b> <span class="muted" style="display:inline">· ${bp}</span>${p ? ` <span class="cp-pill ${p.c}">${signedUsd(pnl)} (${p.t})</span>` : ""}</div><div class="pf-acts"><button class="link" type="button" data-pa="edit" data-id="${esc(r.id)}">Edit</button><button class="link" type="button" data-pa="del" data-id="${esc(r.id)}">Delete</button></div></div>`;
  };
  const groupHtml = [...groups.values()]
    .sort((a, b) => b.val - a.val)
    .map((g) => {
      const many = g.lots.length > 1;
      const open = pf.open.has(g.id);
      const sym = g.coin.symbol.toUpperCase();
      const gpnl = g.cost > 0 ? g.costVal - g.cost : null;
      const gp = gpnl != null ? chg((gpnl / g.cost) * 100) : null;
      const avg = g.costAmt > 0 ? mny(g.cost / g.costAmt) : null;
      const one = g.lots[0].r.id;
      return `<div class="pf-row">
        <img class="logo" src="${esc(g.coin.image_url || "")}" alt="" loading="lazy" width="40" height="40">
        <div class="pf-mid">
          <a href="#coin/${encodeURIComponent(g.id)}"><b>${esc(g.coin.name)}</b></a>
          <span class="muted">${fmtAmt(g.amt)} ${esc(sym)}</span>
          ${gp ? `<span class="cp-pill ${gp.c}" style="margin-top:4px">${signedUsd(gpnl)} (${gp.t})</span>` : ""}
          ${avg ? `<span class="muted">Average buy price ${avg}</span>` : ""}
          <div class="pf-acts">${
            many
              ? `<button class="link" type="button" data-pa="toggle" data-id="${esc(g.id)}">${open ? "Hide" : "Show"} ${g.lots.length} entries</button>`
              : `<button class="link" type="button" data-pa="edit" data-id="${esc(one)}">Edit</button><button class="link" type="button" data-pa="del" data-id="${esc(one)}">Delete</button>`
          }</div>
          ${many && open ? `<div class="pf-lots">${g.lots.map((it) => lotRow(it, sym)).join("")}</div>` : ""}
        </div>
        <div class="pf-val"><b>${mny(g.val)}</b></div>
      </div>`;
    })
    .join("");
  box.innerHTML = `
    <div class="pf-l">
    <div class="cp-price">
      <small>TOTAL VALUE</small>
      <div class="big">${mny(total)}</div>
      <div class="pf-pills">
        ${day ? `<span><span class="cp-pill ${day.c}">${day.t}</span> <span class="muted">today</span></span>` : ""}
        ${pnlPct ? `<span><span class="cp-pill ${pnlPct.c}">${signedUsd(pnlTotal)} (${pnlPct.t})</span> <span class="muted">profit / loss</span></span>` : ""}
      </div>
    </div>
    <div class="pf-btns"><button class="btn" type="button" id="pfAdd">+ Add holding</button><button class="ac-btn" type="button" id="pfAlertBtn">🔔 Alert on total</button></div>
    ${alertsLine}
    ${allocHtml}
    </div>
    <div class="pf-r">
    <div id="pfHist" style="margin-top:14px"></div>
    <h3 class="pf-ht">Your holdings</h3>
    <div class="pf-hold" style="margin-top:6px">
      ${groupHtml}
    </div>
    </div>`;
  paintPortfolioHistory(pf.total);
  $("#pfAdd").onclick = () => addChooser();
  $("#pfAlertBtn").onclick = () => portfolioAlertSheet();
}

/* ---------- CSV export ---------- */
function downloadCsv(name, rows) {
  const cell = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const text = rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const l = document.createElement("a");
  l.href = url;
  l.download = name;
  document.body.appendChild(l);
  l.click();
  l.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast("File saved to your downloads");
}
const rnd = (n, d) => (n === "" || n == null || !Number.isFinite(Number(n)) ? "" : Number(Number(n).toFixed(d)));
const csvDay = () => new Date().toISOString().slice(0, 10);
let lastAlertItems = [];
let lastHistoryPts = [];

document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-export]");
  if (!b) return;
  const kind = b.dataset.export;
  if (kind === "portfolio") {
    const rows = [["Coin", "Symbol", "Amount", "Buy price (USD)", "Current price (USD)", "Value (USD)", "Profit/loss (USD)", "Added"]];
    pf.rows.filter((r) => r.coins).forEach((r) => {
      const amt = Number(r.amount), cur = Number(r.coins.price_usd), buy = r.buy_price_usd == null ? null : Number(r.buy_price_usd);
      rows.push([r.coins.name, (r.coins.symbol || "").toUpperCase(), rnd(amt, 8), rnd(buy, 8), rnd(cur, 8), rnd(amt * cur, 2), buy == null ? "" : rnd(amt * (cur - buy), 2), (r.created_at || "").slice(0, 10)]);
    });
    downloadCsv(`pricecheck-portfolio-${csvDay()}.csv`, rows);
  } else if (kind === "history") {
    downloadCsv(`pricecheck-value-history-${csvDay()}.csv`, [["Date", "Value (USD)"], ...lastHistoryPts.map((p) => [p.day, rnd(p.v, 2)])]);
  } else if (kind === "alerts") {
    const rows = [["Type", "Coin", "Condition", "Target", "Currency", "Status", "Created", "Triggered"]];
    lastAlertItems.forEach(({ kind: k, a }) => {
      const sym = (a.coins?.symbol || "").toUpperCase();
      if (k === "portfolio") rows.push(["Portfolio", "", a.direction === "above" ? "rises to" : "falls to", a.target_value, a.currency, a.status, a.created_at, a.triggered_at || ""]);
      else if (k === "percent") rows.push(["Move", sym, a.direction === "up" ? "rises" : a.direction === "down" ? "falls" : "moves", a.pct + "%", "from " + a.base_price + " USD", a.status, a.created_at, a.triggered_at || ""]);
      else if (k === "token") rows.push(["Token", (a.symbol || a.name || "").toUpperCase(), a.direction === "above" ? "rises to" : "falls to", a.target_price, "USD (" + a.chain + ")", a.status, a.created_at, a.triggered_at || ""]);
      else rows.push(["Price", sym, a.direction === "above" ? "rises to" : "falls to", a.target_price, a.currency, a.status, a.created_at, a.triggered_at || ""]);
    });
    downloadCsv(`pricecheck-alerts-${csvDay()}.csv`, rows);
  }
});

async function paintPortfolioHistory(liveTotal) {
  const box = $("#pfHist");
  if (!box) return;
  acctCss();
  await loadPlan();
  if (!$("#pfHist")) return;
  const since = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const { data, error } = await sb.from("portfolio_snapshots").select("day,value_usd").gte("day", since).order("day");
  if (!$("#pfHist")) return;
  if (error) {
    box.innerHTML = `<div class="cp-card"><h3>Value history</h3><p class="muted" style="margin:6px 0 0;font-size:.9rem">Could not load your history. Try again later.</p></div>`;
    return;
  }
  const today = new Date().toISOString().slice(0, 10);
  const pts = (data || []).map((r) => ({ day: r.day, v: Number(r.value_usd) })).filter((p) => p.day !== today);
  if (Number.isFinite(liveTotal) && liveTotal > 0) pts.push({ day: today, v: liveTotal });
  if (pts.length < 2) {
    box.innerHTML = `<div class="cp-card"><h3>Value history</h3><p class="muted" style="margin:6px 0 0;font-size:.9rem">We save your portfolio value once a day. Come back tomorrow to see your first line.</p>
      <div style="margin-top:12px"><button class="ac-btn" type="button" data-export="portfolio">⬇ Portfolio CSV</button></div></div>`;
    return;
  }
  lastHistoryPts = pts;
  const RNG = { "24h": 1, "1W": 7, "1M": 30, "1Y": 365, All: 99999 }, RLAB = { "24h": "24 hours", "1W": "7 days", "1M": "30 days", "1Y": "1 year", All: "all time" };
  const fd = (s) => new Date(s + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const fdLong = (s) => new Date(s + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const fxRate = state.fx[state.cur];
  const second = (usd) => (fxRate ? fmtLocal(usd * fxRate, state.cur) : "");
  const short = (v) => (v >= 1e6 ? (v / 1e6).toFixed(2) + "M" : v >= 1e4 ? (v / 1e3).toFixed(1) + "K" : v >= 100 ? Math.round(v).toLocaleString("en-US") : v.toFixed(2));
  const dayMs = (d) => new Date(d + "T00:00:00").getTime();
  const render = (rk, endIdx) => {
    pf.rng = rk;
    if (endIdx == null || endIdx > pts.length - 1) endIdx = pts.length - 1;
    const atEnd = endIdx === pts.length - 1;
    const endDay = pts[endIdx].day, cutoff = new Date(dayMs(endDay) - RNG[rk] * 864e5 + 36e5).toISOString().slice(0, 10);
    let v = pts.slice(0, endIdx + 1).filter((p) => p.day >= cutoff);
    if (v.length < 2) v = pts.slice(Math.max(0, endIdx - 1), endIdx + 1);
    if (rk === "24h") v = pts.slice(Math.max(0, endIdx - 1), endIdx + 1);
    if (v.length < 2) { endIdx = Math.min(pts.length - 1, 1); v = pts.slice(0, endIdx + 1); }
    const W = 600, H = 400, P = 6, RW = 0, T = 16, PBt = 372;
    const vs = v.map((p) => p.v);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    if (hi === lo) { hi += 1; lo -= 1; }
    const padv = (hi - lo) * 0.12; hi += padv; lo -= padv;
    const PW = W - RW;
    const x = (i) => P + (i * (PW - 2 * P)) / (v.length - 1);
    const y = (n) => PBt - ((n - lo) / (hi - lo)) * (PBt - T);
    const first = v[0], last = v[v.length - 1];
    const up = last.v >= first.v, col = up ? "#16a34a" : "#ea3943";
    const chgPct = first.v > 0 ? ((last.v - first.v) / first.v) * 100 : 0, d = chg(chgPct);
    const line = v.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ");
    const area = `${line} L${x(v.length - 1).toFixed(1)} ${PBt} L${x(0).toFixed(1)} ${PBt} Z`;
    const ticks = [hi - padv, (hi + lo) / 2, lo + padv].map((t) => `<line x1="0" x2="${PW}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" stroke="#94a3b8" stroke-opacity=".16"/><text x="${W - 6}" y="${(y(t) - 6).toFixed(1)}" text-anchor="end" font-size="27" fill="#94a3b8">${short(t)}</text>`).join("");
    box.innerHTML = `<div class="cp-card"><h3 style="margin:0 0 4px">Value history</h3>
      <div class="cp-read" id="pfRead"></div>
      <div class="cpt"><div class="cpr" role="group" aria-label="Range">${Object.keys(RNG).map((k) => `<button type="button" data-pr="${k}" aria-pressed="${k === rk}">${k}</button>`).join("")}</div></div>
      <div style="position:relative;margin-top:8px;border:1px solid rgba(148,163,184,.3);border-radius:6px;overflow:hidden"><div style="position:absolute;right:8px;bottom:8%;display:flex;align-items:center;gap:5px;opacity:.7;pointer-events:none"><span class="cpwm" style="width:24px;height:24px;display:block"></span><span style="font-weight:700;font-size:.8rem;letter-spacing:-.2px;opacity:.65">PriceCheck NG</span></div>
      <svg class="cp-svg" id="pfSvg" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Portfolio value over time. Touch and drag to see the value on any day." style="display:block;width:100%;height:auto;color:inherit;touch-action:pan-y;user-select:none;-webkit-user-select:none"><defs><linearGradient id="pfG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".32"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>${ticks}<line x1="0" x2="${PW}" y1="${y(first.v).toFixed(1)}" y2="${y(first.v).toFixed(1)}" stroke="currentColor" stroke-dasharray="6 8" opacity=".5"/><path d="${area}" fill="url(#pfG)"/><path d="${line}" fill="none" stroke="${col}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><line id="pfCur" x1="0" x2="0" y1="${T}" y2="${PBt}" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 5" opacity="0"/><circle id="pfDot" cx="${x(v.length - 1).toFixed(1)}" cy="${y(last.v).toFixed(1)}" r="7" fill="${col}"/></svg></div>
      <div style="display:flex;justify-content:space-between;font-size:1rem;margin-top:8px;padding:0 6px" class="muted"><span>${fd(first.day)}</span><span>${v.length > 2 ? fd(v[Math.floor(v.length / 2)].day) : ""}</span><span>${fd(last.day)}</span></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px"><button class="ac-btn" type="button" data-export="portfolio">⬇ Portfolio CSV</button><button class="ac-btn" type="button" data-export="history">⬇ History CSV</button></div></div>`;
    box.querySelectorAll("[data-pr]").forEach((b) => (b.onclick = () => render(b.dataset.pr)));
    const svg = box.querySelector("#pfSvg"), rd = box.querySelector("#pfRead"), cur = box.querySelector("#pfCur"), dot = box.querySelector("#pfDot");
    const paintRead = (i, live) => {
      const p = v[i], c = first.v > 0 ? ((p.v - first.v) / first.v) * 100 : 0, cc = chg(c), s2 = second(p.v);
      rd.innerHTML = `<b>${esc(fmtUsd(p.v))}${s2 ? ` <span style="font-size:1rem;font-weight:600">· ${esc(s2)}</span>` : ""}</b><span><span class="${up ? "up" : "down"}" style="font-weight:700;color:${i > 0 ? (c >= 0 ? "#16a34a" : "#ea3943") : "inherit"}">${i > 0 || live ? (live ? `${up ? "▲" : "▼"} ${esc(d.t.replace("+", ""))}` : esc(cc.t)) : ""}</span> ${live ? "over " + RLAB[rk] + (atEnd ? "" : " to " + esc(fd(endDay))) : "on " + esc(fdLong(p.day))}</span>`;
    };
    let lastIdx = v.length - 1;
    const show = (i, live) => {
      dot.setAttribute("cx", x(i).toFixed(1)); dot.setAttribute("cy", y(v[i].v).toFixed(1));
      cur.setAttribute("x1", x(i).toFixed(1)); cur.setAttribute("x2", x(i).toFixed(1)); cur.setAttribute("opacity", live ? "0" : ".6");
      dot.setAttribute("r", live ? "7" : "10"); paintRead(i, live);
    };
    const pick = (ev) => {
      const r = svg.getBoundingClientRect(), vx = ((ev.clientX - r.left) / r.width) * W;
      const i = Math.min(v.length - 1, Math.max(0, Math.round(((vx - P) / (PW - 2 * P)) * (v.length - 1))));
      if (i !== lastIdx) { lastIdx = i; try { navigator.vibrate && navigator.vibrate(6); } catch (_) {} }
      show(i, false);
    };
    const end = () => { lastIdx = v.length - 1; show(lastIdx, true); };
    box._pf = { rk, endIdx, vlen: v.length, W, P, PW, pick, end, svg, render };
    if (!box._pfWired) {
      box._pfWired = true;
      let st = null;
      box.addEventListener("pointerdown", (e) => {
        const m = box._pf; if (!m || !e.target.closest || !e.target.closest("#pfSvg")) return;
        st = { x0: e.clientX, end0: m.endIdx, moved: false, scrub: false, id: e.pointerId };
        st.t = setTimeout(() => { if (st && !st.moved) { st.scrub = true; try { navigator.vibrate && navigator.vibrate(10); } catch (_) {} box._pf.pick(e); } }, 260);
        if (e.pointerType === "mouse") { try { box.setPointerCapture(e.pointerId); } catch (_) {} }
      });
      box.addEventListener("pointermove", (e) => {
        const m = box._pf; if (!m) return;
        if (!st) { if (e.pointerType === "mouse" && e.target.closest && e.target.closest("#pfSvg")) m.pick(e); return; }
        const dx = e.clientX - st.x0;
        if (st.scrub) { m.pick(e); return; }
        if (!st.moved && Math.abs(dx) > 8) { st.moved = true; clearTimeout(st.t); try { box.setPointerCapture(e.pointerId); } catch (_) {} }
        if (st.moved) {
          const r = m.svg.getBoundingClientRect(), stepPx = (r.width * ((m.PW - 2 * m.P) / (m.vlen - 1))) / m.W;
          const ne = Math.max(1, Math.min(pts.length - 1, st.end0 - Math.round(dx / Math.max(4, stepPx))));
          if (ne !== box._pf.endIdx) { try { navigator.vibrate && navigator.vibrate(4); } catch (_) {} m.render(m.rk, ne); }
        }
      });
      const up = () => { if (!st) return; clearTimeout(st.t); const was = st.scrub; st = null; if (was && box._pf) box._pf.end(); };
      box.addEventListener("pointerup", up);
      box.addEventListener("pointercancel", up);
      box.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { if (box._pf && !st) box._pf.end(); } });
    }
    show(lastIdx, true);
  };
  render(pf.rng && RNG[pf.rng] ? pf.rng : "1M");
}

async function onPortfolioClick(e) {
  const b = e.target.closest("[data-pa]");
  if (!b) return;
  if (b.dataset.pa === "acancel" || b.dataset.pa === "adel") {
    const aid = b.dataset.id;
    let er;
    if (b.dataset.pa === "acancel") {
      ({ error: er } = await sb.from("portfolio_alerts").update({ status: "cancelled" }).eq("id", aid));
    } else {
      if (!confirm("Delete this alert?")) return;
      ({ error: er } = await sb.from("portfolio_alerts").delete().eq("id", aid));
    }
    if (er) return toast("That did not work. Please try again.");
    loadPortfolio();
    return;
  }
  if (b.dataset.pa === "toggle") {
    const id = b.dataset.id;
    if (pf.open.has(id)) pf.open.delete(id);
    else pf.open.add(id);
    paintPortfolio();
    return;
  }
  const row = pf.rows.find((r) => r.id === b.dataset.id);
  if (!row) return;
  if (b.dataset.pa === "edit") return holdingSheet(row);
  if (!confirm(`Remove ${row.coins?.name || "this coin"} from your portfolio?`)) return;
  const { error } = await sb.from("portfolio_holdings").delete().eq("id", row.id);
  if (error) return toast("Could not remove it. Please try again.");
  toast("Removed");
  loadPortfolio();
}

// ---- Connect a wallet: read public balances from an address (read-only, nothing is signed) ----
async function jget(url, opt) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(url, { ...(opt || {}), signal: ctl.signal });
    if (!r.ok) throw new Error("http " + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
const rpcCall = async (url, method, params) => {
  const j = await jget(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  if (j.error) throw new Error("rpc");
  return j.result;
};
function walletKind(a) {
  if (/^0x[0-9a-fA-F]{40}$/.test(a)) return "evm";
  if (/^bc1[0-9a-z]{20,80}$/i.test(a) || /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(a)) return "btc";
  if (/^T[a-km-zA-HJ-NP-Z1-9]{33}$/.test(a)) return "tron";
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return "sol";
  return null;
}
async function readWallet(addr) {
  const kind = walletKind(addr);
  const found = [];
  let okAny = false;
  const big = (v, d) => Number(BigInt(v)) / Math.pow(10, d);
  if (kind === "evm") {
    const [acc, tok, bnb] = await Promise.allSettled([
      jget(`https://eth.blockscout.com/api/v2/addresses/${addr}`),
      jget(`https://eth.blockscout.com/api/v2/addresses/${addr}/token-balances`),
      rpcCall("https://bsc-rpc.publicnode.com", "eth_getBalance", [addr, "latest"]),
    ]);
    if (acc.status === "fulfilled") {
      okAny = true;
      if (acc.value && acc.value.coin_balance) found.push({ symbol: "ETH", amount: big(acc.value.coin_balance, 18), note: "Ethereum" });
    }
    if (tok.status === "fulfilled" && Array.isArray(tok.value)) {
      okAny = true;
      for (const t of tok.value) {
        const tk = t.token || {};
        if (tk.type !== "ERC-20" || !(Number(tk.exchange_rate) > 0) || !tk.symbol || !t.value) continue;
        const amt = big(t.value, Number(tk.decimals) || 18);
        if (amt > 0) found.push({ symbol: String(tk.symbol), amount: amt, note: "Ethereum" });
      }
    }
    if (bnb.status === "fulfilled") {
      okAny = true;
      found.push({ symbol: "BNB", amount: big(bnb.value, 18), note: "BNB Chain" });
    }
  } else if (kind === "btc") {
    const j = await jget(`https://blockstream.info/api/address/${addr}`);
    okAny = true;
    const c = j.chain_stats, m = j.mempool_stats;
    found.push({ symbol: "BTC", amount: (c.funded_txo_sum - c.spent_txo_sum + m.funded_txo_sum - m.spent_txo_sum) / 1e8, note: "Bitcoin" });
  } else if (kind === "tron") {
    const j = await jget(`https://api.trongrid.io/v1/accounts/${addr}`);
    okAny = true;
    const d = j.data && j.data[0];
    if (d) {
      found.push({ symbol: "TRX", amount: (Number(d.balance) || 0) / 1e6, note: "Tron" });
      const T = { TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t: "USDT", TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8: "USDC" };
      for (const o of d.trc20 || []) for (const k of Object.keys(o)) if (T[k]) found.push({ symbol: T[k], amount: Number(o[k]) / 1e6, note: "Tron" });
    }
  } else if (kind === "sol") {
    const r = await rpcCall("https://solana-rpc.publicnode.com", "getBalance", [addr]);
    okAny = true;
    found.push({ symbol: "SOL", amount: ((r && r.value) || 0) / 1e9, note: "Solana" });
  }
  if (!okAny) throw new Error("none");
  // merge same symbol (for example BNB or ETH seen twice)
  const m = new Map();
  for (const f of found) if (f.amount > 0 && isFinite(f.amount)) m.set(f.symbol.toUpperCase(), { ...f, symbol: f.symbol.toUpperCase(), amount: (m.get(f.symbol.toUpperCase())?.amount || 0) + f.amount });
  return [...m.values()];
}

function walletSheet() {
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">Connect your wallet</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <p class="hint">Paste your public wallet address. We only read what is in it. We never ask for a password, seed phrase or signature. Works with Ethereum and BNB Chain (0x…), Bitcoin, Solana and Tron.</p>
    <label class="field"><span>Wallet address</span><input id="wAddr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste address"></label>
    <p class="err" id="err" hidden></p>
    <button class="btn" type="button" id="wGo">Find my coins</button>
    <div id="wOut"></div>`);
  const err = $("#err");
  $("#wGo").onclick = async () => {
    err.hidden = true;
    const addr = ($("#wAddr").value || "").trim();
    if (!walletKind(addr)) return showErr(err, "That does not look like a wallet address. Check it and try again.");
    const go = $("#wGo");
    go.disabled = true;
    go.textContent = "Looking…";
    $("#wOut").innerHTML = "";
    let list;
    try {
      list = await readWallet(addr);
    } catch (e) {
      go.disabled = false;
      go.textContent = "Find my coins";
      return showErr(err, "Could not read this address right now. Please try again in a moment.");
    }
    go.disabled = false;
    go.textContent = "Find my coins";
    if (!$("#wOut")) return;
    const syms = [...new Set(list.map((x) => x.symbol.replace(/[^A-Z0-9]/g, "")).filter(Boolean))];
    let coins = [];
    if (syms.length) {
      const { data } = await sb.from("coins").select("id,symbol,name,image_url,price_usd,market_cap_rank").or(syms.map((x) => `symbol.ilike.${x}`).join(",")).order("market_cap_rank", { ascending: true, nullsFirst: false });
      coins = data || [];
    }
    const best = new Map();
    for (const c of coins) if (!best.has(String(c.symbol).toUpperCase())) best.set(String(c.symbol).toUpperCase(), c);
    const have = new Set((pf.rows || []).map((r) => r.coin_id));
    const items = list
      .map((x) => ({ ...x, coin: best.get(x.symbol) }))
      .filter((x) => x.coin && x.amount * Number(x.coin.price_usd) >= 0.5)
      .sort((a, b) => b.amount * b.coin.price_usd - a.amount * a.coin.price_usd);
    if (!items.length) {
      $("#wOut").innerHTML = emptyBox("No coins found", "This address has no coins we can price right now.");
      return;
    }
    $("#wOut").innerHTML =
      `<p class="hint" style="margin-top:14px">Found in this wallet. Untick any you do not want.</p>` +
      items
        .map((x, i) => {
          const dup = have.has(x.coin.id);
          return `<label class="pf-res" style="display:flex;align-items:center;gap:10px"><input type="checkbox" data-w="${i}" ${dup ? "disabled" : "checked"}><img class="logo" src="${esc(x.coin.image_url || "")}" alt="" width="32" height="32"><span style="flex:1;min-width:0"><b>${esc(x.coin.name)}</b> <span class="muted">${esc(x.note)}</span><span class="muted" style="display:block;font-size:.9rem">${esc(fmtAmt(Number(x.amount.toPrecision(6))))} ${esc(x.symbol)} · ${esc(dup ? "already in your portfolio" : "≈ " + fmtUsd(x.amount * x.coin.price_usd))}</span></span></label>`;
        })
        .join("") +
      `<p class="hint">Tokens on Solana and tokens we cannot price are not shown yet. Amounts are taken now and do not update by themselves.</p><button class="btn" type="button" id="wAdd">Add selected to portfolio</button>`;
    $("#wAdd").onclick = async () => {
      const pick = [...document.querySelectorAll("[data-w]:checked")].map((b) => items[Number(b.dataset.w)]);
      if (!pick.length) return showErr(err, "Tick at least one coin.");
      const b = $("#wAdd");
      b.disabled = true;
      b.textContent = "Adding…";
      const rows = pick.map((x) => ({ user_id: state.user.id, coin_id: x.coin.id, amount: Number(x.amount.toPrecision(10)), buy_price_usd: null }));
      const { error } = await sb.from("portfolio_holdings").insert(rows);
      if (error) {
        b.disabled = false;
        b.textContent = "Add selected to portfolio";
        return showErr(err, /limit/i.test(error.message || "") ? "That would pass the limit of 100 holdings." : "Could not save. Please try again.");
      }
      closeSheet();
      toast("Added " + rows.length + (rows.length === 1 ? " coin" : " coins"));
      if ($("#pf")) loadPortfolio();
    };
  };
}

/* "+ Add holding" when the portfolio already has coins: same three choices as the empty portfolio */
function addChooser() {
  const d = document.createElement("div");
  d.innerHTML = pfStartHtml();
  const opts = (d.querySelector(".pf-start") || {}).outerHTML || "";
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">Add to your portfolio</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    ${opts.replace('id="pfAdd"', 'id="chAdd"').replace('id="pfWallet"', 'id="chWallet"')}`);
  $("#chAdd").onclick = () => holdingSheet();
  $("#chWallet").onclick = () => walletSheet();
}
function holdingSheet(row, preset) {
  const edit = !!row;
  let coin = row ? row.coins : preset || null;
  let cur = "usd";
  const second = state.cur;
  const sm = CURRENCIES[second];
  const hasSecond = second !== "USD" && !!state.fx[second];
  let mode = "coins";
  const moneyCodes = ["USD", ...Object.keys(CURRENCIES).filter((c) => state.fx[c])];
  let moneyCur = moneyCodes.includes(second) ? second : "USD";
  const rateOf = (code) => (code === "USD" ? 1 : state.fx[code]);
  function moneyToCoins() {
    const inp = $("#pfAmt");
    if (!inp || !coin) return null;
    const v = parseFloat((inp.value || "").replace(/,/g, ""));
    const r = rateOf(moneyCur);
    const px = Number(coin.price_usd);
    if (!(v > 0) || !r || !(px > 0)) return null;
    return v / r / px;
  }
  function updatePrev() {
    const p = $("#pfPrev");
    if (!p) return;
    const n = moneyToCoins();
    p.textContent = n ? `That is about ${fmtAmt(Number(n.toPrecision(6)))} ${coin.symbol.toUpperCase()} at today's price.` : "Enter the money value to see how many coins that is.";
  }
  function drawAmt() {
    const box = $("#pfAmtBox");
    if (!box) return;
    if (mode === "coins") {
      box.innerHTML = `<label class="field"><span>Amount you own</span><input id="pfAmt" inputmode="decimal" autocomplete="off" placeholder="e.g. 0.5"></label>`;
      return;
    }
    box.innerHTML = `<label class="field"><span>How much money is it worth?</span><input id="pfAmt" inputmode="decimal" autocomplete="off" placeholder="e.g. 50,000"></label>
      <label class="field"><span>In which currency?</span><select id="pfMoneyCur" style="font:inherit;padding:12px;border-radius:12px;border:1px solid rgba(128,128,128,.35);background:#fff;color:#111;width:100%">${moneyCodes
        .map((c) => `<option value="${c}"${c === moneyCur ? " selected" : ""}>${c === "USD" ? "🇺🇸 USD" : CURRENCIES[c].flag + " " + c}</option>`)
        .join("")}</select></label>
      <p class="hint" id="pfPrev"></p>`;
    $("#pfAmt").addEventListener("input", updatePrev);
    $("#pfMoneyCur").onchange = (e) => {
      moneyCur = e.target.value;
      updatePrev();
    };
    updatePrev();
  }
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">${edit ? "Edit holding" : "Add holding"}</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <div id="pfCoin"></div>
    <div class="seg" role="group" aria-label="How do you want to enter it">
      <button type="button" data-pm="coins" aria-pressed="true">Coins I own</button>
      <button type="button" data-pm="money" aria-pressed="false">Money value</button>
    </div>
    <div id="pfAmtBox"></div>
    ${hasSecond ? `<div class="seg" role="group" aria-label="Buy price currency">
      <button type="button" data-pc="usd" aria-pressed="true">🇺🇸 USD</button>
      <button type="button" data-pc="${second}" aria-pressed="false">${sm.flag} ${second}</button>
    </div>` : ""}
    <label class="field"><span>Buy price per coin (optional)</span><input id="pfBuy" inputmode="decimal" autocomplete="off" placeholder="Leave empty to skip"></label>
    <p class="hint">Add a buy price to see your profit or loss.</p>
    <p class="err" id="err" hidden></p>
    <button class="btn" type="button" id="pfSave">${edit ? "Save changes" : "Add to portfolio"}</button>`);
  drawAmt();
  if (edit) {
    $("#pfAmt").value = String(row.amount);
    if (row.buy_price_usd != null) $("#pfBuy").value = String(Number(row.buy_price_usd));
  }

  const drawCoin = () => {
    const box = $("#pfCoin");
    if (coin) {
      box.innerHTML = `<div class="pf-pick"><img class="logo" src="${esc(coin.image_url || "")}" alt="" width="40" height="40"><div style="flex:1"><b>${esc(coin.name)}</b><span class="muted" style="display:block;font-size:.9rem">${esc(coin.symbol.toUpperCase())} · ${fmtUsd(coin.price_usd)}</span></div>${edit ? "" : `<button class="link" type="button" id="pfChange">Change</button>`}</div>`;
      const ch = $("#pfChange");
      if (ch) ch.onclick = () => {
        coin = null;
        drawCoin();
      };
    } else {
      box.innerHTML = `<label class="field"><span>Coin</span><input id="pfSearch" type="search" autocomplete="off" placeholder="Search Bitcoin, ETH, Solana…"></label><div id="pfResults"></div>`;
      const run = debounce(async () => {
        const term = $("#pfSearch").value.replace(/[^\p{L}\p{N}\s.\-]/gu, "").trim();
        const out = $("#pfResults");
        if (!out) return;
        if (!term) {
          out.innerHTML = "";
          return;
        }
        const { data } = await sb
          .from("coins")
          .select("id,symbol,name,image_url,price_usd")
          .or(`name.ilike.%${term}%,symbol.ilike.%${term}%`)
          .order("market_cap_rank", { ascending: true, nullsFirst: false })
          .limit(8);
        if (!$("#pfResults")) return;
        $("#pfResults").innerHTML = (data || []).length
          ? data.map((c) => `<button type="button" class="pf-res" data-pick="${esc(c.id)}"><img class="logo" src="${esc(c.image_url || "")}" alt="" width="32" height="32"><span><b>${esc(c.name)}</b> <span class="muted">${esc(c.symbol.toUpperCase())}</span></span></button>`).join("")
          : `<p class="muted">No coins found.</p>`;
        $("#pfResults").onclick = (e) => {
          const b = e.target.closest("[data-pick]");
          if (!b) return;
          coin = data.find((c) => c.id === b.dataset.pick);
          drawCoin();
          updatePrev();
        };
      }, 250);
      $("#pfSearch").addEventListener("input", run);
    }
  };
  drawCoin();

  document.querySelectorAll("[data-pm]").forEach((b) => {
    b.onclick = () => {
      mode = b.dataset.pm;
      document.querySelectorAll("[data-pm]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      drawAmt();
    };
  });

  document.querySelectorAll("[data-pc]").forEach((b) => {
    b.onclick = () => {
      cur = b.dataset.pc;
      document.querySelectorAll("[data-pc]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    };
  });

  $("#pfSave").onclick = async () => {
    const err = $("#err");
    err.hidden = true;
    if (!coin) return showErr(err, "Pick a coin first.");
    let amt;
    if (mode === "money") {
      const n = moneyToCoins();
      if (!n || !isFinite(n)) return showErr(err, "Enter the money value of your holding.");
      amt = Number(n.toPrecision(10));
    } else {
      amt = parseFloat(($("#pfAmt").value || "").replace(/,/g, ""));
    }
    if (!(amt > 0) || !isFinite(amt)) return showErr(err, "Enter how much you own.");
    const raw = ($("#pfBuy").value || "").replace(/,/g, "").trim();
    let buy = null;
    if (raw) {
      const b = parseFloat(raw);
      if (!(b > 0) || !isFinite(b)) return showErr(err, "Buy price must be greater than zero.");
      buy = cur === "usd" ? b : b / state.fx[cur];
      buy = Number(buy.toPrecision(12));
    }
    const btn = $("#pfSave");
    btn.disabled = true;
    btn.textContent = "Saving…";
    const payload = { amount: amt, buy_price_usd: buy };
    const { error } = edit
      ? await sb.from("portfolio_holdings").update({ ...payload, updated_at: new Date().toISOString() }).eq("id", row.id)
      : await sb.from("portfolio_holdings").insert({ ...payload, user_id: state.user.id, coin_id: coin.id });
    if (error) {
      btn.disabled = false;
      btn.textContent = edit ? "Save changes" : "Add to portfolio";
      return showErr(err, /limit/i.test(error.message || "") ? "You have reached the limit of 100 holdings." : "Could not save. Please try again.");
    }
    closeSheet();
    toast("Saved");
    if ($("#pf")) loadPortfolio();
  };
}

let PORTFOLIO_ALERT_LIMIT = 10;
let PRICE_ALERT_LIMIT = 20;
let PCT_ALERT_LIMIT = 10;

// One set of limits for everyone. Keep these in step with the database limits.
async function loadPlan() {
  state.plusUntil = null;
  let bonus = 0;
  if (state.user) {
    try {
      const { data } = await sb.rpc("my_alert_bonus");
      if (typeof data === "number" && data > 0) bonus = data;
    } catch {}
  }
  PRICE_ALERT_LIMIT = 20 + bonus;
  return null;
}

function portfolioAlertSheet() {
  const second = state.cur;
  const sm = CURRENCIES[second];
  const hasSecond = second !== "USD" && !!state.fx[second];
  let cur = hasSecond ? second : "USD"; // follow the app currency
  const totalIn = () => (cur === "USD" ? pf.total : pf.total * state.fx[cur]);
  const money = (n) => fmtCur(n, cur.toLowerCase());
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">Portfolio alert</h2><p class="muted" id="paNow"></p></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    ${hasSecond ? `<div class="seg" role="group" aria-label="Currency">
      <button type="button" data-pac="USD" aria-pressed="false">🇺🇸 USD</button>
      <button type="button" data-pac="${second}" aria-pressed="true">${sm.flag} ${second}</button>
    </div>` : ""}
    <label class="field"><span>Alert me when my total reaches</span><input id="paTarget" inputmode="decimal" autocomplete="off" placeholder="Enter an amount"></label>
    <p class="hint" id="paHint">Enter the total value you want to be alerted at.</p>
    ${state.pushOn ? "" : `<p class="hint">Alerts are sent through Telegram. Connect it first in the Alerts tab.</p>`}
    <p class="err" id="err" hidden></p>
    <button class="btn" type="button" id="paSave">Create alert</button>`);
  const parse = () => parseFloat(($("#paTarget").value || "").replace(/,/g, ""));
  const refresh = () => {
    const p = totalIn();
    $("#paNow").textContent = `Your portfolio is worth ${money(p)} now`;
    const t = parse();
    const hint = $("#paHint");
    if (!(t > 0)) {
      hint.textContent = "Enter the total value you want to be alerted at.";
      return;
    }
    if (Math.abs(t - p) < 1e-9) {
      hint.textContent = "That is your current total. Pick a higher or lower amount.";
      return;
    }
    const pct = (t / p - 1) * 100;
    hint.textContent = `We’ll alert you when your portfolio ${t > p ? "rises to" : "falls to"} ${money(t)} (${pct > 0 ? "+" : ""}${pct.toFixed(2)}% from now).`;
  };
  refresh();
  $("#paTarget").addEventListener("input", refresh);
  document.querySelectorAll("[data-pac]").forEach((b) => {
    b.onclick = () => {
      cur = b.dataset.pac;
      document.querySelectorAll("[data-pac]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      refresh();
    };
  });
  $("#paSave").onclick = async () => {
    const err = $("#err");
    err.hidden = true;
    const t = parse();
    const p = totalIn();
    if (!(t > 0) || !isFinite(t)) return showErr(err, "Enter a target amount greater than zero.");
    if (Math.abs(t - p) < 1e-9) return showErr(err, "That is your current total.");
    if (!state.user.email_confirmed_at) return showErr(err, "Confirm your email first. Check your inbox for the confirmation link.");
    if (needsIosInstall()) return showErr(err, IOS_MSG);
    if (!(await ensurePush())) return showErr(err, NEED_PUSH_MSG);
    const btn = $("#paSave");
    btn.disabled = true;
    btn.textContent = "Saving…";
    const { error } = await sb.from("portfolio_alerts").insert({
      user_id: state.user.id,
      target_value: t,
      currency: cur.toLowerCase(),
      direction: t > p ? "above" : "below",
    });
    if (error) {
      btn.disabled = false;
      btn.textContent = "Create alert";
      if (/limit/i.test(error.message || "")) return showErr(err, `You can have up to ${PORTFOLIO_ALERT_LIMIT} active portfolio alerts. Cancel one first.`);
      if (error.code === "42501") {
        const { data: fl } = await sb.from("user_flags").select("banned,alerts_blocked").maybeSingle();
        if (fl && (fl.banned || fl.alerts_blocked)) return showErr(err, "Alerts are turned off for your account.");
        const { data: hp } = await sb.rpc("has_push");
        return showErr(err, hp === false ? NEED_PUSH_MSG : "Confirm your email before setting alerts.");
      }
      return showErr(err, "Could not save the alert. Please try again.");
    }
    closeSheet();
    toast("Portfolio alert set");
    if ($("#pf")) loadPortfolio();
    if ($("#alerts")) renderAlerts();
  };
}

/* ---------- admin (hidden, #admin) ---------- */
const adm = { users: [], q: "" };

async function renderAdmin() {
  if (!state.user) {
    view.innerHTML = gate("Sign in to continue.");
    return;
  }
  acctCss();
  view.innerHTML = `<section class="page" id="admPage"><h1>Admin</h1><div class="adm-ts"><div class="adm-tsc" id="admTabs" role="tablist"><button data-at="over">Analytics</button><button data-at="users">Accounts</button><button data-at="hist">History</button><button data-at="fb">PCN AI feedback</button><button data-at="ai">AI usage</button></div></div>
    <div class="adm-p" data-ap="over"><div id="admUsage"></div></div><div class="adm-p" data-ap="users"><div id="adm">${skeleton(3)}</div><div id="admBroadcast"></div></div><div class="adm-p" data-ap="hist"><div id="admTurso"></div></div><div class="adm-p" data-ap="fb"><div id="admFeedback"></div></div><div class="adm-p" data-ap="ai"><div id="admAiTok"></div></div></section>`;
  const showTab = (t) => { try { sessionStorage.setItem("admTab", t); } catch (e) {} document.querySelectorAll("#admTabs button").forEach((b) => b.classList.toggle("on", b.dataset.at === t)); document.querySelectorAll("#admPage .adm-p").forEach((d) => (d.hidden = d.dataset.ap !== t)); };
  $("#admTabs").addEventListener("click", (e) => { const b = e.target.closest("[data-at]"); if (b) showTab(b.dataset.at); });
  let t0 = "over"; try { t0 = sessionStorage.getItem("admTab") || "over"; } catch (e) {}
  showTab(["over", "users", "hist", "fb", "ai"].includes(t0) ? t0 : "over");
  const { data: ok } = await sb.rpc("is_admin");
  if (!$("#adm")) return;
  if (!ok) {
    $("#adm").innerHTML = emptyBox("Page not available", "This page does not exist.");
    return;
  }
  loadAdminUsage();
  loadAdminTurso();
  loadAdminBroadcast();
  loadAdminFeedback();
  loadAdminAiTokens();
  await loadAdminUsers();
}

/* ---- AI usage: real tokens per provider, with a "runs out at" estimate ---- */
async function loadAdminAiTokens() {
  const box = $("#admAiTok");
  if (!box) return;
  const { data, error } = await sb.rpc("admin_ai_usage");
  if (!$("#admAiTok")) return;
  if (error || !Array.isArray(data)) { box.innerHTML = `<div class="ac-card"><h3>AI usage</h3><p class="ac-note">Could not load.</p></div>`; return; }
  let lim = {}; try { lim = JSON.parse(localStorage.getItem("pcn_ai_lim") || "{}") || {}; } catch (e) {}
  const now = new Date();
  const utc0 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const la = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const laMid = new Date(new Date(la.getFullYear(), la.getMonth(), la.getDate()).getTime() + (now.getTime() - la.getTime()));
  const laReset = new Date(Math.round(laMid.getTime() / 36e5) * 36e5);
  const RATE = { "llama-3.1-8b": [4119, 34868], "llama-3.3-70b": [26668, 204805] };
  const hhmm = (d) => d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const keys = {};
  data.forEach((r) => { const k = r.p + "|" + r.m; (keys[k] = keys[k] || []).push(r); });
  const defs = Object.keys(keys).sort().map((k) => {
    const [p, m] = k.split("|");
    const reset = p === "gemini" ? laReset : utc0;
    const nextReset = new Date(reset.getTime() + 864e5);
    const unit = p === "gemini" ? "requests" : p === "cloudflare" ? "neurons" : "tokens";
    const limit = Number(lim[k]) || (p === "gemini" ? (/gemini-3\.\d+-flash-lite/.test(m) ? 500 : 20) : p === "cloudflare" ? 10000 : 200000);
    const rows = keys[k].filter((r) => new Date(r.hr) >= reset);
    const cost = (r) => (p === "gemini" ? Number(r.c) : p === "cloudflare" ? ((RATE[m] || [26668, 204805])[0] * Number(r.i) + (RATE[m] || [26668, 204805])[1] * Number(r.o)) / 1e6 : Number(r.i) + Number(r.o));
    const used = rows.reduce((a, r) => a + cost(r), 0);
    const calls = rows.reduce((a, r) => a + Number(r.c), 0);
    const tok = rows.reduce((a, r) => a + Number(r.i) + Number(r.o), 0);
    const hrs = Math.max(0.5, (now - reset) / 36e5);
    const rate = used / hrs;
    let eta = "";
    if (used >= limit) eta = "Limit reached for today";
    else if (used <= 0) eta = "Not used yet today";
    else {
      const t = new Date(now.getTime() + ((limit - used) / rate) * 36e5);
      eta = t < nextReset ? "At this speed it runs out around " + hhmm(t) : "Should last until the reset";
    }
    const h24 = Array.from({ length: 24 }, (_, i) => { const h0 = Math.floor(now.getTime() / 36e5) * 36e5 - (23 - i) * 36e5; return keys[k].filter((r) => new Date(r.hr).getTime() === h0).reduce((a, r) => a + cost(r), 0); });
    return { k, p, m, unit, limit, used, calls, tok, eta, h24, pct: Math.min(100, (used / limit) * 100), reset: hhmm(nextReset) };
  });
  const fmt = (n) => (n >= 1e4 ? Math.round(n).toLocaleString() : Math.round(n * 10) / 10);
  const cards = defs.map((d) => {
    const mx = Math.max(1, ...d.h24);
    const bars = d.h24.map((v, i) => `<i title="${v ? fmt(v) + " " + d.unit : "none"}" style="display:inline-block;width:3.6%;margin-right:.4%;background:#f5a623;height:${v ? Math.max(3, Math.round((v / mx) * 40)) : 1}px;vertical-align:bottom"></i>`).join("");
    const col = d.pct >= 85 ? "#e5484d" : d.pct >= 60 ? "#f5a623" : "#2eb67d";
    return `<div class="ac-card"><h3 style="margin:0">${esc(d.p)} <span class="muted" style="display:inline;font-size:.8rem">${esc(d.m)}</span></h3>
      <div style="height:10px;border-radius:6px;background:rgba(127,127,127,.25);margin:8px 0 4px;overflow:hidden"><div style="width:${d.pct}%;height:100%;background:${col}"></div></div>
      <p style="margin:0;font-size:.9rem"><b>${fmt(d.used)}</b> of ${fmt(d.limit)} ${d.unit} used (${Math.round(d.pct)}%) \u00b7 ${d.calls} ${d.calls === 1 ? "call" : "calls"} \u00b7 ${fmt(d.tok)} tokens</p>
      <p class="ac-note" style="margin:4px 0">${esc(d.eta)}. Resets ${esc(d.reset)}.</p>
      <div style="height:42px;display:flex;align-items:flex-end;white-space:nowrap;overflow:hidden" aria-label="last 24 hours">${bars}</div>
      <p class="ac-note" style="margin:2px 0 0;font-size:.72rem">Last 24 hours, one bar per hour \u00b7 <a href="#" data-lim="${esc(d.k)}">Change limit</a></p></div>`;
  }).join("");
  box.innerHTML = `<div class="ac-card"><h3 style="margin:0 0 4px">AI usage today</h3><p class="ac-note" style="margin:0">Real counts from each answer. The limits are from the provider pages, so tap Change limit if yours differ (Gemini especially). <a href="#" id="aiTokRef">Refresh</a></p></div>${cards || '<div class="ac-card"><p class="ac-note">No AI answers counted yet. Ask PCN AI a question, then refresh.</p></div>'}`;
  box.onclick = (e) => {
    if (e.target.closest("#aiTokRef")) { e.preventDefault(); loadAdminAiTokens(); return; }
    const a = e.target.closest("[data-lim]");
    if (!a) return;
    e.preventDefault();
    const k = a.dataset.lim, d = defs.find((x) => x.k === k);
    const v = prompt("Daily limit for " + k + " (" + d.unit + ")", String(d.limit));
    if (v && Number(v) > 0) { lim[k] = Number(v); try { localStorage.setItem("pcn_ai_lim", JSON.stringify(lim)); } catch (er) {} loadAdminAiTokens(); }
  };
}

async function loadAdminUsage() {
  acctCss();
  const box = $("#admUsage");
  if (!box) return;
  const { data, error } = await sb.rpc("admin_usage", { p_days: 30 });
  if (!$("#admUsage") || error || !data) return;
  const rows = data.daily || [];
  const since = (n) => new Date(Date.now() - (n - 1) * 864e5).toISOString().slice(0, 10);
  const sum = (k, n) => rows.filter((r) => r.day >= since(n)).reduce((a, r) => a + Number(r[k] || 0), 0);
  const tiles = [
    ["Visits today", sum("visits", 1)],
    ["Visits 7 days", sum("visits", 7)],
    ["Visits 30 days", sum("visits", 30)],
    ["New visitors 7d", sum("new_visitors", 7)],
    ["Coin views 7d", sum("coin_views", 7)],
    ["Shares 7d", sum("shares", 7)],
  ];
  const days14 = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10));
  const vals = days14.map((d) => Number((rows.find((r) => r.day === d) || {}).visits || 0));
  const max = Math.max(1, ...vals);
  const bars = vals.map((v, i) => `<i title="${days14[i]}: ${v}" style="height:${Math.max(3, Math.round((v / max) * 70))}px"></i>`).join("");
  const top = (data.top_coins || [])
    .map((t) => `<div class="ac-row" style="padding:8px 0"><div class="ac-rt"><b>${esc(t.name || t.coin_id)} <span class="muted" style="display:inline">${esc((t.symbol || "").toUpperCase())}</span></b></div><span class="ac-pill soft">${Number(t.views)} ${Number(t.views) === 1 ? "view" : "views"}</span></div>`)
    .join("");
  box.innerHTML = `<div class="ac-card"><h3>Usage</h3><p>Private daily counts. No cookies, no IDs, no personal data.</p>
    <div class="us-grid">${tiles.map(([l, v]) => `<div><b>${v}</b><small>${l}</small></div>`).join("")}</div>
    <div class="us-bars">${bars}</div><p class="ac-note">Visits per day, last 14 days. Installs in 30 days: ${sum("installs", 30)}.</p>
    ${top ? `<h3 style="margin:14px 0 0;font-size:1rem">Most viewed coins (30 days)</h3>${top}` : ""}</div>`;
}

/* ---------- admin: what is saved in the long-term history database (Turso), by category ---------- */
async function tursoCall(qs) {
  const { data: ss } = await sb.auth.getSession();
  const tok = ss && ss.session && ss.session.access_token;
  const res = await fetch(SUPABASE_URL + "/functions/v1/pcn-history?type=admin" + qs, { headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + tok } });
  const j = await res.json();
  if (!res.ok) throw new Error(j.error || "failed");
  return j;
}
async function loadAdminTurso() {
  const box = $("#admTurso");
  if (!box) return;
  box.innerHTML = `<div class="ac-card"><h3>Long-term history</h3><p>Loading…</p></div>`;
  let j;
  try { j = await tursoCall(""); } catch (e) {
    if ($("#admTurso")) $("#admTurso").innerHTML = `<div class="ac-card"><h3>Long-term history</h3><p>Could not load: ${esc(e.message)}</p></div>`;
    return;
  }
  if (!$("#admTurso")) return;
  const cats = {};
  (j.tables || []).forEach((t) => (cats[t.cat] = cats[t.cat] || []).push(t));
  const fmtD = (v) => (v == null ? "-" : typeof v === "number" && v > 1e9 ? new Date(v * 1000).toISOString().slice(0, 10) : String(v));
  box.innerHTML = `<div class="ac-card"><h3>Long-term history</h3><p>What is saved in the history database. Tap a table to look inside.</p><div class="tu-cats">${Object.keys(cats)
    .map((c) => `<div><h4 class="tu-cat">${esc(c)}</h4><div class="tu-items">${cats[c]
      .map((t) => `<button class="tu-row" data-tu="${esc(t.name)}"><span><b>${esc(t.label)}</b><small>${t.error ? "error: " + esc(t.error) : fmtD(t.first) + " to " + fmtD(t.last)}</small></span><em>${t.error ? "!" : Number(t.rows || 0).toLocaleString()}</em></button>`)
      .join("")}</div></div>`)
    .join("")}</div><div id="tuView"></div></div>`;
  box.onclick = (e) => {
    const b = e.target.closest("[data-tu]");
    if (b) { const vv = $("#tuView"); if (vv) { vv.innerHTML = ""; vv.removeAttribute("style"); } tursoBrowse(b.dataset.tu, 0); }
    const pg = e.target.closest("[data-tupg]");
    if (pg) tursoBrowse(pg.dataset.tupg, +pg.dataset.p);
  };
}
async function tursoBrowse(table, page) {
  const v = $("#tuView");
  if (!v) return;
  const first = !v.firstElementChild;   // first open of a table: scroll to it; paging: stay where you are
  if (first) v.innerHTML = `<p style="margin-top:12px">Loading…</p>`;
  else { v.style.minHeight = v.offsetHeight + "px"; v.style.opacity = ".5"; v.style.pointerEvents = "none"; }   // keep the old rows on screen so the page does not jump
  let j;
  try { j = await tursoCall("&table=" + encodeURIComponent(table) + "&page=" + page); } catch (e) { v.style.opacity = ""; v.style.pointerEvents = ""; v.style.minHeight = ""; if (first) v.innerHTML = `<p>Could not load: ${esc(e.message)}</p>`; return; }
  const cell = (c) => (c == null ? "-" : typeof c === "number" ? (Math.abs(c) >= 1e5 ? Math.round(c).toLocaleString() : String(+c.toPrecision(7))) : esc(String(c).slice(0, 40)));
  v.innerHTML = `<h4 class="tu-cat" style="margin-top:14px">${esc(j.label)} (newest first)</h4><div class="tu-wrap"><table class="tu-t"><thead><tr>${j.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${j.rows.map((r) => `<tr>${r.map((c) => `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
  <div class="tu-pg"><button class="btn ghost" data-tupg="${esc(table)}" data-p="${Math.max(0, page - 1)}" ${page ? "" : "disabled"}>Newer</button><span>Page ${page + 1}</span><button class="btn ghost" data-tupg="${esc(table)}" data-p="${page + 1}" ${j.rows.length < 50 ? "disabled" : ""}>Older</button></div>`;
  v.style.opacity = ""; v.style.pointerEvents = ""; v.style.minHeight = "";
  if (first) v.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

async function loadAdminUsers() {
  const box = $("#adm");
  if (!box) return;
  const { data, error } = await sb.rpc("admin_list_users");
  if (!$("#adm")) return;
  if (error) {
    box.innerHTML = emptyBox("Could not load users", "Check your connection and try again.");
    return;
  }
  adm.users = data || [];
  box.innerHTML = `
    <div class="adm-sum" id="admSum"></div>
    <input id="admQ" type="search" placeholder="Search by email…" autocomplete="off" value="${esc(adm.q)}" style="width:100%;font:inherit;padding:12px;border-radius:12px;border:1px solid rgba(128,128,128,.35);margin-bottom:12px">
    <div id="admList"></div>`;
  $("#admQ").addEventListener("input", (e) => {
    adm.q = e.target.value.trim().toLowerCase();
    paintAdminList();
  });
  $("#admList").addEventListener("click", onAdminAction);
  paintAdminList();
}

function paintAdminList() {
  const u = adm.users;
  $("#admSum").innerHTML = `
    <div><b>${u.length}</b><small>Users</small></div>
    <div><b>${u.filter((x) => x.banned).length}</b><small>Banned</small></div>
    <div><b>${u.filter((x) => x.alerts_blocked && !x.banned).length}</b><small>Alerts blocked</small></div>`;
  const list = u.filter((x) => !adm.q || (x.email || "").toLowerCase().includes(adm.q));
  $("#admList").innerHTML = list.length
    ? list
        .map((x) => {
          const chips =
            (x.is_admin ? `<span class="adm-chip">Admin</span>` : "") +
            (x.banned ? `<span class="adm-chip red">Banned</span>` : "") +
            (x.alerts_blocked && !x.banned ? `<span class="adm-chip amber">Alerts blocked</span>` : "") +
            (!x.confirmed ? `<span class="adm-chip amber">Unconfirmed</span>` : "");
          const acts = x.is_admin
            ? ""
            : `<div class="adm-acts">
                <button class="adm-btn ${x.banned ? "" : "danger"}" data-a="ban" data-uid="${esc(x.user_id)}" data-v="${x.banned ? "0" : "1"}">${x.banned ? "Unban" : "Ban"}</button>
                ${x.banned ? "" : `<button class="adm-btn" data-a="block" data-uid="${esc(x.user_id)}" data-v="${x.alerts_blocked ? "0" : "1"}">${x.alerts_blocked ? "Allow alerts" : "Block alerts"}</button>`}
              </div>`;
          return `<div class="adm-user">
            <div><b>${esc(x.email || "(no email)")}</b>${chips}</div>
            <div class="muted" style="font-size:.88rem;margin-top:4px">Joined ${ago(x.joined_at)} · last seen ${ago(x.last_seen_at)} · ${esc(x.provider)}<br>${x.alerts_active} active / ${x.alerts_total} total alerts · ${x.push_devices} device${x.push_devices === 1 ? "" : "s"}</div>
            ${acts}
          </div>`;
        })
        .join("")
    : emptyBox("No users found", adm.q ? "Nothing matches that search." : "No one has signed up yet.");
}

async function onAdminAction(e) {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const uid = b.dataset.uid;
  const on = b.dataset.v === "1";
  const user = adm.users.find((x) => x.user_id === uid);
  const who = user?.email || "this user";
  let call;
  if (b.dataset.a === "ban") {
    const msg = on
      ? `Ban ${who}?\n\nThey will be signed out everywhere, can't sign in, and their alerts and notifications will be removed.`
      : `Unban ${who}? They will be able to sign in again.`;
    if (!confirm(msg)) return;
    call = sb.rpc("admin_set_ban", { target: uid, ban: on });
  } else {
    const msg = on
      ? `Block alerts for ${who}?\n\nThey can still sign in and browse, but can't create alerts. Their active alerts will be cancelled.`
      : `Allow ${who} to create alerts again?`;
    if (!confirm(msg)) return;
    call = sb.rpc("admin_set_alerts_block", { target: uid, blocked: on });
  }
  b.disabled = true;
  const { error } = await call;
  if (error) {
    b.disabled = false;
    return toast(error.message && /admin/i.test(error.message) ? "You can't change an admin." : "That didn't work. Please try again.");
  }
  toast("Done");
  loadAdminUsers();
}

/* ---------- account view ---------- */
function deleteAccountSheet() {
  openSheet(`
    <div class="sheet-head"><span></span><div><h2 id="sheetTitle">Delete account</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <p>This permanently deletes your account and everything in it: your portfolio, price alerts, portfolio alerts and notification settings. <b>This cannot be undone.</b></p>
    <label class="field"><span>Type DELETE to confirm</span><input id="delConfirm" autocomplete="off" autocapitalize="characters" placeholder="DELETE"></label>
    <p class="err" id="err" hidden></p>
    <button class="btn" type="button" id="delGo" disabled style="background:#dc2626;opacity:.5">Delete my account</button>
    <div style="height:10px"></div>
    <button class="btn ghost" type="button" data-close>Cancel</button>`);
  const go = $("#delGo");
  $("#delConfirm").addEventListener("input", (e) => {
    const ok = e.target.value.trim() === "DELETE";
    go.disabled = !ok;
    go.style.opacity = ok ? "1" : ".5";
  });
  go.onclick = async () => {
    const err = $("#err");
    err.hidden = true;
    go.disabled = true;
    go.textContent = "Deleting…";
    const { error } = await sb.rpc("delete_my_account");
    if (error) {
      go.disabled = false;
      go.textContent = "Delete my account";
      return showErr(err, /restricted/i.test(error.message || "") ? "This account is restricted and can't be deleted. Please contact support." : /admin/i.test(error.message || "") ? "Admin accounts can't be deleted from here." : "Could not delete the account. Please try again.");
    }
    try {
      if ("serviceWorker" in navigator && "PushManager" in window) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager.getSubscription();
        if (sub) await sub.unsubscribe();
      }
    } catch (_) {}
    try {
      await sb.auth.signOut({ scope: "local" });
    } catch (_) {}
    state.user = null;
    state.pushOn = false;
    state.pushSyncedFor = null;
    closeSheet();
    toast("Your account has been deleted");
    location.hash = "#market";
    route();
  };
}

async function signOut() {
  try {
    if ("serviceWorker" in navigator && "PushManager" in window) {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
    }
  } catch (_) {}
  await sb.auth.signOut();
  state.user = null;
  state.pushOn = false;
  state.pushSyncedFor = null;
  toast("Signed out");
  route();
}

/* ---------- push notifications ---------- */
const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () => (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
const needsIosInstall = () => isIos() && !isStandalone();
function iosBannerHtml() {
  if (!needsIosInstall()) return "";
  try {
    const t = Number(localStorage.getItem("pc_ios_hide") || 0);
    if (t && Date.now() - t < 7 * 864e5) return "";
  } catch (_) {}
  return `<div class="card" id="iosBanner" style="margin-top:14px"><b>📲 Get alerts on your iPhone</b><p>Alerts only work from the home screen app. Tap <b>Share</b>, then <b>Add to Home Screen</b>, then open PriceCheck NG from your home screen.</p><button class="link" type="button" id="iosClose">Not now</button></div>`;
}

const PUSH_STEPS = `<ol style="margin:10px 0 0;padding-left:20px;line-height:1.6">
    <li>Tap <b>Turn on notifications</b> above and allow the permission.</li>
    <li>In Chrome: menu (⋮) → Settings → Site settings → Notifications → allow this site.</li>
    <li>In your phone settings, open Apps → Chrome (or PriceCheck) → Notifications, and turn them on.</li>
    <li>Set the app's battery use to <b>Unrestricted</b>, and turn off battery saver and Do not disturb.</li>
    <li>On iPhone, alerts only work from the home screen app: tap Share, then Add to Home Screen, and open it from there.</li>
    <li>Sign out, sign in again, then tap <b>Send test notification</b>.</li>
  </ol>
  <p style="margin:10px 0 0">Telegram alerts also work as a backup. You can connect Telegram below.</p>`;
const PUSH_HELP = `<details class="card" style="margin-top:10px"><summary><b>Notifications not working?</b></summary>${PUSH_STEPS}</details>`;

function renderPushCard(el) {
  if (!el) return;
  if (el.dataset.full === "1") {
    el.innerHTML = "";
    return;
  }
  if (state.pushOn) {
    el.innerHTML = `<div class="card ok"><p>✈ Telegram is connected. Your alerts will arrive there.</p></div>`;
  } else {
    el.innerHTML = `<div class="card"><b>Connect Telegram to get alerts</b><p>Alerts are sent through Telegram, so you never miss one. No Telegram yet? Install it from <a href="https://play.google.com/store/apps/details?id=org.telegram.messenger" target="_blank" rel="noopener">Play Store</a> or the <a href="https://apps.apple.com/app/telegram-messenger/id686449807" target="_blank" rel="noopener">App Store</a>, make an account, then come back and tap Connect.</p><button class="btn" type="button" data-tg-connect>Connect Telegram</button></div>`;
  }
}

const b64ToU8 = (s) => {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
};

async function hasTelegram() {
  if (!state.user) return false;
  try {
    const { data } = await sb.from("telegram_links").select("chat_id").eq("user_id", state.user?.id || "00000000-0000-0000-0000-000000000000").limit(1).maybeSingle();
    return !!data;
  } catch (_) {
    return false;
  }
}
async function checkPush() {
  state.pushOn = await hasTelegram();
  if ($("#pushCard")) renderPushCard($("#pushCard"));
}

async function enablePush() {
  if (await hasTelegram()) {
    state.pushOn = true;
    return true;
  }
  await connectTelegram();
  return false;
}

// After sign-in, if this browser already allowed notifications, switch them back on quietly (no prompt, no message).
async function silentPush() {
  await checkPush();
}

// Make a brand-new push address for this phone (old ones can go stale without any sign) and save it.
async function renewPush() {
  if (!state.user || !pushSupported() || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const old = await reg.pushManager.getSubscription();
    const { data: key, error } = await sb.rpc("vapid_public_key");
    if (error || !key) return false;
    if (old) {
      try {
        await old.unsubscribe();
      } catch (_) {}
    }
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(key.trim()) });
    const j = sub.toJSON();
    const { error: e2 } = await sb
      .from("push_subscriptions")
      .upsert({ user_id: state.user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
    if (e2) return false;
    if (old && old.endpoint !== j.endpoint) await sb.from("push_subscriptions").delete().eq("endpoint", old.endpoint);
    try {
      localStorage.setItem("pc_push_renewed", String(Date.now()));
    } catch (_) {}
    return true;
  } catch (_) {
    return false;
  }
}

// Alerts need notifications: make sure this device is subscribed and saved for this account.
async function ensurePush() {
  if (!state.user) return false;
  state.pushOn = await hasTelegram();
  return state.pushOn;
}
const IOS_MSG = "On iPhone, tap Share, then Add to Home Screen, and open PriceCheck NG from your home screen. Then you can set alerts.";
const NEED_PUSH_MSG = "Connect Telegram first to set alerts. Open the Alerts tab and tap Connect Telegram.";

/* ---------- install banner (Android / Chrome) ---------- */
function installBannerHtml() {
  if (!state.installEvt || isStandalone()) return "";
  try {
    const t = Number(localStorage.getItem("pc_inst_hide") || 0);
    if (t && Date.now() - t < 7 * 864e5) return "";
  } catch (_) {}
  return `<div class="card" id="instBanner" style="margin-top:14px"><b>📲 Install PriceCheck NG</b><p>Add it to your home screen. It opens faster and your alerts arrive like a normal app.</p><div style="display:flex;gap:8px"><button class="btn" type="button" data-install style="flex:1">Install</button><button class="btn ghost" type="button" data-install-close style="flex:1">Not now</button></div></div>`;
}
function showInstallBanner() {
  const slot = document.querySelector("#list");
  if (!slot || document.querySelector("#instBanner") || document.querySelector("#iosBanner")) return;
  const html = installBannerHtml();
  if (!html) return;
  const bar = document.querySelector("#tgHome");
  if (bar) {
    // Float above the tab bar so the coin list below does not jump down when the banner appears late.
    bar.insertAdjacentHTML("beforebegin", html);
    const b = document.querySelector("#instBanner");
    if (b) b.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(72px + env(safe-area-inset-bottom,0px));z-index:40;margin:0;box-shadow:0 6px 24px rgba(0,0,0,.25);max-width:520px;margin-left:auto;margin-right:auto";
  }
}
document.addEventListener("click", async (e) => {
  if (e.target.closest("[data-install-close]")) {
    try {
      localStorage.setItem("pc_inst_hide", String(Date.now()));
    } catch (_) {}
    const b = document.querySelector("#instBanner");
    if (b) b.remove();
    return;
  }
  if (e.target.closest("[data-install]")) {
    if (!state.installEvt) return;
    state.installEvt.prompt();
    await state.installEvt.userChoice;
    state.installEvt = null;
    const b = document.querySelector("#instBanner");
    if (b) b.remove();
    const ib = $("#installBtn");
    if (ib) ib.hidden = true;
  }
});

/* ---------- install + service worker ---------- */
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.installEvt = e;
  $("#installBtn").hidden = false;
  showInstallBanner();
});
$("#installBtn").addEventListener("click", async () => {
  if (!state.installEvt) return;
  state.installEvt.prompt();
  await state.installEvt.userChoice;
  state.installEvt = null;
  $("#installBtn").hidden = true;
});
window.addEventListener("appinstalled", () => {
  track("install");
  $("#installBtn").hidden = true;
  const b = document.querySelector("#instBanner");
  if (b) b.remove();
});

if ("serviceWorker" in navigator) {
  const hadSW = !!navigator.serviceWorker.controller;
  let swReloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadSW && !swReloaded) { swReloaded = true; location.reload(); } });
  navigator.serviceWorker.register("sw.js").then((r) => { try { r.update(); } catch (_) {} }).catch(() => {});
  navigator.serviceWorker.addEventListener("message", (e) => {
    if (e.data?.type === "goto") location.hash = e.data.hash || "#alerts";
  });
}

addPortfolioTab();

// Ask the browser to keep this site's data (sign-in, notification setup) instead of clearing it when space or battery is low.
try {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
} catch (_) {}


/* ---------- bell: red dot + notification list ---------- */
(function bellInit() {
  const st = document.createElement("style");
  st.textContent = `.bellbtn{position:relative}.bellbtn.has-new::after{content:"";position:absolute;top:7px;right:8px;width:11px;height:11px;border-radius:50%;background:#e53935;border:2px solid #0b7a4b}.nt-item{padding:12px 0;border-bottom:1px solid rgba(128,128,128,.2)}.nt-item b{display:block}.nt-item.new b::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:#e53935;margin-right:8px}.nt-item p{margin:4px 0 0;white-space:pre-line}.nt-item small{display:block;opacity:.6;margin-top:4px}.nt-list{margin-bottom:12px}.nt-tabs{display:flex;gap:6px;margin:4px 0 8px}.nt-tabs button{flex:1;position:relative;font:inherit;font-weight:700;padding:10px;border-radius:12px;border:1px solid rgba(128,128,128,.3);background:none;color:inherit;cursor:pointer}.nt-tabs button.on{background:#0b7a4b;border-color:#0b7a4b;color:#fff}.nt-tabs button.dot::after{content:"";position:absolute;top:8px;right:10px;width:8px;height:8px;border-radius:50%;background:#e53935}.nt-panel[hidden]{display:none}.nt-sheet{height:min(82dvh,680px)}.nt-item.clip p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;cursor:pointer}.nt-item.clip::after{content:"Tap to read more";display:block;font-size:11.5px;font-weight:700;color:#0b7a4b;margin-top:4px;cursor:pointer}@media(min-width:900px){.nt-wrap{align-items:flex-start!important;justify-content:flex-end!important;padding:60px 28px 0!important}.nt-wrap .scrim{background:transparent}.nt-sheet{width:420px;max-width:420px;height:min(640px,calc(100dvh - 90px));border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.45);border:1px solid rgba(128,128,128,.25);animation:fade .15s ease}.nt-sheet .grab{display:none}}`;
  document.head.appendChild(st);
  const setDot = (n) => document.querySelectorAll(".bellbtn").forEach((b) => b.classList.toggle("has-new", n > 0));
  // News: the dot also shows when there is a headline newer than the last one this person opened.
  const NEWS_KEY = "pc_news_seen";
  const seenGet = () => {
    try {
      return localStorage.getItem(NEWS_KEY);
    } catch {
      return null;
    }
  };
  const seenSet = (v) => {
    try {
      localStorage.setItem(NEWS_KEY, v);
    } catch {}
  };
  let unreadN = 0,
    newsNew = false,
    newsChecked = 0;
  const paint = () => setDot(unreadN + (newsNew ? 1 : 0));
  async function latestNewsTime() {
    try {
      const { data } = await sb.from("news").select("published_at").order("published_at", { ascending: false }).limit(1);
      return data && data[0] ? data[0].published_at : null;
    } catch {
      return null;
    }
  }
  async function refreshBell() {
    if (state.user) {
      const { data, error } = await sb.rpc("my_unread");
      if (!error) unreadN = Number(data) || 0;
    } else unreadN = 0;
    if (Date.now() - newsChecked > 240000) {
      newsChecked = Date.now();
      const t = await latestNewsTime();
      if (t) {
        const seen = seenGet();
        if (!seen) {
          seenSet(t);
          newsNew = false;
        } else newsNew = new Date(t) > new Date(seen);
      }
    }
    paint();
  }
  document.addEventListener(
    "click",
    async (e) => {
      const b = e.target.closest(".bellbtn");
      if (!b) return;
      e.preventDefault();
      const signed = !!state.user;
      const startNews = !signed || (newsNew && !unreadN);
      openSheet(
        `<div class="sheet-head"><span></span><div><h2 id="sheetTitle">Notifications</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>` +
          `<div class="nt-tabs" id="ntTabs"><button type="button" data-t="n" class="${startNews ? "" : "on"}${signed && unreadN ? " dot" : ""}">Alerts</button><button type="button" data-t="w" class="${startNews ? "on" : ""}${newsNew ? " dot" : ""}">News</button></div>` +
          `<div class="nt-panel" id="ntPanelN"${startNews ? " hidden" : ""}>` +
          (signed
            ? `<div class="nt-list" id="ntList"><p class="muted">Loading…</p></div><a class="btn ghost" href="#alerts" data-close>Go to my alerts</a>`
            : `<p class="muted" style="margin:6px 0 10px">Sign in to see your price alert notifications.</p><button class="btn ghost" type="button" id="ntSignin">Sign in</button>`) +
          `</div>` +
          `<div class="nt-panel" id="ntPanelW"${startNews ? "" : " hidden"}><div class="nt-list" id="ntNews"><p class="muted">Loading…</p></div><a class="btn ghost" href="news">See all news</a></div>`
      );
      const tabs = $("#ntTabs");
      if (tabs) { const sh = tabs.closest(".sheet"); if (sh) { sh.classList.add("nt-sheet"); if (sh.parentElement) sh.parentElement.classList.add("nt-wrap"); } }
      if (tabs)
        tabs.onclick = (ev) => {
          const t = ev.target.closest("button");
          if (!t) return;
          tabs.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === t));
          $("#ntPanelN").hidden = t.dataset.t !== "n";
          $("#ntPanelW").hidden = t.dataset.t !== "w";
        };
      const si = $("#ntSignin");
      if (si) si.onclick = () => authSheet("in", "Sign in to see your notifications.");
      const [notif, news] = await Promise.all([
        signed ? sb.rpc("my_notifications") : Promise.resolve({ data: [] }),
        sb.from("news").select("source,title,url,published_at").order("published_at", { ascending: false }).limit(6),
      ]);
      const box = $("#ntList");
      if (box) {
        const rows = Array.isArray(notif.data) ? notif.data : [];
        box.innerHTML = rows.length
          ? rows.map((r) => `<div class="nt-item ${r.is_new ? "new" : ""}"><b>${esc(r.title)}</b><p>${esc(r.body)}</p><small>${ago(r.created_at)}</small></div>`).join("")
          : `<p class="muted">No notifications yet.</p>`;
      }
      const nb = $("#ntNews");
      if (nb) {
        const items = Array.isArray(news.data) ? news.data : [];
        nb.innerHTML = items.length
          ? items
              .map(
                (r) =>
                  `<a class="nt-item" style="display:block;color:inherit;text-decoration:none" href="${/^https?:\/\//i.test(r.url || "") ? esc(r.url) : "#"}" target="_blank" rel="noopener nofollow"><b>${esc(r.title)}</b><small>${esc(r.source)} · ${ago(r.published_at)}</small></a>`
              )
              .join("")
          : `<p class="muted">No news yet.</p>`;
        if (items[0]) seenSet(items[0].published_at);
        newsNew = false;
      }
      if (box) {
        box.querySelectorAll(".nt-item").forEach((it) => { const pp = it.querySelector("p"); if (pp && pp.textContent.length > 170) it.classList.add("clip"); });
        box.onclick = (ev) => { const it = ev.target.closest(".nt-item.clip"); if (it) it.classList.remove("clip"); };
      }
      if (signed) {
        await sb.rpc("mark_notifications_seen");
        unreadN = 0;
      }
      paint();
    },
    true
  );
  sb.auth.onAuthStateChange(() => setTimeout(refreshBell, 300));
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshBell();
  });
  setInterval(() => {
    if (!document.hidden) refreshBell();
  }, 60000);
  setTimeout(refreshBell, 1500);
})();

/* ---------- admin: send a notification to everyone ---------- */
function loadAdminBroadcast() {
  acctCss();
  const box = $("#admBroadcast");
  if (!box) return;
  const f = "width:100%;box-sizing:border-box;font:inherit;padding:12px;border:1px solid rgba(127,127,127,.35);border-radius:12px;background:transparent;color:inherit";
  box.innerHTML = `<div class="ac-card"><h3 style="margin:0 0 10px">Send notification to everyone</h3>
    <input id="bcTitle" maxlength="80" placeholder="Title (e.g. 📢 New feature)" autocomplete="off" style="${f}">
    <textarea id="bcBody" maxlength="300" rows="3" placeholder="Message (up to 300 characters)" style="${f};margin-top:8px;resize:vertical"></textarea>
    <button class="ac-btn" type="button" id="bcSend" style="margin-top:8px">Send to all users</button>
    <p class="ac-note" id="bcMsg" style="margin-top:8px"></p></div>`;
  $("#bcSend").onclick = async () => {
    const title = $("#bcTitle").value.trim(), body = $("#bcBody").value.trim();
    const msg = $("#bcMsg");
    if (!title || !body) { msg.textContent = "Write a title and a message first."; return; }
    if (!confirm('Send this to ALL users?\n\n' + title + '\n' + body)) return;
    msg.textContent = "Sending…";
    $("#bcSend").disabled = true;
    const { data, error } = await sb.rpc("admin_broadcast", { p_title: title, p_body: body });
    $("#bcSend").disabled = false;
    if (error) { msg.textContent = "Could not send: " + error.message; return; }
    msg.textContent = "Sent to " + data + " users. Push and Telegram go out within a minute.";
    $("#bcTitle").value = ""; $("#bcBody").value = "";
  };
}

/* ---------- admin: PCN AI feedback (likes and dislikes) ---------- */
async function loadAdminFeedback() {
  acctCss();
  const box = $("#admFeedback");
  if (!box) return;
  const { data, error } = await sb.rpc("admin_feedback_list", { p_limit: 50 });
  if (!$("#admFeedback") || error || !Array.isArray(data)) return;
  const nNew = data.filter((x) => x.status === "new").length;
  const rows = data.map((x) => `<div class="fbk" data-id="${x.id}" style="border-top:1px solid rgba(127,127,127,.25);padding:10px 0">
      <div style="display:flex;justify-content:space-between;gap:8px;font-size:.8rem;opacity:.8"><span>${x.rating === "up" ? "\ud83d\udc4d" : "\ud83d\udc4e"} ${esc(x.issue || "")} \u00b7 ${esc(x.mode || "")}</span><span>${esc(String(x.created_at).slice(0, 16).replace("T", " "))}</span></div>
      ${x.note ? `<p style="margin:6px 0 0"><b>${esc(x.note)}</b></p>` : ""}
      <p style="margin:6px 0 0;font-size:.85rem"><b>Q:</b> ${esc(x.question || "")}</p>
      <details style="margin-top:4px"><summary style="font-size:.8rem;cursor:pointer;opacity:.8">Show answer</summary><p style="font-size:.82rem;white-space:pre-wrap;margin:6px 0 0">${esc(x.answer || "")}</p></details>
      <button class="ac-btn fbk-b" type="button" data-st="${x.status === "new" ? "done" : "new"}" style="margin-top:8px;padding:6px 12px;font-size:.8rem">${x.status === "new" ? "Mark as fixed" : "Reopen"}</button></div>`).join("");
  box.innerHTML = `<div class="ac-card"><h3 style="margin:0 0 4px">PCN AI feedback</h3><p class="ac-note" style="margin:0 0 6px">${nNew} new \u00b7 latest 50</p>${rows || '<p class="ac-note">No feedback yet.</p>'}</div>`;
  box.onclick = async (e) => {
    const b = e.target.closest(".fbk-b");
    if (!b) return;
    b.disabled = true;
    await sb.rpc("admin_feedback_set_status", { p_id: Number(b.closest(".fbk").dataset.id), p_status: b.dataset.st });
    loadAdminFeedback();
  };
}

/* Bottom bar: signed-out visitors see "Sign up" where signed-in users see "Alerts" (like CoinGecko) */
function paintTab() {
  const a = document.querySelector('.tabs a[data-tab="alerts"]');
  if (!a) return;
  const sp = a.querySelector("span"), sv = a.querySelector("svg");
  if (!sp || !sv) return;
  if (!a.__orig) a.__orig = { t: sp.textContent, s: sv.innerHTML };
  const out = !state.user;
  sp.textContent = out ? "Sign up" : a.__orig.t;
  sv.innerHTML = out ? '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>' : a.__orig.s;
  a.setAttribute("aria-label", out ? "Sign up" : a.__orig.t);
  if (!a.__h) {
    a.__h = true;
    a.addEventListener("click", (e) => {
      if (!state.user) { e.preventDefault(); authSheet("in"); }
    });
  }
}

/* ---------- boot ---------- */
sb.auth.onAuthStateChange((ev, session) => {
  state.user = session?.user ?? null;
  setTimeout(paintTab, 0);
  if (ev === "SIGNED_OUT") {
    state.pushSyncedFor = null;
    state.watch = new Set();
    state.watchFor = null;
    state.tab = "all";
  }
  if (state.user && (ev === "SIGNED_IN" || ev === "INITIAL_SESSION")) {
    setTimeout(silentPush, 0);
    setTimeout(loadPlan, 0);
  }
  if (ev === "PASSWORD_RECOVERY") setTimeout(recoverySheet, 0);
  if (ev === "SIGNED_OUT" || ev === "USER_UPDATED") setTimeout(route, 0);
});

(async () => {
  const {
    data: { session },
  } = await sb.auth.getSession();
  state.user = session?.user ?? null;
  paintTab();
  const wasBanned = /banned/i.test(authErr);
  if (wasBanned) history.replaceState(null, "", location.pathname + "#market");
  route();
  silentPush();
  if (wasBanned) {
    openSheet(`<div class="done"><div class="big">🚫</div><h2 id="sheetTitle">Account banned</h2><p>Your account has been banned and can't sign in.</p><button class="btn" type="button" data-close>OK</button></div>`);
  }
})();
/* ---------- Telegram link ---------- */
const TG_BOT = "pricecheck_ng_alerts_bot";

async function connectTelegram() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) {
    toast("Please sign in first, then try again.");
    return;
  }
  openSheet(`<h2 id="sheetTitle">Connect Telegram</h2>
    <p class="muted" style="margin:0 0 12px">Your alerts arrive in Telegram, instantly and reliably. It takes about 10 seconds.</p>
    <ol style="margin:0 0 14px;padding-left:20px;line-height:1.7">
      <li>Tap <b>Open Telegram</b> below.</li>
      <li>In Telegram, press <b>Start</b>.</li>
      <li>Come back here. You are connected.</li>
    </ol>
    <button class="btn" type="button" id="tgGo">Open Telegram</button>
    <p class="muted" style="margin:12px 0 0;font-size:.85rem">No Telegram yet? Install it free from the <a href="https://play.google.com/store/apps/details?id=org.telegram.messenger" target="_blank" rel="noopener">Play Store</a> or <a href="https://apps.apple.com/app/telegram-messenger/id686449807" target="_blank" rel="noopener">App Store</a>, create your account, then tap Open Telegram.</p>
    <p id="tgErr" class="muted" style="margin:8px 0 0;color:#d93b3b"></p>`);
  const go = document.getElementById("tgGo");
  if (!go) return;
  go.onclick = async () => {
    go.disabled = true;
    const { data: token, error } = await sb.rpc("create_telegram_link");
    if (error || !token) {
      go.disabled = false;
      const e = document.getElementById("tgErr");
      if (e) e.textContent = "Could not start the link. Please try again.";
      return;
    }
    location.href = `https://t.me/${TG_BOT}?start=${encodeURIComponent(token)}`;
  };
}

async function disconnectTelegram() {
  const { data } = await sb.auth.getUser();
  if (!data?.user) return;
  const { error } = await sb.from("telegram_links").delete().eq("user_id", data.user.id);
  if (!error) {
    // Without Telegram, "Telegram only" would send nothing: reset to both
    await sb
      .from("notification_prefs")
      .update({ channel: "both", updated_at: new Date().toISOString() })
      .eq("user_id", data.user.id);
  }
  toast(error ? "Could not disconnect. Try again." : "Telegram disconnected");
  route();
}

async function setAlertChannel(value) {
  const { data } = await sb.auth.getUser();
  if (!data?.user) return;
  const { error } = await sb
    .from("notification_prefs")
    .upsert(
      { user_id: data.user.id, channel: value, updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
  toast(error ? "Could not save. Try again." : "Saved");
  route();
}

/* ---------- daily summary (Telegram) ---------- */
const browserTz = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch (_) {
    return "UTC";
  }
};
const hourLabel = (h) => `${h % 12 || 12}:00 ${h < 12 ? "AM" : "PM"}`;

async function saveSummary(patch) {
  if (!state.user) return;
  const { data: row } = await sb.from("daily_summary").select("enabled,hour").maybeSingle();
  const next = { user_id: state.user.id, enabled: row?.enabled ?? false, hour: row?.hour ?? 8, tz: browserTz(), updated_at: new Date().toISOString(), ...patch };
  const { error } = await sb.from("daily_summary").upsert(next, { onConflict: "user_id" });
  return error;
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-tg-connect]")) connectTelegram();
  if (e.target.closest("[data-tg-disconnect]")) disconnectTelegram();
  const ch = e.target.closest("[data-alert-channel]");
  if (ch) setAlertChannel(ch.getAttribute("data-alert-channel"));
  const mv = e.target.closest("[data-mv]");
  if (mv && state.user) {
    (async () => {
      const k = mv.getAttribute("data-mv");
      const { data: row } = await sb.from("move_prefs").select("majors,watchlist").maybeSingle();
      const next = { user_id: state.user.id, majors: !!row?.majors, watchlist: !!row?.watchlist, updated_at: new Date().toISOString() };
      next[k] = !next[k];
      const { error } = await sb.from("move_prefs").upsert(next, { onConflict: "user_id" });
      toast(error ? "Could not save. Try again." : next[k] ? "Turned on" : "Turned off");
      route();
    })();
  }
  if (e.target.closest("[data-ds-toggle]")) {
    (async () => {
      const { data: row } = await sb.from("daily_summary").select("enabled").maybeSingle();
      const err = await saveSummary({ enabled: !row?.enabled });
      toast(err ? "Could not save. Try again." : row?.enabled ? "Daily summary off" : "Daily summary on");
      route();
    })();
  }
});
document.addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-ds-hour]");
  if (!sel) return;
  const err = await saveSummary({ hour: Number(sel.value) });
  toast(err ? "Could not save. Try again." : "Saved");
});

/* ---------- account page (new layout) ---------- */
function acIco(n) {
  const P = {
    user: '<circle cx="12" cy="8" r="4" fill="currentColor" stroke="none"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7z" fill="currentColor" stroke="none"/>',
    check: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="M7.5 12.5l3 3 6-6.5" stroke="#fff"/>',
    bell: '<path d="M6 16v-5a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    send: '<path d="M3 11l18-8-8 18-2-8z" fill="currentColor"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    unlink: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/><path d="M4 4l16 16"/>',
    tg: '<circle cx="12" cy="12" r="12" fill="#229ed9" stroke="none"/><path d="M5.5 11.8l12-4.7c.6-.2 1 .1.9.8l-2 9.6c-.1.6-.5.8-1 .5l-3-2.2-1.5 1.4c-.2.2-.3.3-.6.3l.2-3.1 5.6-5c.2-.2 0-.3-.4-.1l-6.9 4.4-3-.9c-.6-.2-.6-.6.1-.9z" fill="#fff" stroke="none"/>',
  };
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ""}</svg>`;
}

function acRow(icon, title, sub, tail, tag, attrs) {
  const ic = icon === "tg" ? `<span class="ac-ic tg">${acIco("tg")}</span>` : `<span class="ac-ic">${acIco(icon)}</span>`;
  const body = `${ic}<div class="ac-rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ""}</div>${tail || ""}`;
  return `<${tag || "div"} class="ac-row"${attrs ? " " + attrs : ""}>${body}</${tag || "div"}>`;
}

function acctCss() {
  if (document.getElementById("acctCss")) return;
  const s = document.createElement("style");
  s.id = "acctCss";
  s.textContent = `
.pf-ht{display:none}
@media(min-width:960px){
main:has(#pf){max-width:1240px}
main:has(#pf) .page>h1{font-size:2rem;margin:10px 0 18px}
#pf{display:grid;grid-template-columns:400px minmax(0,1fr);gap:24px;align-items:start}
#pf .pf-l{position:sticky;top:16px}
#pf .pf-r #pfHist{margin-top:0!important}
#pf .cp-price{padding:22px 24px}
#pf .cp-price .big{font-size:2.7rem;line-height:1.1;margin:6px 0 10px}
#pf .cp-price small{letter-spacing:.08em;font-size:.78rem}
#pf .pf-btns{margin:14px 0 6px}
#pf .pf-btns .btn,#pf .pf-btns .ac-btn{padding:14px;font-size:1rem}
#pf .pf-ht{display:block;margin:22px 0 4px;font-size:1.15rem}
#pf .pf-hold{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:14px;margin-top:10px!important}
#pf .pf-hold .pf-row{margin:0!important}
#pf .cp-card{padding:20px}
}
.tu-cat{margin:14px 0 4px;font-size:.8rem;text-transform:uppercase;letter-spacing:.04em;opacity:.65}
.tu-row{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;padding:10px 12px;margin:0 0 6px;border:1px solid rgba(127,127,127,.25);border-bottom-width:3px;border-radius:12px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.tu-row small{display:block;opacity:.65;font-size:.78rem;margin-top:2px}.tu-row em{font-style:normal;font-weight:800}
.tu-wrap{overflow-x:auto;border:1px solid rgba(127,127,127,.22);border-radius:12px}.tu-t{border-collapse:collapse;width:100%;font-size:.82rem}
.tu-t th,.tu-t td{padding:7px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid rgba(127,127,127,.15)}.tu-t th:first-child,.tu-t td:first-child{text-align:left}
.tu-pg{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px}.tu-pg .btn{width:auto;padding:8px 16px}
.adm-ts{border-bottom:1px solid rgba(127,127,127,.28);margin:4px 0 12px}.adm-tsc{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.adm-tsc::-webkit-scrollbar{display:none}.adm-tsc button{flex:none;border:0;background:none;color:inherit;opacity:.6;font:inherit;font-weight:700;font-size:1.02rem;padding:12px 16px;cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-1px;white-space:nowrap}.adm-tsc button.on{opacity:1;border-bottom-color:#12a150}
.adm-p[hidden]{display:none}
.tu-items{display:grid;grid-template-columns:1fr;gap:8px}.tu-items .tu-row{margin:0;height:100%}
@media(min-width:720px){.tu-items{grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}}
@media(min-width:960px){#admPage #adm .adm-sum{max-width:520px}.tu-t{font-size:.9rem}.tu-t th,.tu-t td{padding:8px 14px}}
.acct h1{margin-bottom:2px}.acct-sub{margin:0 0 14px;opacity:.7}
.ac-card{border:1px solid rgba(127,127,127,.22);border-radius:18px;padding:14px;margin:0 0 12px;background:rgba(127,127,127,.05)}
.ac-card h3{margin:0 0 2px;font-size:1.05rem}
.ac-card>p{margin:0 0 6px;opacity:.7;font-size:.9rem}
.ac-prof{display:flex;align-items:center;gap:14px;background:rgba(11,125,77,.08)}
.ac-av{width:52px;height:52px;border-radius:50%;background:#0b7d4d;color:#fff;display:grid;place-items:center;flex:none}
.ac-av svg{width:30px;height:30px}
.ac-pt{display:flex;flex-direction:column;gap:3px;min-width:0}
.ac-pt b{overflow-wrap:anywhere}
.ac-ok{color:#0b7d4d;display:flex;align-items:center;gap:6px;font-size:.9rem}
.ac-ok svg{width:18px;height:18px}
.ac-warn{font-size:.85rem;color:#b45309}
.ac-row{display:flex;align-items:center;gap:12px;padding:10px 0;color:inherit;text-decoration:none;border-top:1px solid rgba(127,127,127,.18)}
.ac-card>.ac-row:first-child,.ac-card>p+.ac-row,.ac-card>h3+.ac-row{border-top:0}
.ac-ic{width:42px;height:42px;border-radius:50%;background:rgba(11,125,77,.1);color:#0b7d4d;display:grid;place-items:center;flex:none}
.ac-ic.tg{background:none}.ac-ic.tg svg{width:42px;height:42px}
.ac-rt{flex:1;min-width:0;display:flex;flex-direction:column}
.ac-rt b{font-size:1rem}.ac-rt small{opacity:.7;font-size:.85rem;line-height:1.35}
.ac-pill{border:0;font:inherit;font-size:.75rem;font-weight:700;letter-spacing:.03em;padding:6px 12px;border-radius:999px;background:#0b7d4d;color:#fff;flex:none}
.ac-pill.soft{background:rgba(11,125,77,.15);color:#0b7d4d}
.ac-pill.off{background:rgba(127,127,127,.2);color:inherit}
.ac-chev{width:18px;height:18px;opacity:.5;flex:none}
.ac-card [data-tg-disconnect]{display:inline-flex;width:auto;margin-top:10px;padding:8px 14px;font-size:.88rem;border-radius:10px}
.ac-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;box-sizing:border-box;margin-top:8px;padding:12px;border-radius:12px;border:1px solid rgba(11,125,77,.3);background:rgba(11,125,77,.07);color:#0b7d4d;font:inherit;font-weight:600}
.ac-btn svg{width:18px;height:18px}
.ac-sw{position:relative;width:52px;height:30px;border-radius:999px;border:0;background:rgba(127,127,127,.35);flex:none;padding:0;transition:background .2s}
.ac-sw i{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .2s}
.ac-sw.on{background:#0b7d4d}.ac-sw.on i{transform:translateX(22px)}
.ac-seg{display:grid;grid-template-columns:repeat(3,1fr);margin-top:10px;border:1px solid rgba(127,127,127,.25);border-radius:14px;overflow:hidden}
.ac-seg button{display:flex;align-items:center;justify-content:center;gap:8px;padding:14px 4px;border:0;background:none;color:inherit;font:inherit;font-weight:600}
.ac-seg button+button{border-left:1px solid rgba(127,127,127,.22)}
.ac-seg .rd{width:18px;height:18px;border-radius:50%;border:2px solid currentColor;opacity:.55;box-sizing:border-box}
.ac-seg .on{background:#0b7d4d;color:#fff}
.ac-seg .on .rd{opacity:1;border:5px solid #fff;background:#0b7d4d}
.ac-sel{font:inherit;padding:10px 12px;border-radius:12px;border:1px solid rgba(127,127,127,.3);background:transparent;color:inherit}
.ac-note{margin:4px 0 0;font-size:.82rem;opacity:.7;line-height:1.4}
.ac-help summary{list-style:none;cursor:pointer;border-top:0!important}
.ac-help summary::-webkit-details-marker{display:none}
.ac-help-body{padding:0 0 10px 54px;font-size:.9rem;line-height:1.6}
.ac-help-body ol{margin:0;padding-left:18px}.ac-help-body p{margin:8px 0 0}
.ac-quiet{display:block;text-align:center;margin:4px 0 12px;opacity:.7;font-size:.9rem;color:inherit}
.ac-btn[hidden]{display:none}
.ac-seg.mk-tabs button{padding:12px 4px}
.more .ac-btn{margin:14px 0 4px;padding:14px}
.pf-btns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 4px}
.pf-btns .btn,.pf-btns .ac-btn{margin:0;height:100%;box-sizing:border-box}
.pf-row{border:1px solid rgba(127,127,127,.22)!important;border-radius:18px!important;padding:14px!important;margin:0 0 12px!important;background:rgba(127,127,127,.05)}
.us-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}
.us-grid div{background:rgba(11,125,77,.08);border-radius:12px;padding:10px 6px;text-align:center}
.us-grid b{display:block;font-size:1.25rem}
.us-grid small{opacity:.7;font-size:.72rem}
.us-bars{display:flex;align-items:flex-end;gap:4px;height:74px;margin-top:6px}
.us-bars i{flex:1;background:#0b7d4d;border-radius:4px 4px 0 0}
.pl-t{margin:10px 0 2px}
.pl-r{display:grid;grid-template-columns:1fr 56px 56px;align-items:center;padding:9px 0;border-top:1px solid rgba(127,127,127,.18);font-size:.92rem}
.pl-r span:not(:first-child),.pl-r b{text-align:center}
.pl-r b{color:#0b7d4d}
.pl-h{border-top:0;font-size:.8rem;opacity:.75;font-weight:700}
.ac-plusbadge{display:inline-block;margin-top:4px;font-size:.72rem;font-weight:800;letter-spacing:.04em;padding:3px 9px;border-radius:999px;background:linear-gradient(135deg,#f5c542,#e8a317);color:#4a3200}
.ac-tip{display:flex;align-items:center;gap:12px;margin:0 0 12px;padding:12px 14px;border-radius:16px;background:rgba(34,158,217,.1);border:1px solid rgba(34,158,217,.3);color:inherit;text-decoration:none;font-size:.92rem;line-height:1.35}
.ac-tip-ic{flex:none;width:36px;height:36px;border-radius:50%;background:#229ed9;color:#fff;display:flex;align-items:center;justify-content:center;font-size:1.1rem}
.ac-tip span:nth-child(2){flex:1}
.pl-buy{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:14px}
.pl-b{background:#0b7d4d;color:#fff;border:0;border-radius:12px;padding:10px 4px;font:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px}
.pl-b b{font-size:1.1rem;color:#fff}
.pl-b span{font-size:.78rem;opacity:.9}
.pl-b:disabled{opacity:.6}
.pl-card{background:rgba(11,125,77,.06);border-color:rgba(11,125,77,.25)}
.pl-card summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px}
.pl-card summary::-webkit-details-marker{display:none}
.pl-chev{transition:transform .2s}
.pl-card[open] .pl-chev{transform:rotate(90deg)}
.ac-del{display:block;margin:6px auto 0;background:none;border:0;color:#dc2626;font:inherit;font-size:.9rem;padding:10px}
.acct .ac-card{padding:6px 14px;margin:0 0 10px}
.acct .ac-card h3{margin:8px 0 0}
.acct .ac-card>p{margin:0 0 2px}
.acct .ac-row{padding:6px 0}
.acct .ac-ic{width:34px;height:34px}.acct .ac-ic.tg svg{width:34px;height:34px}.acct .ac-ic svg{width:20px;height:20px}
.acct .ac-rt small{line-height:1.25}
.acct .ac-prof{padding:8px 14px;gap:12px}.acct .ac-av{width:44px;height:44px}.acct .ac-av svg{width:26px;height:26px}
.acct .ac-note{margin:0 0 6px}
.acct .ac-sel{padding:6px 10px}
.acct .ac-card [data-tg-disconnect]{margin:4px 0 6px}
.acct .ac-quiet{margin:0 0 8px}
`;
  document.head.appendChild(s);
}

function renderAccount() {
  if (!state.user) {
    view.innerHTML = gate("Sign in with Google to set price alerts and get notified on your phone.");
    return;
  }
  acctCss();
  const confirmed = !!state.user.email_confirmed_at;
  const chev = `<span class="ac-chev">${acIco("chev")}</span>`;
  view.innerHTML = `<section class="page acct"><h1>Account</h1><p class="acct-sub">Manage your profile, notifications and alert settings.</p>
    <div class="ac-card ac-prof"><div class="ac-av">${acIco("user")}</div><div class="ac-pt"><b>${esc(state.user.email)}</b>${
      confirmed ? `<span class="ac-ok">${acIco("check")} Email verified</span>` : `<span class="ac-warn">Email not confirmed yet. Alerts need a confirmed email.</span>`
    }</div></div>
    <div id="pushCard" data-full="1"></div>
    <div id="tgCard"></div>
    <div id="adminSlot"></div>
    <div id="delSlot"></div></section>${footer()}`;
  renderPushCard($("#pushCard"));
  telegramCardHtml().then((h) => {
    if ($("#tgCard")) $("#tgCard").innerHTML = h;
  });
  // Only an explicit "not admin" answer shows the delete button. If the check fails (network, session not ready), try once more and otherwise show nothing.
  const adminCheck = (again) => sb.rpc("is_admin").then(({ data, error }) => {
    if (!$("#adminSlot")) return;
    if (error || data === null || data === undefined) {
      if (again) setTimeout(() => adminCheck(false), 1500);
      return;
    }
    if (data === true) {
      $("#adminSlot").innerHTML = `<a class="ac-quiet" href="#admin">Admin dashboard</a>`;
    } else {
      $("#delSlot").innerHTML = `<button class="ac-del" type="button" id="delAcct">Delete my account</button>`;
      $("#delAcct").onclick = deleteAccountSheet;
    }
  });
  adminCheck(true);
}

function renderSecurity() {
  if (!state.user) {
    view.innerHTML = gate("Sign in with Google to see your login and security settings.");
    return;
  }
  const u = state.user;
  const when = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Not available");
  const prov = ((u.app_metadata && u.app_metadata.provider) || "google").replace(/^./, (c) => c.toUpperCase());
  const sec = "padding:22px 0;border-top:1px solid rgba(127,127,127,.22)";
  const h2 = "font-size:1.35rem;margin:0 0 8px";
  const mu = "opacity:.72;margin:0 0 10px;line-height:1.5";
  view.innerHTML = `<section class="page"><h1 style="margin-bottom:6px">Login and security</h1>
    <p style="${mu}"><a href="#market">&larr; Back</a></p>
    <div style="${sec}"><h2 style="${h2}">Email</h2><p style="${mu}">${esc(u.email || "")}</p></div>
    <div style="${sec}"><h2 style="${h2}">Sign-in</h2>
      <p style="${mu}">You sign in with <b>${esc(prov)}</b>. We never see or store a password.</p>
      <p style="${mu}">Last sign-in: <b>${esc(when(u.last_sign_in_at))}</b><br>Account created: <b>${esc(when(u.created_at))}</b></p></div>
    <div style="${sec}"><h2 style="${h2}">Sessions</h2>
      <p style="${mu}">Sign out of every other browser and app device. This one stays signed in.</p>
      <button type="button" id="soOthers" style="display:block;width:100%;font:inherit;font-weight:700;font-size:1rem;padding:14px;border-radius:14px;background:#fff;color:#10201a;border:2px solid #cfd8e3;border-bottom-width:5px;cursor:pointer">Sign out other devices</button></div>
    <div style="${sec}"><h2 style="${h2}">Delete Account</h2>
      <p style="${mu}">This account will no longer be available, and all your saved data will be permanently deleted.</p>
      <button type="button" id="delAcct" style="display:block;width:100%;font:inherit;font-weight:700;font-size:1rem;padding:14px;border-radius:14px;background:#ff3b30;color:#fff;border:0;border-bottom:5px solid #d62c22;cursor:pointer">Delete Account</button></div>
    </section>${footer()}`;
  $("#soOthers").onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    const { error } = await sb.auth.signOut({ scope: "others" });
    b.disabled = false;
    toast(error ? "Could not sign out other devices. Please try again." : "Signed out of all other devices");
  };
  // The server refuses to delete admin accounts, so the button is always shown and the sheet explains if it is refused.
  $("#delAcct").onclick = deleteAccountSheet;
}

async function renderComms() {
  if (!state.user) {
    view.innerHTML = gate("Sign in with Google to manage how PriceCheck NG contacts you.");
    return;
  }
  acctCss();
  const uid = state.user.id;
  const [tg, ds, mp] = await Promise.all([
    sb.from("telegram_links").select("chat_id").eq("user_id", uid).limit(1).maybeSingle(),
    sb.from("daily_summary").select("enabled,hour").maybeSingle(),
    sb.from("move_prefs").select("majors,watchlist").maybeSingle(),
  ]);
  const hasTg = !!tg.data;
  const dsOn = !!ds.data?.enabled && hasTg;
  const dsHour = ds.data?.hour ?? 8;
  const sw = (on, attr, label, off) => `<button type="button" class="ac-sw${on ? " on" : ""}" role="switch" aria-checked="${!!on}" aria-label="${label}" ${off ? "disabled" : attr}><i></i></button>`;
  const row = (title, desc, sw2, dim) => `<div style="display:flex;align-items:center;gap:14px;padding:18px 0;${dim ? "opacity:.45" : ""}"><div style="flex:1"><div style="font-weight:700;font-size:1.02rem">${title}</div><div style="opacity:.72;line-height:1.45;margin-top:2px">${desc}</div></div>${sw2}</div>`;
  const line = "border-top:1px solid rgba(127,127,127,.22)";
  view.innerHTML = `<section class="page"><h1 style="margin-bottom:6px">Manage communications</h1>
    <p style="opacity:.72;margin:0 0 6px"><a href="#market">&larr; Back</a></p>
    <p style="opacity:.72;line-height:1.5">Choose the messages you want from us. We only message you about what you switch on here, and we send no marketing emails.</p>
    ${row("Telegram alerts", hasTg ? "Your alerts and messages arrive in Telegram. Switch off to disconnect." : "Switch on to connect Telegram. All the messages below are sent there.", hasTg ? sw(true, "data-tg-disconnect", "Telegram alerts") : sw(false, "data-tg-connect", "Telegram alerts"))}
    <div style="${line}"></div>
    <h2 style="font-size:1.3rem;margin:22px 0 0">Telegram messages</h2>
    ${hasTg ? "" : `<p style="opacity:.72;margin:6px 0 0">Connect Telegram above to switch these on.</p>`}
    ${row("Daily summary", dsOn ? `Every day at <b>${hourLabel(dsHour)}</b> · <a href="#" data-cm-change style="font-weight:700">Change time</a>` : "A short market summary every day at the time you pick.", sw(dsOn, "data-cm-ds", "Daily summary", !hasTg), !hasTg || !dsOn)}
    ${row("Bitcoin and Ethereum moves", "A message when either moves 5% or more in 24 hours.", sw(mp.data?.majors, 'data-mv="majors"', "Bitcoin and Ethereum moves", !hasTg), !hasTg || !mp.data?.majors)}
    ${row("My watchlist moves", "A message when a coin on your watchlist moves 10% or more in 24 hours.", sw(mp.data?.watchlist, 'data-mv="watchlist"', "Watchlist moves", !hasTg), !hasTg || !mp.data?.watchlist)}
    <p style="opacity:.72;margin:14px 0 0;font-size:.9rem">Price alerts you set on a coin are always sent to Telegram while it is connected.</p>
    </section>${footer()}`;
}

function renderFeedback() {
  if (!state.user) {
    view.innerHTML = gate("Sign in with Google to send us your feedback. It keeps spam out and lets us thank you.");
    return;
  }
  acctCss();
  let score = null;
  view.innerHTML = `<section class="page acct"><h1>Help us improve</h1><p class="acct-sub"><a href="#market">&larr; Back</a><br>Your honest opinion, good and bad. It takes one minute.</p>
    <div class="ac-card"><h3>How likely are you to recommend PriceCheck NG to a friend or colleague?</h3>
      <div id="fbScore" style="display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 4px">${Array.from({ length: 11 }, (_, i) => `<button type="button" class="btn ghost" data-s="${i}" style="width:auto;min-width:40px;padding:8px 10px">${i}</button>`).join("")}</div>
      <div style="display:flex;justify-content:space-between;font-size:.8rem;opacity:.7"><span>Not at all likely</span><span>Extremely likely</span></div></div>
    <div class="ac-card"><h3>What should we improve or add?</h3>
      <textarea id="fbMsg" rows="5" maxlength="1000" placeholder="Tell us what you like, what annoys you, what is missing" style="width:100%;margin-top:8px;padding:10px;border-radius:12px;border:1px solid rgba(127,127,127,.3);font:inherit;background:transparent;color:inherit"></textarea></div>
    <p class="err" id="fbErr" hidden></p>
    <button class="btn" type="button" id="fbSend">Send feedback</button></section>${footer()}`;
  document.querySelectorAll("#fbScore [data-s]").forEach((b) => {
    b.onclick = () => {
      score = +b.dataset.s;
      document.querySelectorAll("#fbScore [data-s]").forEach((x) => x.classList.toggle("ghost", x !== b));
    };
  });
  $("#fbSend").onclick = async () => {
    const err = $("#fbErr");
    err.hidden = true;
    if (score === null) { err.textContent = "Please pick a number from 0 to 10."; err.hidden = false; return; }
    const btn = $("#fbSend");
    btn.disabled = true;
    const { data, error } = await sb.rpc("submit_feedback", { p_score: score, p_msg: $("#fbMsg").value });
    btn.disabled = false;
    if (error || (data !== "ok" && data !== "too_soon")) { err.textContent = "Could not send. Please try again."; err.hidden = false; return; }
    view.innerHTML = `<section class="page acct"><h1>Thank you</h1><p class="acct-sub">${data === "too_soon" ? "You already sent feedback today. Please come back tomorrow." : "Your feedback was received. We read every message."}</p><a class="btn" href="#market">Back to the market</a></section>${footer()}`;
  };
}

function renderInvite() {
  // no page of its own: open the small card on top of the market page
  location.replace("#market");
  setTimeout(() => { if (window.pcnInvite) window.pcnInvite(); }, 150);
}

function summaryTimeSheet(cur) {
  const sug = [[6, "Morning, before work"], [8, "Start of the day"], [12, "Midday"], [18, "After work"], [21, "Evening"]];
  openSheet(`<div class="sheet-head"><span></span><div><h2 id="sheetTitle">When should we send it?</h2></div><button class="x" type="button" data-close aria-label="Close">×</button></div>
    <p class="hint" style="margin-top:0">Pick a time. Your time zone is ${esc(browserTz())}, found from your phone.</p>
    <div id="dsPick" style="display:grid;gap:8px;margin:6px 0 14px">${sug.map(([h, t]) => `<button type="button" data-h="${h}" style="display:flex;justify-content:space-between;align-items:center;font:inherit;font-weight:700;padding:13px 14px;border-radius:14px;background:#fff;color:#10201a;border:2px solid ${h === cur ? "#12a150" : "#cfd8e3"};border-bottom-width:4px;cursor:pointer"><span>${hourLabel(h)}</span><span style="font-weight:500;opacity:.7;font-size:.85rem">${t}</span></button>`).join("")}</div>
    <label class="field"><span>Or choose another time</span><select id="dsOther" class="ac-sel" style="width:100%">${Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === (cur ?? 8) ? " selected" : ""}>${hourLabel(h)}</option>`).join("")}</select></label>
    <button class="btn" type="button" id="dsOk">Turn on at <span id="dsOkT">${hourLabel(cur ?? 8)}</span></button>`);
  let pick = cur ?? 8;
  const mark = () => {
    document.querySelectorAll("#dsPick [data-h]").forEach((b) => (b.style.borderColor = +b.dataset.h === pick ? "#12a150" : "#cfd8e3"));
    $("#dsOkT").textContent = hourLabel(pick);
    $("#dsOther").value = String(pick);
  };
  document.querySelectorAll("#dsPick [data-h]").forEach((b) => (b.onclick = () => { pick = +b.dataset.h; mark(); }));
  $("#dsOther").onchange = (e) => { pick = +e.target.value; mark(); };
  $("#dsOk").onclick = async () => {
    const err = await saveSummary({ enabled: true, hour: pick });
    closeSheet();
    toast(err ? "Could not save. Try again." : "Daily summary on at " + hourLabel(pick));
    route();
  };
}

document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-cm-ds],[data-cm-change]");
  if (!c || !state.user) return;
  e.preventDefault();
  (async () => {
    const { data: row } = await sb.from("daily_summary").select("enabled,hour").maybeSingle();
    if (c.hasAttribute("data-cm-ds") && row?.enabled) {
      const err = await saveSummary({ enabled: false });
      toast(err ? "Could not save. Try again." : "Daily summary off");
      route();
    } else summaryTimeSheet(row?.enabled ? row.hour : null);
  })();
});

function renderAcctPush(el) {
  if (el) el.innerHTML = "";
}

async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await sb.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
  } catch (_) {}
  try {
    localStorage.setItem("pc_push_off", "1");
  } catch (_) {}
  state.pushOn = false;
  toast("Notifications turned off on this device");
}

document.addEventListener("click", async (e) => {
  const s = e.target.closest("[data-push-sw]");
  if (!s) return;
  s.disabled = true;
  if (state.pushOn) await disablePush();
  else await enablePush();
  if (typeof route === "function") route();
});

async function telegramCardHtml() {
  const { data } = await sb.from("telegram_links").select("chat_id").eq("user_id", state.user?.id || "00000000-0000-0000-0000-000000000000").limit(1).maybeSingle();
  const on = !!state.pushOn;
  const pushRow = acRow(
    "bell",
    "Push notifications",
    `<span id="acPushSub">${on ? "Enabled · This device" : "Not enabled on this device"}</span>`,
    `<span id="acPushPill" class="ac-pill${on ? "" : " off"}">${on ? "ON" : "OFF"}</span>`
  );
  const tgRow = data
    ? acRow("tg", "Telegram", "Connected", `<span class="ac-pill soft">CONNECTED</span>`)
    : acRow("tg", "Telegram", "Get your alerts in Telegram", `<button class="ac-pill" type="button" data-tg-connect>Connect</button>`);
  const channels = `<div class="ac-card"><h3>Alert channels</h3><p>Your alerts are sent to Telegram.</p>${tgRow}${
    data ? `<button class="ac-btn" type="button" data-tg-disconnect>${acIco("unlink")} Disconnect Telegram</button>` : ""
  }</div>`;
  if (!data) return channels;

  const { data: pref } = await sb.from("notification_prefs").select("channel").maybeSingle();
  const ch = pref?.channel || "both";
  const seg = (v, label) => `<button type="button" class="${ch === v ? "on" : ""}" data-alert-channel="${v}"><span class="rd"></span>${label}</button>`;
  const delivery = `<div class="ac-card"><h3>Alert delivery</h3><p>Choose where your alerts are sent.</p><div class="ac-seg">${seg("both", "Both")}${seg("push", "Push")}${seg("telegram", "Telegram")}</div></div>`;
  return channels + (await dailySummaryCardHtml("telegram")) + (await moveAlertsCardHtml());
}

async function moveAlertsCardHtml() {
  const { data: mp, error } = await sb.from("move_prefs").select("majors,watchlist").maybeSingle();
  if (error) return "";
  const sw = (on, k, label) => `<button type="button" class="ac-sw${on ? " on" : ""}" role="switch" aria-checked="${!!on}" aria-label="${label}" data-mv="${k}"><i></i></button>`;
  return `<div class="ac-card"><h3>Big market moves</h3><p>Get a Telegram message when the market moves a lot.</p>
    ${acRow("bell", "Bitcoin and Ethereum", "When either moves 5% or more in 24 hours.", sw(mp?.majors, "majors", "Bitcoin and Ethereum moves"))}
    ${acRow("bell", "My watchlist", "When a coin on your watchlist moves 10% or more in 24 hours.", sw(mp?.watchlist, "watchlist", "Watchlist moves"))}</div>`;
}

async function dailySummaryCardHtml(channel) {
  const { data: row } = await sb.from("daily_summary").select("enabled,hour,tz").maybeSingle();
  const on = !!row?.enabled;
  const hour = row?.hour ?? 8;
  const tz = browserTz();
  if (on && row.tz !== tz) {
    sb.from("daily_summary").update({ tz, updated_at: new Date().toISOString() }).eq("user_id", state.user.id).then(() => {});
  }
  const opts = Array.from({ length: 24 }, (_, h) => `<option value="${h}"${h === hour ? " selected" : ""}>${hourLabel(h)}</option>`).join("");
  const toggle = `<button type="button" class="ac-sw${on ? " on" : ""}" role="switch" aria-checked="${on}" aria-label="Daily summary" data-ds-toggle><i></i></button>`;
  return `<div class="ac-card">
    ${acRow("clock", "Daily summary", "", toggle)}
    ${on ? `${acRow("clock", "Send at", "", `<select class="ac-sel" id="dsHour" data-ds-hour aria-label="Send at">${opts}</select>`)}
    <p class="ac-note">Your time zone: ${esc(tz)} (found automatically from your device). Sent around that hour.</p>` : ""}
    ${channel === "push" ? `<p class="ac-note">Your alerts are set to Push only, so the summary won't be sent. Choose Both or Telegram above.</p>` : ""}</div>`;
}

/* ---------- percent move alerts ---------- */
function percentAlertSheet(c) {
  const sym = c.symbol.toUpperCase();
  const p = Number(c.price_usd);
  let chip = 5;
  let dir = "either";
  openSheet(`
    <div class="sheet-head">
      <img class="logo lg" src="${esc(c.image_url || "")}" alt="" width="48" height="48">
      <div><h2 id="sheetTitle">${esc(sym)} move alert</h2><p class="muted">Current price: ${esc(fmtUsd(p))}</p></div>
      <button class="x" type="button" data-close aria-label="Close">×</button>
    </div>
    <p class="hint" style="margin-top:0">Alert me if the price moves by</p>
    <div class="seg" role="group" aria-label="Percent" style="grid-template-columns:repeat(4,1fr);display:grid">
      ${[3, 5, 10, 20].map((v) => `<button type="button" data-pct="${v}" aria-pressed="${v === 5}">${v}%</button>`).join("")}
    </div>
    <label class="field"><span>Or type your own percent</span><input id="pctIn" inputmode="decimal" autocomplete="off" placeholder="e.g. 7.5"></label>
    <div class="seg" role="group" aria-label="Direction" style="grid-template-columns:repeat(3,1fr);display:grid;margin-top:10px">
      <button type="button" data-dir="up" aria-pressed="false">📈 Up</button>
      <button type="button" data-dir="down" aria-pressed="false">📉 Down</button>
      <button type="button" data-dir="either" aria-pressed="true">↕ Either</button>
    </div>
    <p class="hint" id="pctHint"></p>
    ${state.pushOn ? "" : `<p class="hint">Alerts are sent through Telegram. Connect it first in the Alerts tab.</p>`}
    <p class="err" id="err" hidden></p>
    <button class="btn" type="button" id="savePct">Create alert</button>`);

  const value = () => {
    const t = parseFloat(($("#pctIn").value || "").replace(/,/g, ""));
    return $("#pctIn").value.trim() ? t : chip;
  };
  const refresh = () => {
    const x = value();
    const hint = $("#pctHint");
    if (!(x >= 0.1 && x <= 99)) {
      hint.textContent = "Enter a percent between 0.1 and 99.";
      return;
    }
    const up = fmtUsd(p * (1 + x / 100));
    const down = fmtUsd(p * (1 - x / 100));
    hint.textContent =
      dir === "up"
        ? `We’ll alert you if ${sym} rises ${x}% to ${up}.`
        : dir === "down"
        ? `We’ll alert you if ${sym} falls ${x}% to ${down}.`
        : `We’ll alert you if ${sym} rises ${x}% to ${up} or falls ${x}% to ${down}.`;
  };
  refresh();
  document.querySelectorAll("[data-pct]").forEach((b) => {
    b.onclick = () => {
      chip = Number(b.dataset.pct);
      $("#pctIn").value = "";
      document.querySelectorAll("[data-pct]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      refresh();
    };
  });
  $("#pctIn").addEventListener("input", () => {
    document.querySelectorAll("[data-pct]").forEach((x) => x.setAttribute("aria-pressed", String(!$("#pctIn").value.trim() && Number(x.dataset.pct) === chip)));
    refresh();
  });
  document.querySelectorAll("[data-dir]").forEach((b) => {
    b.onclick = () => {
      dir = b.dataset.dir;
      document.querySelectorAll("[data-dir]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      refresh();
    };
  });
  $("#savePct").onclick = async () => {
    const err = $("#err");
    err.hidden = true;
    const x = value();
    if (!(x >= 0.1 && x <= 99)) return showErr(err, "Enter a percent between 0.1 and 99.");
    if (!state.user) return authSheet("in", "Sign in to save your alert.");
    if (!state.user.email_confirmed_at) return showErr(err, "Confirm your email first. Check your inbox for the confirmation link.");
    if (needsIosInstall()) return showErr(err, IOS_MSG);
    if (!(await ensurePush())) return showErr(err, NEED_PUSH_MSG);
    const btn = $("#savePct");
    btn.disabled = true;
    btn.textContent = "Saving…";
    const { error } = await sb.rpc("create_percent_alert", { p_coin: c.id, p_pct: x, p_dir: dir });
    if (error) {
      btn.disabled = false;
      btn.textContent = "Create alert";
      const m = error.message || "";
      if (/limit/i.test(m)) return showErr(err, `You can have up to ${PCT_ALERT_LIMIT} active move alerts. Cancel one first.`);
      if (/blocked/i.test(m)) return showErr(err, "Alerts are turned off for your account.");
      if (/email/i.test(m)) return showErr(err, "Confirm your email before setting alerts.");
      return showErr(err, "Could not save the alert. Please try again.");
    }
    if ($("#alerts")) renderAlerts();
    openSheet(`
      <div class="done">
        <div class="big">✅</div>
        <h2 id="sheetTitle">Alert set</h2>
        <p>We’ll notify you when ${esc(sym)} ${dir === "up" ? `rises ${x}%` : dir === "down" ? `falls ${x}%` : `moves ${x}% up or down`} from ${esc(fmtUsd(p))}.</p>
        <button class="btn ghost" type="button" data-close>Done</button>
      </div>`);
  };
}

/* ---------- private usage counts (no cookies, no IDs) ---------- */
function track(kind, key) {
  try {
    sb.rpc("track_event", { p_kind: kind, p_key: key || "" }).then(() => {}, () => {});
  } catch (_) {}
}
(function countVisit() {
  try {
    if (sessionStorage.getItem("pc_v")) return;
    sessionStorage.setItem("pc_v", "1");
  } catch (_) {
    return;
  }
  track("visit");
  let seen = false;
  try {
    seen = !!localStorage.getItem("pc_seen");
    localStorage.setItem("pc_seen", "1");
  } catch (_) {}
  track(seen ? "return_visitor" : "new_visitor");
})();
import "./tools-card.js";
import "./invite.js?v=437";

/* ---------- Organization info for search engines (founder, year, country) ---------- */
try {
  if (!document.getElementById("orgLd")) {
    const ld = document.createElement("script");
    ld.type = "application/ld+json";
    ld.id = "orgLd";
    ld.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: "PriceCheck NG", url: "https://pricecheckng.com.ng", foundingDate: "2026", founder: { "@type": "Person", name: "Abdullahi Abdulyekeen" }, address: { "@type": "PostalAddress", addressCountry: "NG" }, sameAs: ["https://t.me/pricecheckNG"] });
    document.head.appendChild(ld);
  }
} catch (_) {}

/* ---------- keyboard: every input gets a Go key, and Enter presses the main button of its form ---------- */
(() => {
  const SEL = "input:not([enterkeyhint]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=hidden])";
  const mark = (root) => root && root.querySelectorAll && root.querySelectorAll(SEL).forEach((i) => i.setAttribute("enterkeyhint", i.type === "search" ? "search" : "go"));
  mark(document);
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) mark(n.matches && n.matches("input") ? n.parentNode : n);
  }).observe(document.body, { childList: true, subtree: true });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.id === "q" || t.type === "search") return;
    const scope = t.closest(".sheet, form, .card, section") || document;
    const btn = [...scope.querySelectorAll("button.btn:not(.ghost):not([disabled])")].find((b) => b.offsetParent && b.id !== "delGo");
    e.preventDefault();
    t.blur();
    if (btn) btn.click();
  });
})();

// keep the box you are typing in visible when the keyboard opens (also in desktop-site mode on phones)
document.addEventListener("focusin", (e) => {
  const t = e.target;
  if (t && t.matches && t.matches("input,textarea,select") && t.closest && t.closest(".sheet")) setTimeout(() => { try { t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) {} }, 320);
});

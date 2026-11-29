// Saves the top coins into index.html so prices show instantly, before the app script loads.
// Run from the repo root:  node scripts/snap-home.mjs
import fs from "node:fs";
const cfg = fs.readFileSync("config.js", "utf8");
const grab = (n) => (cfg.match(new RegExp(n + "\\s*=\\s*[\"'`]([^\"'`]+)[\"'`]")) || [])[1];
const URL_ = grab("SUPABASE_URL"), KEY = grab("SUPABASE_KEY");
const HIDE_NAMES = ["tokenized", "treasury", "money market", "fund", "institutional", "heloc", "t-bill", "real estate", "dollar yield"];
const HIDE_SYMBOLS = ["usyc", "usdy", "buidl", "ustb", "ousg", "benji"];
const r = await fetch(URL_ + "/rest/v1/coins?select=id,symbol,name,image_url,market_cap_rank,price_usd,price_ngn,change_24h_pct,kind&price_usd=not.is.null&market_cap_rank=not.is.null&order=market_cap_rank.asc&limit=60", { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
if (!r.ok) throw new Error("Supabase " + r.status);
let rows = (await r.json()).filter((c) => c.kind !== "tokenized" && !HIDE_NAMES.some((w) => (c.name || "").toLowerCase().includes(w)) && !HIDE_SYMBOLS.includes((c.symbol || "").toLowerCase())).slice(0, 20);
if (rows.length < 10) throw new Error("too few coins: " + rows.length);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[m]));
function usd(n) {
  n = Number(n); const a = Math.abs(n);
  if (a >= 0.97 && a <= 1.03) return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  if (a > 0 && a < 0.0001) return "$" + Number(a.toPrecision(4)).toLocaleString("en-US", { maximumFractionDigits: 20 });
  const max = a >= 1 ? 2 : a >= 0.01 ? 4 : a >= 0.0001 ? 6 : 8;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: a >= 1 ? 2 : 0, maximumFractionDigits: max });
}
function ngn(n) {
  if (n == null) return "";
  n = Number(n);
  if (n > 0 && n < 0.01) return "₦" + Number(n.toPrecision(4)).toLocaleString("en-US", { maximumFractionDigits: 20 });
  return "₦" + n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 0 : n >= 1 ? 2 : 4 });
}
const html = rows.map((c, i) => {
  const ch = c.change_24h_pct == null ? null : Number(c.change_24h_pct);
  const chT = ch == null ? "–" : (ch > 0 ? "+" : "") + ch.toFixed(2) + "%";
  const img = c.image_url ? `<img src="${esc(c.image_url)}" width="32" height="32" alt=""${i < 8 ? "" : ' loading="lazy"'}>` : '<i class="bi"></i>';
  return `<div class="bk">${img}<div class="bm"><b>${esc(String(c.symbol).toUpperCase())}</b><span>${esc(c.name)}</span></div><div class="bp"><b><s class="u">${usd(c.price_usd)}</s><s class="n">${ngn(c.price_ngn) || usd(c.price_usd)}</s></b><span class="${ch != null && ch < 0 ? "dn" : "up"}">${chT}</span></div></div>`;
}).join("");
let s = fs.readFileSync("index.html", "utf8");
const a = s.indexOf("<!--SNAP-->"), b = s.indexOf("<!--/SNAP-->");
if (a < 0 || b < 0) throw new Error("markers missing in index.html");
const next = s.slice(0, a + 11) + html + s.slice(b);
if (next !== s) fs.writeFileSync("index.html", next);
console.log("snapshot of " + rows.length + " coins " + (next !== s ? "written" : "unchanged"));

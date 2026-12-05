/* Small shared helpers for the history charts (data comes from pcn-history, saved daily in Turso). */
(function(){
  var MAIN = 'https://lbkpdepqymfjgmoouafv.supabase.co', KEY = 'sb_publishable_Ie4cYhH6WAuWzjG4Vb1qrA_O78ovUqJ';
  window.pcnHist = async function(type, id, days){
    try {
      var r = await fetch(MAIN + '/functions/v1/pcn-history?type=' + type + (id ? '&id=' + encodeURIComponent(id) : '') + '&days=' + (days || 365), { headers: { apikey: KEY } });
      if (!r.ok) return []; var j = await r.json(); return j.rows || [];
    } catch (e) { return []; }
  };
  /* pts: [[ 'YYYY-MM-DD', value ], ...]; fmt: value -> text */
  window.pcnLine = function(cv, pts, fmt, color, zero){
    if (!cv || pts.length < 3) return;
    var dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    var g = cv.getContext('2d'); g.scale(dpr, dpr);
    var v = pts.map(function(p){ return +p[1]; }), mn = Math.min.apply(null, v), mx = Math.max.apply(null, v);
    if (zero) mn = Math.min(0, mn); if (mx === mn) { mx += 1; mn -= 1; }
    var pad = 44, X = function(i){ return pad + i / (pts.length - 1) * (W - pad - 8); }, Y = function(x){ return 8 + (1 - (x - mn) / (mx - mn)) * (H - 28); };
    g.fillStyle = '#8a8f98'; g.font = '11px system-ui'; g.textAlign = 'left'; g.fillText(fmt(mx), 0, 12); g.fillText(fmt(mn), 0, H - 16);
    g.strokeStyle = color || '#12a150'; g.lineWidth = 2; g.beginPath();
    v.forEach(function(x, i){ i ? g.lineTo(X(i), Y(x)) : g.moveTo(X(i), Y(x)); }); g.stroke();
    var d = function(s){ return new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };
    g.fillText(d(pts[0][0]), pad, H - 3); g.textAlign = 'right'; g.fillText(d(pts[pts.length - 1][0]), W - 8, H - 3);
  };
})();

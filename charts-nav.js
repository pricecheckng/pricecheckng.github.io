// Tab bar shared by all the market pages (like CoinMarketCap's charts menu). Add one script tag to a page and it appears above the title.
(function () {
  var T = [['market-chart', 'Overview'], ['fear-greed', 'Fear & Greed'], ['altcoin-season', 'Altcoin Season'], ['rsi-macd', 'RSI & MACD'], ['funding-rates', 'Funding Rates'], ['chain-ranking', 'Chain Ranking'], ['bitcoin-treasuries', 'BTC Treasuries']];
  var here = location.pathname.replace(/\/+$/, '').split('/').pop().replace(/\.html$/, '');
  var h1 = document.querySelector('h1'); if (!h1) return;
  var st = document.createElement('style');
  st.textContent = '.cnav{display:flex;gap:6px;overflow-x:auto;margin:10px 0 12px;padding-bottom:4px;-webkit-overflow-scrolling:touch;scrollbar-width:none}.cnav::-webkit-scrollbar{display:none}.cnav a{flex:none;text-decoration:none;font-weight:700;font-size:14px;padding:8px 14px;border-radius:999px;border:1px solid var(--bd,#e1e9e4);color:var(--mu,#5b6b64);background:var(--card,#fff);white-space:nowrap}.cnav a.on{background:var(--g,#12a150);border-color:var(--g,#12a150);color:#fff}';
  document.head.appendChild(st);
  var n = document.createElement('nav'); n.className = 'cnav'; n.setAttribute('aria-label', 'Market pages');
  n.innerHTML = T.map(function (t) { return '<a href="' + t[0] + '"' + (t[0] === here ? ' class="on" aria-current="page"' : '') + '>' + t[1].replace('&', '&amp;') + '</a>'; }).join('');
  h1.parentNode.insertBefore(n, h1);
  var a = n.querySelector('.on'); if (a && n.scrollWidth > n.clientWidth) n.scrollLeft = Math.max(0, a.offsetLeft - 20);
})();

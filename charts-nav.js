// Tab bar shared by all the market pages (like CoinMarketCap's charts menu). Add one script tag to a page and it appears above the title.
(function () {
  var T = [['market-chart', 'Overview'], ['fear-greed', 'Fear & Greed'], ['altcoin-season', 'Altcoin Season'], ['market-cycle', 'Market Cycle'], ['rsi-macd', 'RSI & MACD'], ['funding-rates', 'Funding Rates'], ['news-mentions', 'News Mentions'], ['chain-ranking', 'Chain Ranking'], ['bitcoin-treasuries', 'BTC Treasuries']];
  var here = location.pathname.replace(/\/+$/, '').split('/').pop().replace(/\.html$/, '');
  var h1 = document.querySelector('h1'); if (!h1) return;
  var st = document.createElement('style');
  st.textContent = '.cnavw{position:relative;display:flex;align-items:center;gap:6px;margin:6px 0 14px;border-bottom:1px solid var(--bd,#e1e9e4)}.cnav{flex:1;display:flex;gap:22px;overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none}.cnav::-webkit-scrollbar{display:none}.cnav a{flex:none;text-decoration:none;font-weight:600;font-size:16px;padding:10px 2px 11px;color:var(--mu,#5b6b64);white-space:nowrap;border-bottom:3px solid transparent;margin-bottom:-1px}.cnav a.on{color:var(--tx,#10201a);border-bottom-color:var(--g,#12a150)}.cnext{flex:none;width:34px;height:34px;border-radius:50%;border:1px solid var(--bd,#e1e9e4);background:var(--card,#fff);color:var(--tx,#10201a);font-size:18px;line-height:1;cursor:pointer;margin-bottom:4px}';
  document.head.appendChild(st);
  var n = document.createElement('nav'); n.className = 'cnav'; n.setAttribute('aria-label', 'Market pages');
  n.innerHTML = T.map(function (t) { return '<a href="' + t[0] + '"' + (t[0] === here ? ' class="on" aria-current="page"' : '') + '>' + t[1].replace('&', '&amp;') + '</a>'; }).join('');
  var w = document.createElement('div'); w.className = 'cnavw'; w.appendChild(n);
  var nx = document.createElement('button'); nx.type = 'button'; nx.className = 'cnext'; nx.setAttribute('aria-label', 'More pages'); nx.textContent = '\u203A'; nx.onclick = function () { n.scrollBy({ left: 160, behavior: 'smooth' }); }; w.appendChild(nx);
  h1.parentNode.insertBefore(w, h1);
  function chk() { nx.style.display = n.scrollWidth > n.clientWidth + n.scrollLeft + 4 ? '' : 'none'; } n.addEventListener('scroll', chk); window.addEventListener('resize', chk);
  var a = n.querySelector('.on'); if (a && n.scrollWidth > n.clientWidth) n.scrollLeft = Math.max(0, a.offsetLeft - 20);
  chk();
})();

/* "Back" links that point to the home page go one step back instead, when the visitor came from another page of this site. */
(function () {
  var hops = 0;
  window.addEventListener("hashchange", function () { hops++; });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a");
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    var t = (a.textContent || "").trim(), h = a.getAttribute("href") || "";
    var isBack = a.classList.contains("back") || /^(←|‹|Back\b)/i.test(t);
    if (!isBack || !/^(\.\/|\/|index\.html|#market)$/.test(h)) return;
    var same = false;
    try { same = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (_) {}
    if (history.length > 1 && (same || (h === "#market" && hops > 0))) { e.preventDefault(); history.back(); }
  }, true);
})();

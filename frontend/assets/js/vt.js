// Loaded as a classic, blocking script in <head> so it runs before the page is revealed.
// Chrome skips a cross-document view transition (and rejects its promises) when a page
// redirects during load or one side has reduced motion. That's harmless, so handle the
// rejections instead of letting them surface as uncaught errors.
(function () {
  function quiet(e) {
    var vt = e.viewTransition;
    if (!vt) return;
    [vt.ready, vt.finished, vt.updateCallbackDone].forEach(function (p) { if (p && p.catch) p.catch(function () {}); });
  }
  addEventListener('pagereveal', quiet);
  addEventListener('pageswap', quiet);
})();

/* Плашка «У вас плохой интернет»: расписание, кабинет, игровой режим и все игры.
   Связь проверяется маленьким запросом к сайту. Крестик прячет плашку до конца этого сбоя;
   когда связь восстанавливается, плашка убирается сама. */
(function () {
  if (window.ReyNet) return;

  var SLOW = 2500, FAST = 1500, TIMEOUT = 8000; // мс: дольше — связь плохая, быстрее — хорошая
  var EVERY = 20000, RECHECK = 3000; // мс между проверками: обычно и когда есть подозрение
  var bad = false, closed = false, misses = 0, hits = 0, busy = false, timer = 0, run = 0;
  var box = null, raw = window.fetch ? window.fetch.bind(window) : null;

  function weakType() {
    var c = navigator.connection;
    return !!c && /(^|-)2g$/.test(c.effectiveType || "");
  }

  function set(v) {
    if (bad !== v) { bad = v; if (!v) closed = false; }
    render();
  }

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(probe, ms);
  }

  function result(state) { // 1 — хорошо, -1 — плохо, 0 — ни то ни другое
    if (state < 0) { hits = 0; if (++misses >= 2) set(true); }
    else if (state > 0) { misses = 0; if (++hits >= 2) set(false); }
    else { hits = 0; misses = 0; }
    schedule(bad || misses ? RECHECK : EVERY);
  }

  function probe() {
    if (document.hidden || !raw) return;
    if (navigator.onLine === false) { set(true); schedule(RECHECK); return; }
    if (busy) return;
    busy = true;
    var id = ++run, t = Date.now(), ctl = window.AbortController ? new AbortController() : null;
    var stop = setTimeout(function () { if (ctl) ctl.abort(); else done(-1); }, TIMEOUT);
    function done(state) {
      if (id !== run || !busy) return; // пока ждали, страницу свернули
      busy = false; clearTimeout(stop);
      result(state);
    }
    // HEAD не берётся из сохранённых копий (ни игровым приложением, ни приложением на Android)
    raw("/net.js?ping=" + t, { method: "HEAD", cache: "no-store", signal: ctl ? ctl.signal : undefined }).then(
      function () {
        var ms = Date.now() - t;
        done(ms > SLOW || weakType() ? -1 : ms < FAST ? 1 : 0);
      },
      function () { done(-1); }
    );
  }

  /* ---------- плашка ---------- */
  function create() {
    box = document.createElement("div");
    box.setAttribute("role", "status");
    box.style.cssText = "position:fixed;z-index:2147483647;display:flex;align-items:center;gap:10px;box-sizing:border-box;margin:0;padding:6px 6px 6px 16px;border-radius:16px;background:#2a2010;color:#ffe8b5;border:1.5px solid #f5b942;box-shadow:0 8px 24px rgba(0,0,0,.4);font:600 14px/1.3 -apple-system,'Segoe UI',Roboto,sans-serif;text-align:left;touch-action:manipulation;pointer-events:auto";
    var text = document.createElement("span");
    text.textContent = "📶 У вас плохой интернет";
    text.style.cssText = "flex:1;min-width:0";
    var x = document.createElement("button");
    x.type = "button";
    x.tabIndex = -1;
    x.textContent = "✕";
    x.setAttribute("aria-label", "Закрыть");
    x.style.cssText = "flex:none;width:36px;height:36px;margin:0;padding:0;border:0;border-radius:10px;background:rgba(255,255,255,.12);color:inherit;font:16px/36px sans-serif;cursor:pointer";
    function close(e) { e.preventDefault(); closed = true; render(); }
    x.addEventListener("pointerup", close);
    x.addEventListener("click", close);
    box.appendChild(text);
    box.appendChild(x);
    // касания по плашке не должны доходить до игры под ней
    ["pointerdown", "pointerup", "touchstart", "touchend", "mousedown", "mouseup", "click"].forEach(function (n) {
      box.addEventListener(n, function (e) { e.stopPropagation(); });
    });
  }

  // гонки на телефоне повёрнуты на 90°: плашку поворачиваем вместе с ними
  function place() {
    var s = box.style, W = window.innerWidth, H = window.innerHeight;
    var rot = !!document.querySelector(".rc.rot");
    var w = Math.min(360, (rot ? H : W) - 24);
    var top = "calc(max(env(safe-area-inset-top,0px), var(--tg-safe-area-inset-top,0px) + var(--tg-content-safe-area-inset-top,0px)) + 8px)";
    s.width = w + "px";
    if (rot) {
      s.left = "calc(100% - 8px - env(safe-area-inset-right,0px))";
      s.top = (H - w) / 2 + "px";
      s.transformOrigin = "0 0";
      s.transform = "rotate(90deg)";
    } else {
      s.left = (W - w) / 2 + "px";
      s.top = top;
      s.transform = "none";
    }
  }

  function render() {
    if (!bad || closed) { if (box && box.parentNode) box.parentNode.removeChild(box); return; }
    if (!document.body) { document.addEventListener("DOMContentLoaded", render, { once: true }); return; }
    if (!box) create();
    place();
    if (!box.parentNode) document.body.appendChild(box);
  }

  /* ---------- когда проверять ---------- */
  window.addEventListener("offline", function () { hits = 0; misses = 2; set(true); schedule(RECHECK); });
  window.addEventListener("online", function () { schedule(300); });
  window.addEventListener("rey-online", function () { schedule(300); });
  window.addEventListener("resize", function () { if (box && box.parentNode) place(); });
  document.addEventListener("visibilitychange", function () {
    clearTimeout(timer);
    busy = false; run++; // время ответа у свёрнутой страницы ничего не говорит о связи
    if (!document.hidden) schedule(500);
  });

  // если обычный запрос страницы сорвался или долго висит, проверяем связь сразу
  if (raw) {
    window.fetch = function () {
      var hurry = function () { if (!bad && !busy) schedule(0); };
      var wait = setTimeout(hurry, TIMEOUT);
      return raw.apply(window, arguments).then(
        function (r) { clearTimeout(wait); return r; },
        function (e) { clearTimeout(wait); if (!e || e.name !== "AbortError") hurry(); throw e; }
      );
    };
  }

  window.ReyNet = { check: probe };
  if (navigator.onLine === false) { misses = 2; set(true); }
  schedule(1000);
})();

/* Снег: падает по всему экрану и ложится шапками на кнопки и карточки.
   Показывается в тот же период, что и еловые ветки; ?festive=off — выключить. */
(function () {
  "use strict";
  var q = "";
  try { q = new URLSearchParams(location.search).get("festive") || ""; } catch (e) {}
  var md = new Date(Date.now() + 7 * 3600e3).toISOString().slice(5, 10); // дата по НСК
  if (q === "off" || (q !== "newyear" && md < "12-01" && md > "01-10")) return;
  try { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}

  var TARGETS = ".menu .item,.card,#gear,.now,.pair,.empty,.tab,#lk,#refresh,.ai-m,.ai-sug button,#ai-send,#ai-voice";
  // в чате с Мурзиком сугроб лежит внутри самого блока: список сообщений трогать нельзя, по нему кабинет считает реплики
  var SELF = ".ai-m,.ai-sug button,#ai-send,#ai-voice";
  var STEP = 3, MAX = 10; // шаг профиля сугроба и его наибольшая высота, px
  var cv, g, W, H, flakes = [], caps = new Map(), last = 0, scanned = 0, busy = 0;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  function flake(anywhere) {
    var r = rnd(.9, 3);
    return { x: rnd(0, W), y: anywhere ? rnd(-H, H) : rnd(-40, -5), r: r, v: 16 + r * 14 + rnd(-4, 6), p: rnd(0, 6.3), a: rnd(.55, .95) };
  }

  function dpr() { return Math.min(window.devicePixelRatio || 1, 3); }

  function resize() {
    var d = dpr();
    W = innerWidth; H = innerHeight;
    cv.width = W * d; cv.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    var n = Math.min(110, Math.round(W * H / 4200));
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
    busy = performance.now() + 500;
  }

  // сугроб живёт внутри того же слоя, что и блок (страница, шапка, окно),
  // поэтому прокручивается вместе с ним без задержки
  function hostOf(el) {
    for (var p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      var st = getComputedStyle(p);
      if (st.position === "fixed" || st.position === "sticky" || /auto|scroll/.test(st.overflowY + st.overflowX)) {
        if (st.position === "static") p.style.position = "relative";
        return p;
      }
    }
    return document.body;
  }

  function limit(c, x) {
    return c.max * (.62 + .24 * Math.sin(x * .075 + c.s) + .14 * Math.sin(x * .21 + c.s * 3));
  }

  function makeCap(el, width) {
    var self = el.matches(SELF);
    if (self && getComputedStyle(el).position === "static") el.style.position = "relative";
    // на сообщениях и мелких кнопках сугроб тоньше, чтобы не закрывать соседей
    var c = { s: rnd(0, 6.3), w: width, x: 0, y: 0, k: 1, self: self, max: self ? 6 : MAX, dirty: true, host: self ? el : hostOf(el),
      h: new Float32Array(Math.floor(width / STEP) + 1),
      rad: Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, width / 2),
      cv: document.createElement("canvas") };
    // снег уже лежит, когда блок появляется; дальше только немного подрастает
    for (var i = 0; i < c.h.length; i++) c.h[i] = limit(c, i * STEP) * .85;
    c.th = Math.ceil(c.max + c.rad * .4 + 10);
    c.cv.className = "snowcap";
    c.cv.setAttribute("aria-hidden", "true");
    c.cv.style.cssText = "position:absolute;left:0;top:0;margin:0;padding:0;pointer-events:none;z-index:4;transform-origin:0 " + (c.max + 2) + "px;width:" + width + "px;height:" + c.th + "px";
    if (self) c.cv.style.top = -(c.max + 2) + "px";
    return c;
  }

  // расставить сугробы по всем блокам страницы, а не только по тем, что на экране
  function scan() {
    var seen = new Set(), els = document.querySelectorAll(TARGETS);
    for (var i = 0; i < els.length; i++) {
      var el = els[i], b = el.getBoundingClientRect();
      if (el.offsetWidth < 30 || !b.width || getComputedStyle(el).visibility === "hidden") continue;
      var width = el.offsetWidth, c = caps.get(el);
      if (!c || c.w !== width) {
        if (c) c.cv.remove();
        c = makeCap(el, width);
        caps.set(el, c);
      }
      if (!c.cv.isConnected) { if (c.self) c.host.prepend(c.cv); else c.host.appendChild(c.cv); c.dirty = true; }
      seen.add(el);
      if (c.self) continue; // положение задано один раз: он движется вместе с блоком
      // нажатый блок сжимается — сугроб сжимается вместе с ним
      var k = Math.round(b.width / width * 1000) / 1000;
      if (c.k !== k) { c.k = k; c.cv.style.transform = k === 1 ? "" : "scale(" + k + ")"; }
      var now = c.cv.getBoundingClientRect();
      var dx = b.left - now.left, dy = b.top - (c.max + 2) * k - now.top;
      if (Math.abs(dx) > .5 || Math.abs(dy) > .5) {
        c.x += dx; c.y += dy;
        c.cv.style.left = c.x + "px";
        c.cv.style.top = c.y + "px";
      }
    }
    caps.forEach(function (c, el) {
      if (!seen.has(el)) { c.cv.remove(); caps.delete(el); }
    });
  }

  function add(c, x, amount) {
    var i = Math.round(x / STEP), h = c.h;
    for (var k = -3; k <= 3; k++) {
      var j = i + k;
      if (j < 0 || j >= h.length) continue;
      var v = Math.min(limit(c, j * STEP), h[j] + amount * (1 - Math.abs(k) / 4));
      if (v - h[j] > .01) { h[j] = v; c.dirty = true; }
    }
  }

  function draw(c, light) {
    var d = dpr(), w = c.w, h = c.h, n = h.length, rad = c.rad, top = c.max + 2, x;
    if (c.cv.width !== Math.round(w * d)) { c.cv.width = Math.round(w * d); c.cv.height = Math.round(c.th * d); }
    var q = c.cv.getContext("2d");
    q.setTransform(d, 0, 0, d, 0, 0);
    q.clearRect(0, 0, w, c.th);
    // по скруглённым углам снег лежит ниже и тоньше
    function base(x) {
      var e = Math.min(x, w - x);
      return e >= rad ? top : top + rad - Math.sqrt(rad * rad - (rad - e) * (rad - e));
    }
    function fit(x) { return Math.min(1, Math.max(0, (Math.min(x, w - x) - rad * .25) / (rad * .8 + 6))); }
    var from = rad * .25, to = w - rad * .25;
    q.beginPath();
    q.moveTo(from, base(from) + 1);
    for (x = from; x <= to; x += STEP) {
      var i = Math.min(n - 1, Math.round(x / STEP));
      var v = (h[Math.max(0, i - 1)] + h[i] + h[Math.min(n - 1, i + 1)]) / 3;
      q.lineTo(x, base(x) - v * fit(x));
    }
    for (x = to; x >= from; x -= STEP) q.lineTo(x, base(x) + 2.5 * fit(x));
    q.closePath();
    q.shadowColor = light ? "rgba(70,100,150,.55)" : "rgba(0,0,0,.3)";
    q.shadowBlur = (light ? 3 : 2) * d;
    q.shadowOffsetY = d;
    q.fillStyle = light ? "#fff" : "#eef4ff";
    q.fill();
    c.light = light;
    c.dirty = false;
  }

  function tick(t) {
    requestAnimationFrame(tick);
    var dt = Math.min(.05, (t - last) / 1000 || 0);
    last = t;
    // открыта общая ёлка: снег замирает и не отнимает у неё кадры
    if (document.querySelector(".toy-modal")) { g.clearRect(0, 0, W, H); return; }
    // пока страница меняется (переход, появление блоков), следим каждый кадр
    if (t < busy || t - scanned > 400) { scan(); scanned = t; }
    var light = document.documentElement.getAttribute("data-theme") === "light";
    var near = [];
    // открыт чат с Мурзиком: снег идёт поверх него и ложится только на то, что в нём
    var chat = document.getElementById("aichat");
    if (chat && chat.hidden) chat = null;
    var z = chat ? "56" : "40";
    if (cv.style.zIndex !== z) cv.style.zIndex = z;
    caps.forEach(function (c, el) {
      var b = el.getBoundingClientRect();
      if (b.bottom < -20 || b.top > H + 20) b = null;
      if (b && (!chat || chat.contains(el))) near.push({ c: c, b: b });
      if (Math.random() < .08) add(c, rnd(0, c.w), rnd(.2, .6));
      if (c.dirty || c.light !== light) draw(c, light);
    });

    g.clearRect(0, 0, W, H);
    g.fillStyle = light ? "#9fb4d6" : "#fff";
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i], py = f.y;
      f.y += f.v * dt;
      f.p += dt * 1.3;
      f.x += Math.sin(f.p) * 14 * dt;
      var landed = false;
      for (var j = 0; j < near.length; j++) {
        var b = near[j].b;
        // часть снежинок садится на кнопку, остальные пролетают перед ней
        if (py < b.top && f.y >= b.top && f.x > b.left && f.x < b.right && Math.random() < .5) {
          add(near[j].c, (f.x - b.left) / near[j].c.k, f.r * .7);
          landed = true;
          break;
        }
      }
      if (landed || f.y > H + 5) { flakes[i] = flake(false); continue; }
      g.globalAlpha = f.a;
      g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
  }

  function ours(n) { return n.nodeType === 1 && (n.id === "snow" || n.classList.contains("snowcap")); }

  // страница изменилась не из-за самого снега — сразу переставить сугробы
  function watch() {
    new MutationObserver(function (list) {
      if (document.querySelector(".toy-modal")) return;
      for (var i = 0; i < list.length; i++) {
        var m = list[i];
        if (ours(m.target)) continue;
        if (m.type === "childList" && [].every.call(m.addedNodes, ours) && [].every.call(m.removedNodes, ours)) continue;
        busy = performance.now() + 900;
        scan();
        return;
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden", "class"] });
  }

  function init() {
    cv = document.createElement("canvas");
    cv.id = "snow";
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;z-index:40;pointer-events:none";
    document.body.appendChild(cv);
    g = cv.getContext("2d");
    resize();
    addEventListener("resize", resize);
    watch();
    // пока палец на экране и чуть после — следим за блоками каждый кадр
    ["pointerdown", "pointermove", "pointerup", "pointercancel"].forEach(function (e) {
      addEventListener(e, function () { busy = performance.now() + 900; }, { passive: true, capture: true });
    });
    requestAnimationFrame(tick);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

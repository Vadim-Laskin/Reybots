/* Снег: падает по всему экрану и ложится шапками на кнопки и карточки.
   Показывается в тот же период, что и еловые ветки; ?festive=off — выключить. */
(function () {
  "use strict";
  var q = "";
  try { q = new URLSearchParams(location.search).get("festive") || ""; } catch (e) {}
  var md = new Date(Date.now() + 7 * 3600e3).toISOString().slice(5, 10); // дата по НСК
  if (q === "off" || (q !== "newyear" && md < "12-01" && md > "01-10")) return;
  try { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; } catch (e) {}

  var TARGETS = ".menu .item,.card,#gear,.now,.pair,.empty,.tab,#lk,#refresh";
  var STEP = 3, MAX = 10; // шаг профиля сугроба и его наибольшая высота, px
  var cv, g, W, H, flakes = [], piles = new WeakMap(), list = [], last = 0, scanned = 0;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };

  function flake(anywhere) {
    var r = rnd(.9, 3);
    return { x: rnd(0, W), y: anywhere ? rnd(-H, H) : rnd(-40, -5), r: r, v: 16 + r * 14 + rnd(-4, 6), p: rnd(0, 6.3), a: rnd(.55, .95) };
  }

  function resize() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * d; cv.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    var n = Math.min(110, Math.round(W * H / 4200));
    while (flakes.length < n) flakes.push(flake(true));
    flakes.length = n;
  }

  // какие элементы сейчас на экране и ничем не закрыты (окна, закреплённая шапка)
  function scan() {
    list = [];
    var els = document.querySelectorAll(TARGETS);
    for (var i = 0; i < els.length; i++) {
      var el = els[i], b = el.getBoundingClientRect();
      if (b.width < 30 || b.top < 4 || b.top > H - 4) continue;
      var hit = document.elementFromPoint(Math.min(W - 1, Math.max(0, b.left + b.width / 2)), b.top + 3);
      if (!hit || (hit !== el && !el.contains(hit))) continue;
      var pile = piles.get(el);
      if (!pile || pile.w !== Math.round(b.width)) {
        pile = { s: rnd(0, 6.3), w: Math.round(b.width), h: new Float32Array(Math.floor(b.width / STEP) + 1), rad: Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, b.width / 2) };
        piles.set(el, pile);
      }
      list.push({ el: el, pile: pile });
    }
  }

  function add(pile, x, amount) {
    var i = Math.round(x / STEP), h = pile.h;
    for (var k = -3; k <= 3; k++) {
      var j = i + k;
      if (j >= 0 && j < h.length) {
        var x = j * STEP, top = MAX * (.62 + .24 * Math.sin(x * .075 + pile.s) + .14 * Math.sin(x * .21 + pile.s * 3));
        h[j] = Math.min(top, h[j] + amount * (1 - Math.abs(k) / 4));
      }
    }
  }

  function draw(o, light) {
    var b = o.el.getBoundingClientRect(), p = o.pile, h = p.h, n = h.length, rad = p.rad;
    // по скруглённым углам снег лежит ниже и тоньше
    function base(x) {
      var d = Math.min(x, b.width - x);
      return d >= rad ? b.top : b.top + rad - Math.sqrt(rad * rad - (rad - d) * (rad - d));
    }
    function fit(x) { return Math.min(1, Math.max(0, (Math.min(x, b.width - x) - rad * .25) / (rad * .8 + 6))); }
    var from = rad * .25, to = b.width - rad * .25, x;
    g.beginPath();
    g.moveTo(b.left + from, base(from) + 1);
    for (x = from; x <= to; x += STEP) {
      var i = Math.min(n - 1, Math.round(x / STEP));
      var v = (h[Math.max(0, i - 1)] + h[i] + h[Math.min(n - 1, i + 1)]) / 3;
      g.lineTo(b.left + x, base(x) - v * fit(x));
    }
    for (x = to; x >= from; x -= STEP) g.lineTo(b.left + x, base(x) + 2.5 * fit(x));
    g.closePath();
    g.shadowColor = light ? "rgba(70,100,150,.55)" : "rgba(0,0,0,.3)";
    g.shadowBlur = light ? 4 : 3;
    g.shadowOffsetY = 1.5;
    g.fillStyle = light ? "#fff" : "#eef4ff";
    g.fill();
    g.shadowColor = "transparent";
  }

  function tick(t) {
    requestAnimationFrame(tick);
    var dt = Math.min(.05, (t - last) / 1000 || 0);
    last = t;
    if (t - scanned > 250) { scan(); scanned = t; }
    var light = document.documentElement.getAttribute("data-theme") === "light";
    var boxes = list.map(function (o) { return o.el.getBoundingClientRect(); });
    g.clearRect(0, 0, W, H);

    // снег понемногу копится и сам, чтобы шапки появились за несколько секунд
    list.forEach(function (o) {
      for (var k = 0; k < 3; k++) if (Math.random() < .6) add(o.pile, rnd(0, o.pile.w), rnd(.1, .5));
    });

    g.fillStyle = light ? "#9fb4d6" : "#fff";
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i], py = f.y;
      f.y += f.v * dt;
      f.p += dt * 1.3;
      f.x += Math.sin(f.p) * 14 * dt;
      var landed = false;
      for (var j = 0; j < boxes.length; j++) {
        var b = boxes[j];
        // часть снежинок садится на кнопку, остальные пролетают перед ней
        if (py < b.top && f.y >= b.top && f.x > b.left && f.x < b.right && Math.random() < .5) {
          add(list[j].pile, f.x - b.left, f.r * .7);
          landed = true;
          break;
        }
      }
      if (landed || f.y > H + 5) { flakes[i] = flake(false); continue; }
      g.globalAlpha = f.a;
      g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.3); g.fill();
    }
    g.globalAlpha = 1;
    list.forEach(function (o) { draw(o, light); });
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
    requestAnimationFrame(tick);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

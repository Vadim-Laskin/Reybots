/* Ёлочные игрушки: каждый участник собирает свою и вешает на общую ёлку.
   Показывается, пока сверху висят еловые ветки (см. festive.js). */
(function () {
  "use strict";
  if (!document.documentElement.dataset.fir) return;

  var SHAPES = [
    ["Шар", "M32 14a23 23 0 1 1 0 46a23 23 0 1 1 0-46z"],
    ["Звезда", "M32 10l7.6 15.4 17 2.5-12.3 12 2.9 16.9L32 48.8l-15.2 8 2.9-16.9-12.3-12 17-2.5z"],
    ["Сердце", "M32 60C18 50 8 41 8 29c0-8 6-14 13-14 5 0 9 3 11 7 2-4 6-7 11-7 7 0 13 6 13 14 0 12-10 21-24 31z"],
    ["Колокольчик", "M32 13c11 0 16 9 16 21 0 9 3 12 7 15v4H9v-4c4-3 7-6 7-15 0-12 5-21 16-21zM26 55h12a6 6 0 0 1-12 0z"],
    ["Котик", "M13 14l11 8c5-2 11-2 16 0l11-8 3 20c1 14-9 25-22 25S9 48 10 34z"],
    ["Козочка", "M32 17c11 0 17 7 17 16l12 1c-1 7-7 10-14 8-1 8-5 13-9 15l-6 9-6-9c-4-2-8-7-9-15C10 44 4 41 3 34l12-1c0-9 6-16 17-16z"],
    ["Подарок", "M11 24h17c-9-2-11-12-4-12 4 0 7 6 8 10 1-4 4-10 8-10 7 0 5 10-4 12h17v12h-3v23H14V36h-3z"],
  ];
  var COLORS = ["#e8334a", "#2f8cf0", "#f2b01e", "#27b36a", "#9b5cf0", "#f062a8", "#22bcc9", "#c8d2e0"];
  var DECOS = ["Гладкая", "Полоски", "Горошек", "Снежинка", "Волна"];
  var uid = 0, data = { toys: [] }, banner = null, modal = null;

  function svg(t, size) {
    var id = "toy" + (++uid), shape = SHAPES[t.shape] || SHAPES[0], c = COLORS[t.color] || COLORS[0], d = "";
    if (t.deco === 1) d = '<path d="M0 30L64 18M0 44L64 32M0 58L64 46" stroke="#fff" stroke-width="5" fill="none" opacity=".75"/>';
    if (t.deco === 2) d = [[20, 28], [34, 22], [46, 32], [24, 43], [38, 39], [31, 53], [46, 48]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.2" fill="#fff" opacity=".85"/>'; }).join("");
    if (t.deco === 3) d = '<path d="M32 24v26M21 30.5l22 13M43 30.5l-22 13M28 26l4 4 4-4M28 48l4-4 4 4" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/>';
    if (t.deco === 4) d = '<path d="M2 36q8-9 15 0t15 0t15 0t15 0M2 46q8-9 15 0t15 0t15 0t15 0" stroke="#fff" stroke-width="3.5" fill="none" opacity=".85"/>';
    if (t.deco === 3 && (t.shape === 4 || t.shape === 5)) d = '<g transform="translate(19.2 15) scale(.4)">' + d + "</g>";
    var muzzle = t.shape === 5 ? '<ellipse cx="32" cy="46" rx="9" ry="7" fill="#fff" opacity=".8"/>' : "";
    var face = t.shape === 4 || t.shape === 5
      ? '<g fill="#1c1420"><circle cx="24.5" cy="36" r="3.2"/><circle cx="39.5" cy="36" r="3.2"/><path d="M29 45q3 3 6 0" stroke="#1c1420" stroke-width="2" fill="none" stroke-linecap="round"/></g>' : "";
    return '<svg viewBox="0 0 64 64" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<defs><radialGradient id="' + id + 'g" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".35" stop-color="' + c + '"/><stop offset="1" stop-color="' + c + '"/></radialGradient>' +
      '<clipPath id="' + id + 'c"><path d="' + shape[1] + '"/></clipPath></defs>' +
      '<circle cx="32" cy="8" r="4" fill="none" stroke="#f5cf6b" stroke-width="2"/><rect x="27" y="10" width="10" height="8" rx="2" fill="#f5cf6b"/>' +
      (t.shape === 5 ? '<path d="M27 21C24 12 17 9 9 12c8 1 11 6 12 13zM37 21c3-9 10-12 18-9-8 1-11 6-12 13z" fill="#f3dfae" stroke="#c9a45c" stroke-width="1.5"/>' : '') +
      '<path d="' + shape[1] + '" fill="url(#' + id + 'g)"/>' +
      '<g clip-path="url(#' + id + 'c)">' + d + '<path d="M0 64V42q26 26 64 4v18z" fill="#000" opacity=".16"/></g>' + face +
      '<ellipse cx="23" cy="29" rx="4" ry="7" transform="rotate(35 23 29)" fill="#fff" opacity=".55"/></svg>';
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function call(action, extra) {
    var tg = window.Telegram && Telegram.WebApp, session = "";
    try { session = (window.ReyApp && ReyApp.session && ReyApp.session()) || ""; } catch (e) {}
    var initData = (tg && tg.initData) || "";
    if (!initData && !session) return Promise.reject(new Error("Нет входа"));
    var body = Object.assign({ action: action, initData: initData, session: session }, extra || {});
    return fetch("/.netlify/functions/cabinet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().then(function (j) {
          if (!r.ok || !(j.toys || j.image)) throw new Error(j.error || "Не получилось");
          if (j.aiWait) j.aiUntil = Date.now() + j.aiWait * 1000; // когда можно будет рисовать снова
          return j;
        });
      });
  }

  function plural(n) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? "игрушка" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "игрушки" : "игрушек";
  }

  var MAX_TOYS = 4, moveToy = null, editing = null; // editing — своя игрушка в мастерской, null — новая
  function mineAll() { return data.toys.filter(function (t) { return t.mine; }); }

  // картинка игрушки: нарисованная нейросетью или собранная из формы, цвета и узора
  function pic(t, size) {
    if (!t.img) { var w = document.createElement("span"); w.innerHTML = svg(t, size); return w.firstChild; }
    var i = el("img");
    i.src = t.img;
    i.alt = "";
    i.width = i.height = size;
    i.draggable = false;
    return i;
  }

  /* ---------- строчка под ветками: «Создай свою игрушку» ---------- */
  function renderBanner() {
    if (!banner) {
      banner = el("button", "toy-ban");
      banner.type = "button";
      banner.onclick = open;
      var menu = document.querySelector("#home .menu"), header = document.querySelector("header");
      if (menu) menu.before(banner);
      else if (header) header.after(banner);
      else return;
    }
    var own = mineAll(), my = own[own.length - 1], n = data.toys.length;
    var hang = el("span", "toy-hang");
    hang.append(pic(my || { shape: 5, color: 1, deco: 3 }, 62));
    var txt = el("span", "toy-txt");
    txt.append(el("b", null, my ? "Твоих игрушек на ёлке: " + own.length + " из " + MAX_TOYS : "Создай свою игрушку!"),
      el("small", null, n ? "Уже " + n + " " + plural(n) + " ›" : "Повесь первую ›"));
    banner.replaceChildren(hang, txt);
  }

  /* ---------- объёмная ёлка: хвоя и места расположены по кругу и крутятся вместе ---------- */
  var COUNTS = [3, 4, 6, 8, 10, 11, 12, 14, 16]; // мест на каждом ярусе, всего 84 (столько же проверяет сервер)
  var SLOTS = [];
  COUNTS.forEach(function (n, level) {
    for (var j = 0; j < n; j++) SLOTS.push({ level: level, a: (j + (level % 2) * 0.5) / n * 6.2832 });
  });
  // ёлка на весь экран: влево-вправо она крутится, вверх-вниз сдвигается
  var ZOOM = 1.65, TH = 480, VW = 360, VH = 480, DPR = 1, camY = 0, rot = 0, frame = 0;
  var needles = null, twigs = null, glow = null, tree, canvas, nodes = [], sel = -1;
  var half = function (y) { return 14 + (y - 40) / 390 * 156; }; // радиус ёлки на высоте y
  var ANGLES = 13, SWING = 1.05; // веточки заранее нарисованы под разными углами — так кадр рисуется быстро

  // качество подстраивается под телефон: 0 — всё, 1 — попроще (меньше хвои и пикселей), 2 — ещё и не крутится сама
  var quality = 0;
  try { quality = Math.min(2, Math.max(0, +localStorage.getItem("toyq") || 0)); } catch (e) {}
  function sharpness() {
    DPR = quality ? .7 : 1; // на весь экран хватает и этого, зато крутится плавнее
    canvas.width = Math.round(VW * DPR);
    canvas.height = Math.round(VH * DPR);
  }
  function lower() {
    quality++;
    try { localStorage.setItem("toyq", quality); } catch (e) {}
    sharpness();
    spin();
  }

  function makeSprites() {
    var seed = 5, rnd = function (a, z) { seed = (seed * 16807) % 2147483647; return a + seed / 2147483647 * (z - a); };
    var flat = [11, 16, 22].map(function (tone) {
      return [0, 1].map(function () {
        var c = document.createElement("canvas"); c.width = 128; c.height = 80;
        var g = c.getContext("2d"); g.lineCap = "round";
        g.strokeStyle = "#1d2b18"; g.lineWidth = 4; g.beginPath(); g.moveTo(6, 40); g.lineTo(108, 40); g.stroke();
        for (var i = 0; i < 46; i++) {
          var x = 6 + i / 46 * 108, side = i % 2 ? 1 : -1, a = side * rnd(.45, 1.05), l = rnd(20, 34) * (1 - i / 46 * .35);
          g.strokeStyle = "hsl(" + rnd(146, 170) + "," + rnd(45, 65) + "%," + (tone + rnd(-4, 8)) + "%)";
          g.lineWidth = rnd(3, 5); g.beginPath(); g.moveTo(x, 40); g.lineTo(x + Math.cos(a) * l, 40 + Math.sin(a) * l); g.stroke();
        }
        return c;
      });
    });
    twigs = flat.map(function (list) {
      return list.map(function (src) {
        var out = [];
        for (var n = 0; n < ANGLES; n++) {
          var t = Math.PI / 2 - SWING + n / (ANGLES - 1) * SWING * 2, cos = Math.cos(t), sin = Math.sin(t);
          var x0 = -86 * .62, x1 = x0 + 86, y0 = -86 * .31, y1 = y0 + 86 * .625;
          var xs = [x0 * cos - y0 * sin, x1 * cos - y0 * sin, x0 * cos - y1 * sin, x1 * cos - y1 * sin];
          var ys = [x0 * sin + y0 * cos, x1 * sin + y0 * cos, x0 * sin + y1 * cos, x1 * sin + y1 * cos];
          var left = Math.floor(Math.min.apply(null, xs)), top = Math.floor(Math.min.apply(null, ys));
          var c = document.createElement("canvas");
          c.width = Math.ceil(Math.max.apply(null, xs)) - left;
          c.height = Math.ceil(Math.max.apply(null, ys)) - top;
          var g = c.getContext("2d");
          g.translate(-left, -top);
          g.rotate(t);
          g.drawImage(src, x0, y0, 86, 86 * .625);
          out.push({ img: c, x: left, y: top });
        }
        return out;
      });
    });
    glow = document.createElement("canvas"); glow.width = glow.height = 32;
    var q = glow.getContext("2d"), gr = q.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,246,190,1)"); gr.addColorStop(.3, "rgba(255,205,80,.85)"); gr.addColorStop(1, "rgba(255,180,40,0)");
    q.fillStyle = gr; q.fillRect(0, 0, 32, 32);
    needles = [];
    for (var y = 44; y <= 430; y += 12) {
      var R = half(y) * (.82 + .18 * ((y - 40) / 78 % 1)), n = Math.round(5 + R / 5);
      for (var j = 0; j < n; j++) needles.push({ y: y + rnd(-5, 5), a: j / n * 6.2832 + rnd(-.25, .25) + y, r: R * rnd(.55, 1), k: Math.floor(rnd(0, 2)), len: rnd(32, 48) * (.6 + .4 * (y - 40) / 390) });
    }
    for (var i = 0; i < 80; i++) {
      var ly = 70 + 355 * Math.sqrt(rnd(0, 1));
      needles.push({ y: ly, a: rnd(0, 6.3), r: half(ly) * rnd(.85, 1), light: rnd(9, 17) });
    }
  }

  // объёмная звезда на макушке: две сросшиеся пятиконечные пирамиды, крутится вместе с ёлкой
  function star(g, cx, cy, R) {
    if (cy < -R * 3 || cy > VH + R * 3) return;
    var halo = g.createRadialGradient(cx, cy, 0, cx, cy, R * 2.1);
    halo.addColorStop(0, "rgba(255,200,60,.65)");
    halo.addColorStop(1, "rgba(255,180,0,0)");
    g.fillStyle = halo;
    g.fillRect(cx - R * 2.1, cy - R * 2.1, R * 4.2, R * 4.2);
    var cos = Math.cos(rot), sin = Math.sin(rot), pts = [], i;
    function turn(x, y, z) { return [x * cos + z * sin, y, z * cos - x * sin]; }
    for (i = 0; i < 10; i++) {
      var a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? R * .46 : R;
      pts.push(turn(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    [1, -1].forEach(function (side) {
      var mid = turn(0, 0, side * R * .34);
      for (var i = 0; i < 10; i++) {
        var p = pts[i], q = pts[(i + 1) % 10];
        var ux = p[0] - mid[0], uy = p[1] - mid[1], uz = p[2] - mid[2];
        var vx = q[0] - mid[0], vy = q[1] - mid[1], vz = q[2] - mid[2];
        var nx = (uy * vz - uz * vy) * side, ny = (uz * vx - ux * vz) * side, nz = (ux * vy - uy * vx) * side;
        if (nz <= 0) continue; // грань смотрит от нас
        var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        var lit = Math.max(0, (-nx * .5 - ny * .55 + nz * .67) / len); // свет сверху слева
        g.fillStyle = g.strokeStyle = "hsl(" + (36 + lit * 14) + ",100%," + (38 + lit * 44) + "%)";
        g.lineWidth = .6;
        g.beginPath();
        g.moveTo(cx + mid[0], cy + mid[1]);
        g.lineTo(cx + p[0], cy + p[1]);
        g.lineTo(cx + q[0], cy + q[1]);
        g.closePath();
        g.fill();
        g.stroke();
      }
    });
  }

  function paint() {
    if (!canvas) return;
    var g = canvas.getContext("2d"), cx = VW / 2, Z = ZOOM;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.clearRect(0, 0, VW, VH);
    g.fillStyle = "#6b4226"; g.fillRect(cx - 17 * Z, 405 * Z - camY, 34 * Z, 62 * Z);
    g.fillStyle = "#0e3022"; g.beginPath(); g.moveTo(cx, 46 * Z - camY); g.lineTo(cx + 132 * Z, 424 * Z - camY); g.lineTo(cx - 132 * Z, 424 * Z - camY); g.fill();
    // только то, что попадает в окно
    var seen = [];
    for (var i = 0; i < needles.length; i++) {
      var p = needles[i];
      if (quality && !p.light && i % 3 === 2) continue; // на слабом телефоне хвои меньше, но веточки крупнее
      p.z = Math.cos(p.a + rot);
      var y = (p.y + p.r * p.z * .07) * Z - camY;
      if (y < -60 || y > VH + 60 || (p.light && p.z < -.1) || p.z < -.45) continue; // дальнюю сторону всё равно закрывает основа
      p.sy = y;
      p.depth = p.z * p.r;
      seen.push(p);
    }
    seen.sort(function (a, b) { return a.depth - b.depth; });
    for (i = 0; i < seen.length; i++) {
      p = seen[i];
      var s = Math.sin(p.a + rot), x = cx + p.r * s * Z;
      var size = (p.light ? p.light : p.len * (quality ? 1.2 : 1)) * Z;
      if (x < -size || x > VW + size) continue;
      if (p.light) { g.drawImage(glow, x - size / 2, p.sy - size / 2, size, size); continue; }
      var tw = twigs[p.z < -.25 ? 0 : p.z < .55 ? 1 : 2][p.k][Math.round((1 - s) / 2 * (ANGLES - 1))], q = size / 86;
      g.drawImage(tw.img, x + tw.x * q, p.sy + tw.y * q, tw.img.width * q, tw.img.height * q);
    }
    star(g, cx, 17 * Z - camY, 21 * Z);
  }

  function place() {
    nodes.forEach(function (n) {
      var s = SLOTS[n.slot], y = 72 + s.level * 43, z = Math.cos(s.a + rot), R = half(y) * .96;
      var x = VW / 2 + R * Math.sin(s.a + rot) * ZOOM, top = (y + R * z * .07) * ZOOM - camY;
      var shown = z > -.12 && x > -30 && x < VW + 30 && top > -30 && top < VH + 30;
      if (!shown) {
        if (n.shown !== false) { n.b.style.visibility = "hidden"; n.shown = false; }
        return;
      }
      if (!n.shown) { n.b.style.visibility = "visible"; n.shown = true; }
      var k = .78 + .34 * Math.max(0, z);
      n.b.style.transform = "translate3d(" + (x - 30).toFixed(1) + "px," + (top - 30).toFixed(1) + "px,0) scale(" + k.toFixed(2) + ")";
      // стиль меняем, только когда значение правда изменилось: так телефону меньше работы
      var zi = 10 + Math.round(z * 9), op = z > .55 ? "1" : (Math.round((.45 + z) * 20) / 20).toString();
      if (n.zi !== zi) n.b.style.zIndex = n.zi = zi;
      if (n.op !== op) n.b.style.opacity = n.op = op;
    });
  }

  // сколько бы раз ни сдвинули палец, рисуем не чаще одного раза за кадр
  function spin() {
    if (frame) return;
    frame = requestAnimationFrame(function () { frame = 0; paint(); place(); });
  }

  var calm = false; // в телефоне включено уменьшение движения
  try { calm = matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}
  var touching = false, restUntil = 0, moving = 0, spinner = 0;

  // камера не прыгает, а плавно доезжает до нужной высоты
  function camTo(y) {
    var from = camY;
    camY = y; pan(0);
    var to = camY, t0 = performance.now();
    camY = from;
    cancelAnimationFrame(moving);
    moving = 0;
    if (calm) { camY = to; return spin(); }
    (function step() {
      var k = Math.min(1, (performance.now() - t0) / 420);
      camY = from + (to - from) * (1 - Math.pow(1 - k, 3));
      spin();
      moving = k < 1 && modal ? requestAnimationFrame(step) : 0;
    })();
  }

  // пока никто не трогает, ёлка медленно крутится сама (30 кадров в секунду хватает)
  function autoSpin() {
    cancelAnimationFrame(spinner);
    var last = performance.now(), prev = 0, from = last + 1800, sum = 0, count = 0;
    spinner = requestAnimationFrame(function step(t) {
      if (!modal) return;
      spinner = requestAnimationFrame(step);
      // пока ёлка движется, следим за частотой кадров: не успевает телефон — упрощаем
      var gap = t - prev;
      prev = t;
      if (quality < 2 && !calm && editor.hidden && t > from && (touching || t >= restUntil) && gap < 400) {
        sum += gap;
        if (++count >= 45) {
          if (sum / count > (quality ? 45 : 25)) { lower(); from = t + 800; }
          sum = count = 0;
        }
      }
      if (t - last < 32) return;
      var dt = Math.min(.1, (t - last) / 1000);
      last = t;
      if (calm || quality > 1 || touching || t < restUntil || !editor.hidden) return;
      rot += .11 * dt;
      spin();
    });
  }

  function pan(dy) {
    var min = minCam(), under = editor && !editor.hidden ? editor.offsetHeight : 70;
    camY = Math.max(min, Math.min(Math.max(min, 470 * ZOOM - VH + under), camY - dy));
  }

  function minCam() { return -4 * ZOOM - headH - 10; } // звезда сразу под заголовком

  // пальцем или мышью: вбок крутим, вверх-вниз сдвигаем, с разгоном
  function drag(box) {
    var x0 = 0, y0 = 0, lx = 0, ly = 0, vx = 0, vy = 0, moved = false, down = false, raf = 0;
    box.addEventListener("pointerdown", function (e) { down = true; touching = true; cancelAnimationFrame(moving); moved = false; x0 = lx = e.clientX; y0 = ly = e.clientY; vx = vy = 0; cancelAnimationFrame(raf); });
    box.addEventListener("pointermove", function (e) {
      if (!down) return;
      if (!moved && Math.abs(e.clientX - x0) < 7 && Math.abs(e.clientY - y0) < 7) return;
      if (!moved) { moved = true; try { box.setPointerCapture(e.pointerId); } catch (x) {} }
      vx = (e.clientX - lx) / (110 * ZOOM);
      vy = e.clientY - ly;
      lx = e.clientX;
      ly = e.clientY;
      rot += vx;
      pan(vy);
      spin();
    });
    function up() {
      if (!down) return;
      down = false;
      touching = false;
      restUntil = performance.now() + 2500; // дать рассмотреть, потом снова крутим
      (function glide() {
        if ((Math.abs(vx) < .003 && Math.abs(vy) < .6) || !modal) return;
        vx *= .92; vy *= .92; rot += vx; pan(vy); spin();
        raf = requestAnimationFrame(glide);
      })();
    }
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    // после прокрутки пальцем нажатие на игрушку не засчитываем
    box.addEventListener("click", function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    box.addEventListener("wheel", function (e) { e.preventDefault(); rot -= e.deltaX / 300; pan(-e.deltaY); spin(); restUntil = performance.now() + 2500; }, { passive: false });
  }

  function renderSlots() {
    nodes.forEach(function (n) { n.b.remove(); });
    nodes = [];
    var bySlot = {};
    data.toys.forEach(function (t) { bySlot[t.slot] = t; });
    SLOTS.forEach(function (s, i) {
      var t = bySlot[i];
      var b = el("button", "toy-on" + (t ? (t.mine ? " my" : "") : " free" + (i === sel ? " sel" : "")));
      b.type = "button";
      if (t) {
        b.setAttribute("aria-label", "Игрушка: " + t.name);
        b.append(pic(t, 56));
        b.onclick = function () { about(t); };
      } else {
        b.setAttribute("aria-label", "Свободное место");
        b.textContent = "+";
        b.onclick = function () { tapFree(i); };
      }
      tree.append(b);
      nodes.push({ slot: i, b: b });
    });
    place();
  }

  function button(cls, text, fn) {
    var b = el("button", cls, text);
    b.type = "button";
    b.onclick = fn;
    return b;
  }

  function about(t) {
    restUntil = performance.now() + 5000;
    moveToy = null;
    info.replaceChildren(el("b", null, t.mine ? "Твоя игрушка" : t.name), el("span", null, t.wish ? " — " + t.wish : ""));
    if (t.mine) {
      var row = el("div", "toy-acts");
      row.append(
        button("toy-act", "Перевесить", function () {
          moveToy = t;
          restUntil = performance.now() + 8000;
          info.textContent = "Нажми «+», куда её перевесить";
        }),
        button("toy-act", "Изменить", function () { choose(t.slot, t); }),
        button("toy-del", "Снять", function () { send("toy_del", { key: t.key }); }));
      info.append(row);
    } else if (data.admin && t.id) {
      info.append(button("toy-del", "Снять", function () { send("toy_del", { id: t.id }); }));
    }
  }

  // нажали на свободное место: перевесить выбранную или сделать новую
  function tapFree(i) {
    if (moveToy) {
      var t = moveToy;
      moveToy = null;
      return send("toy_set", { key: t.key, slot: i, shape: t.shape, color: t.color, deco: t.deco, wish: t.wish, img: "", keep: !!t.img });
    }
    if (mineAll().length >= MAX_TOYS) {
      info.textContent = "Все " + MAX_TOYS + " игрушки уже висят. Нажми на свою, чтобы перевесить или снять.";
      return;
    }
    choose(i);
  }

  /* ---------- мастерская: открывается после выбора места ---------- */
  var STYLES = [["glass", "Стекло"], ["plush", "Плюш"], ["comic", "Комикс"], ["retro", "Как в детстве"], ["clay", "Пластилин"], ["gold", "Золото"]];
  var draft, busy = false, info, preview, err, saveBtn, editor, hint, headH = 90;

  function chips(title, items, key, paintChip) {
    var wrap = el("div", "toy-row");
    items.forEach(function (it, i) {
      var b = el("button", "toy-chip" + (draft[key] === i ? " on" : ""));
      b.type = "button";
      paintChip(b, it, i);
      b.onclick = function () {
        draft[key] = i;
        [].forEach.call(wrap.children, function (c, n) { c.classList.toggle("on", n === i); });
        showPreview();
      };
      wrap.append(b);
    });
    var f = el("div");
    f.append(el("div", "toy-label", title), wrap);
    return f;
  }

  function showPreview() {
    preview.replaceChildren(draft.mode === "ai" && !draft.img ? el("span", "toy-empty", "Здесь появится твоя игрушка") : pic(draft.mode === "ai" ? draft : { shape: draft.shape, color: draft.color, deco: draft.deco }, 120));
    saveBtn.disabled = draft.mode === "ai" && !draft.img;
  }

  // убираем фон картинки: заливка от краёв по цвету угла, потом обрезка и уменьшение
  function cutout(src) {
    return new Promise(function (ok, no) {
      var im = new Image();
      im.onerror = function () { no(new Error("Картинка не открылась")); };
      im.onload = function () {
        var N = 384, c = document.createElement("canvas"); c.width = c.height = N;
        var g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(im, 0, 0, N, N);
        var px = g.getImageData(0, 0, N, N), p = px.data, seen = new Uint8Array(N * N), stack = [];
        var bg = [0, 0, 0];
        [[3, 3], [N - 4, 3], [3, N - 4], [N - 4, N - 4]].forEach(function (q) { for (var k = 0; k < 3; k++) bg[k] += p[(q[1] * N + q[0]) * 4 + k] / 4; });
        for (var i = 0; i < N; i++) stack.push(i, N * (N - 1) + i, i * N, i * N + N - 1);
        while (stack.length) {
          var at = stack.pop();
          if (seen[at]) continue;
          seen[at] = 1;
          var o = at * 4;
          if (Math.abs(p[o] - bg[0]) + Math.abs(p[o + 1] - bg[1]) + Math.abs(p[o + 2] - bg[2]) > 120) continue;
          p[o + 3] = 0;
          var x = at % N;
          if (x > 0) stack.push(at - 1);
          if (x < N - 1) stack.push(at + 1);
          if (at >= N) stack.push(at - N);
          if (at < N * N - N) stack.push(at + N);
        }
        var x1 = N, y1 = N, x2 = 0, y2 = 0;
        for (var y = 0; y < N; y++) for (var xx = 0; xx < N; xx++) if (p[(y * N + xx) * 4 + 3]) { x1 = Math.min(x1, xx); x2 = Math.max(x2, xx); y1 = Math.min(y1, y); y2 = Math.max(y2, y); }
        if (x2 <= x1) return no(new Error("Не получилось вырезать игрушку, нарисуй ещё раз"));
        g.putImageData(px, 0, 0);
        var side = Math.max(x2 - x1, y2 - y1) + 1, out = document.createElement("canvas"); out.width = out.height = 160;
        var q = out.getContext("2d");
        q.drawImage(c, x1, y1, x2 - x1 + 1, y2 - y1 + 1, (side - (x2 - x1 + 1)) / side * 80, (side - (y2 - y1 + 1)) / side * 80, (x2 - x1 + 1) / side * 160, (y2 - y1 + 1) / side * 160);
        ok(out.toDataURL("image/webp", .82)); // где webp не умеют, вернётся png
      };
      im.src = src;
    });
  }

  function send(action, extra) {
    if (busy) return;
    busy = true;
    err.textContent = "";
    call(action, extra).then(function (j) {
      data = j;
      renderBanner();
      if (!modal) return;
      sel = -1;
      moveToy = editing = null;
      editor.hidden = true;
      renderSlots();
      draft = null;
      hint.textContent = hintText();
      info.textContent = action === "toy_set" ? "Повесил! Твои игрушки светятся." : "";
      camTo(camY);
      restUntil = performance.now() + 4000;
      if (action === "toy_set") modal.querySelectorAll(".toy-on.my").forEach(function (b) { b.classList.add("new"); });
    }).catch(function (e) {
      (editor.hidden ? info : err).textContent = e.message;
    }).then(function () { busy = false; });
  }

  function hintText() {
    var n = mineAll().length;
    return n >= MAX_TOYS ? "Все " + MAX_TOYS + " игрушки на ёлке. Нажми на свою, чтобы изменить." : "Нажми «+», где повесить. Твоих игрушек: " + n + " из " + MAX_TOYS + ".";
  }

  function choose(i, toy) {
    sel = i;
    editing = toy || null;
    moveToy = null;
    renderSlots();
    info.textContent = "";
    draft = toy ? { mode: toy.img ? "ai" : "own", img: toy.img, keep: !!toy.img, shape: toy.shape, color: toy.color, deco: toy.deco, wish: toy.wish, desc: "", style: 0 }
      : { mode: data.ai ? "ai" : "own", img: "", shape: 0, color: 0, deco: 3, wish: "", desc: "", style: 0 };
    buildEditor();
    editor.hidden = false;
    // поднимаем выбранное место, чтобы его не закрывала мастерская
    var seen = headH + (VH - editor.offsetHeight - headH) / 2;
    camTo((72 + SLOTS[i].level * 43) * ZOOM - seen);
  }

  function dismiss() {
    sel = -1;
    editor.hidden = true;
    renderSlots();
    camTo(camY);
  }

  function buildEditor() {
    preview = el("div", "toy-preview");
    err = el("p", "toy-err");
    saveBtn = el("button", "toy-save", editing ? "Сохранить" : "Повесить сюда");
    saveBtn.type = "button";
    saveBtn.onclick = function () {
      var ai = draft.mode === "ai";
      send("toy_set", { key: editing ? editing.key : 0, slot: sel, shape: draft.shape, color: draft.color, deco: draft.deco, wish: draft.wish, img: ai && !draft.keep ? draft.img : "", keep: ai && !!draft.keep });
    };

    var desc = el("input", "toy-wish");
    desc.maxLength = 100;
    desc.placeholder = "Кто или что? Например: пингвин в шарфе";
    desc.value = draft.desc;
    desc.oninput = function () { draft.desc = desc.value; };
    var gen = el("button", "toy-gen", draft.img ? "Нарисовать заново" : "Нарисовать");
    gen.type = "button";
    gen.onclick = function () {
      if (busy) return;
      if (desc.value.trim().length < 2) { err.textContent = "Напиши, какую игрушку нарисовать"; return; }
      busy = true;
      gen.disabled = true;
      gen.textContent = "Рисую…";
      err.textContent = "";
      call("toy_gen", { wish: desc.value, style: STYLES[draft.style][0] })
        .then(function (j) { return cutout(j.image); })
        .then(function (img) { draft.img = img; draft.keep = false; data.aiError = ""; showPreview(); })
        .catch(function (e) { err.textContent = e.message; })
        .then(function () {
          busy = false; gen.disabled = false; gen.textContent = draft.img ? "Нарисовать заново" : "Нарисовать";
          // узнаём, не сломалась ли нейросеть (или не починилась), и перерисовываем мастерскую
          var was = [data.ai, data.aiError || ""].join();
          return call("toys").then(function (j) {
            var msg = err.textContent;
            data = j;
            tick();
            if (modal && draft && !editor.hidden && [j.ai, j.aiError || ""].join() !== was) { buildEditor(); err.textContent = msg; }
          }).catch(function () {});
        });
    };
    // сколько картинок осталось, а когда закончились — обратный отсчёт
    var limit = el("p", "toy-off");
    var tick = function () {
      var sec = Math.ceil(((data.aiUntil || 0) - Date.now()) / 1000);
      if (data.aiUntil && sec <= 0) { data.aiUntil = 0; data.aiLeft = 1; }
      var wait = sec > 0;
      limit.textContent = wait ? "Новая генерация через " + Math.floor(sec / 60) + ":" + ("0" + sec % 60).slice(-2)
        : data.aiLeft === undefined ? "" : "Осталось генераций: " + data.aiLeft + " из 5";
      gen.disabled = busy || wait;
    };
    tick();
    var timer = setInterval(function () { if (!limit.isConnected) return clearInterval(timer); tick(); }, 1000);

    var aiBox = el("div");
    if (data.ai && data.aiError) aiBox.append(el("p", "toy-err", "Что-то не работает, у пользователей раздел закрыт. Ошибка: " + data.aiError));
    if (data.ai) aiBox.append(el("p", "toy-off", "Нейросеть может рисовать неточно. Если вышло не то, уточни описание и нарисуй заново."), desc, chips("Стиль", STYLES, "style", function (b, s) { b.textContent = s[1]; }), gen, limit);
    else aiBox.append(el("p", "toy-off", "Нейросеть временно не работает. Пока игрушку можно собрать самому."));

    var own = el("div");
    own.append(
      chips("Форма", SHAPES, "shape", function (b, s, i) { b.innerHTML = svg({ shape: i, color: 7, deco: 0 }, 34); b.setAttribute("aria-label", s[0]); }),
      chips("Цвет", COLORS, "color", function (b, c) { b.classList.add("dot"); b.style.background = c; b.setAttribute("aria-label", "Цвет " + c); }),
      chips("Узор", DECOS, "deco", function (b, name) { b.textContent = name; }));

    var tabs = el("div", "toy-tabs");
    var list = [["ai", "Нейросеть", aiBox], ["own", "Собрать самому", own]].map(function (t) {
      var b = el("button", "toy-tab", t[1]);
      b.type = "button";
      b.onclick = function () { draft.mode = t[0]; sync(); };
      tabs.append(b);
      return { key: t[0], b: b, box: t[2] };
    });
    function sync() {
      list.forEach(function (t) { t.b.classList.toggle("on", draft.mode === t.key); t.box.hidden = draft.mode !== t.key; });
      showPreview();
    }

    var wish = el("input", "toy-wish");
    wish.maxLength = 60;
    wish.placeholder = "Пожелание всем (необязательно)";
    wish.value = draft.wish;
    wish.oninput = function () { draft.wish = wish.value; };
    var x = el("button", "toy-x", "✕");
    x.type = "button";
    x.setAttribute("aria-label", "Свернуть мастерскую");
    x.onclick = dismiss;
    var title = el("div", "toy-title");
    title.append(el("b", null, editing ? "Моя игрушка" : "Новая игрушка"), x);
    editor.replaceChildren(title, tabs, preview, aiBox, own, wish, err, saveBtn);
    sync();
  }

  var swipes = false;
  function close(now) {
    if (!modal) return;
    var gone = modal;
    modal = null; canvas = null; nodes = []; touching = false;
    document.documentElement.classList.remove("toy-open");
    if (calm || now === true) gone.remove();
    else {
      gone.classList.add("out");
      setTimeout(function () { gone.remove(); }, 280);
    }
    if (swipes) try { Telegram.WebApp.enableVerticalSwipes(); } catch (e) {}
  }

  function open() {
    close(true);
    sel = -1;
    draft = null;
    // иначе Telegram сворачивает приложение, когда тянешь ёлку вниз
    try { swipes = Telegram.WebApp.isVerticalSwipesEnabled; Telegram.WebApp.disableVerticalSwipes(); } catch (e) {}
    modal = el("div", "toy-modal in");
    var head = el("div", "toy-head");
    var title = el("div");
    var x = el("button", "toy-x", "✕");
    x.type = "button";
    x.setAttribute("aria-label", "Закрыть");
    x.onclick = function () { close(); };
    hint = el("p", "toy-hint", hintText());
    title.append(el("b", null, "Наша ёлка"), hint);
    head.append(title, x);
    tree = el("div", "toy-tree");
    canvas = el("canvas");
    tree.append(canvas);
    info = el("p", "toy-info");
    editor = el("div", "toy-sheet");
    editor.hidden = true;
    moveToy = editing = null;
    var foot = el("div", "toy-foot");
    foot.append(info);
    modal.append(tree, head, foot, editor);
    document.body.append(modal);
    VW = modal.clientWidth;
    VH = modal.clientHeight;
    headH = head.offsetHeight;
    ZOOM = Math.max(1.65, Math.min(2.1, VH / 430));
    sharpness();
    if (!needles) makeSprites();
    var my = mineAll()[0];
    camY = minCam();
    if (my) { // своя игрушка сразу перед глазами
      rot = -SLOTS[my.slot].a;
      pan(camY - ((72 + SLOTS[my.slot].level * 43) * ZOOM - VH / 2));
    }
    drag(tree);
    renderSlots();
    paint();
    var opened = modal;
    setTimeout(function () { opened.classList.remove("in"); }, 1200);
    // когда ёлка закрыла экран, всё под ней не рисуем и не анимируем
    setTimeout(function () { if (modal === opened) document.documentElement.classList.add("toy-open"); }, 350);
    restUntil = performance.now() + 1000;
    autoSpin();
    // пока окно было закрыто, могли повесить новые игрушки
    call("toys").then(function (j) { data = j; renderBanner(); if (modal) { renderSlots(); hint.textContent = hintText(); } }).catch(function () {});
  }

  var css = document.createElement("style");
  css.textContent =
    ".toy-ban{display:flex;align-items:center;gap:14px;width:100%;margin:-4px 0 10px;padding:0 16px;border:0;background:none;color:var(--text);font:inherit;text-align:left;cursor:pointer}" +
    ".toy-hang{position:relative;flex:none;width:62px;height:70px;transform-origin:50% -26px;animation:toy-swing 3.4s ease-in-out infinite}" +
    ".toy-hang::before{content:'';position:absolute;left:30px;top:-26px;width:2px;height:31px;background:repeating-linear-gradient(#e8334a 0 4px,#fff 4px 8px)}" +
    ".toy-hang svg,.toy-hang img{position:relative;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))}" +
    ".toy-txt b{display:block;font-size:17px}.toy-txt small{color:var(--muted);font-size:14px}" +
    ".toy-modal{position:fixed;inset:0;z-index:60;overflow:hidden;color:#fff;background:radial-gradient(1.5px 1.5px at 12% 18%,#fff,transparent),radial-gradient(1px 1px at 82% 12%,#fff,transparent),radial-gradient(1.5px 1.5px at 90% 40%,#cfe0ff,transparent),radial-gradient(1px 1px at 8% 52%,#fff,transparent),radial-gradient(1px 1px at 68% 26%,#fff,transparent),radial-gradient(1.5px 1.5px at 28% 8%,#cfe0ff,transparent),radial-gradient(1px 1px at 16% 82%,#fff,transparent),radial-gradient(1.5px 1.5px at 93% 74%,#cfe0ff,transparent),linear-gradient(#070d33,#141c52 60%,#1d2a5e)}" +
    ".toy-tree{position:absolute;inset:0;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none}" +
    ".toy-head{position:absolute;left:0;right:0;top:0;z-index:30;display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:calc(env(safe-area-inset-top,0px) + var(--tg-safe-area-inset-top,0px) + var(--tg-content-safe-area-inset-top,0px) + 14px) 16px 14px;background:linear-gradient(rgba(7,13,51,.95) 55%,rgba(7,13,51,0));pointer-events:none}" +
    ".toy-head b{font-size:20px}.toy-head .toy-x{pointer-events:auto;flex:none}" +
    ".toy-x{width:36px;height:36px;border:0;border-radius:12px;background:rgba(128,128,160,.28);color:inherit;font-size:15px}" +
    ".toy-foot{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom,0px) + var(--tg-safe-area-inset-bottom,0px) + 12px);z-index:30;display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 16px;pointer-events:none}" +
    ".toy-foot>*{pointer-events:auto}" +
    ".toy-sheet{position:absolute;left:0;right:0;bottom:0;margin:0 auto;max-width:520px;max-height:62%;z-index:40;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding:12px 16px calc(20px + env(safe-area-inset-bottom,0px) + var(--tg-safe-area-inset-bottom,0px));border-radius:24px 24px 0 0;background:var(--bg);color:var(--text);box-shadow:0 -8px 30px rgba(0,0,0,.4)}" +
    ".toy-sheet{transition:transform .32s cubic-bezier(.2,.8,.2,1),visibility 0s}.toy-sheet[hidden]{display:block;visibility:hidden;transform:translateY(105%);transition:transform .25s ease-in,visibility 0s .25s}" +
    ".toy-open body>:not(.toy-modal,.boot,.lock){visibility:hidden}.toy-open body>:not(.toy-modal,.boot,.lock),.toy-open body>:not(.toy-modal,.boot,.lock) *{animation-play-state:paused!important}" +
    // открытие, закрытие и появление игрушек
    ".toy-modal{animation:toy-show .3s ease both}.toy-modal.out{animation:toy-hide .27s ease both;pointer-events:none}" +
    ".toy-modal.in .toy-tree{animation:toy-grow .6s cubic-bezier(.2,.8,.2,1) both}.toy-modal.in .toy-on>*,.toy-modal.in .toy-on.free{animation:toy-fade .5s .35s ease both}" +
    ".toy-on.my.new>*{animation:toy-pop .7s cubic-bezier(.3,1.6,.5,1) both}.toy-info{animation:toy-fade .3s ease both}" +
    ".toy-on.free.sel{animation:toy-pulse 1.4s ease-in-out infinite}" +
    "@keyframes toy-show{from{opacity:0}}@keyframes toy-hide{to{opacity:0;transform:translateY(40px)}}" +
    "@keyframes toy-grow{from{transform:translateY(50px) scale(.92);opacity:0}}@keyframes toy-fade{from{opacity:0;scale:.4}}" +
    "@keyframes toy-pop{from{scale:0;rotate:-40deg}}@keyframes toy-pulse{50%{filter:brightness(1.25);scale:1.15}}" +
    ".toy-tree canvas{position:absolute;left:0;top:0;width:100%;height:100%}" +
    ".toy-on{position:absolute;left:0;top:0;width:60px;height:60px;padding:0;border:0;background:none;cursor:pointer;display:flex;align-items:center;justify-content:center}" +
    ".toy-on svg,.toy-on img{display:block;pointer-events:none}" +
    ".toy-on.my{border-radius:50%;background:radial-gradient(closest-side,rgba(255,240,170,.95),rgba(255,210,70,.5) 60%,transparent)}" +
    ".toy-on.free{width:46px;height:46px;margin:7px;border-radius:50%;background:radial-gradient(circle,rgba(90,175,255,.65) 55%,rgba(190,225,255,.9) 68%,rgba(80,170,255,0) 72%);color:#fff;font:300 28px/1 system-ui}" +
    ".toy-on.free.sel{background:radial-gradient(circle,#ffb300 55%,#fff 66%,rgba(255,211,77,0) 72%)}" +
    ".toy-hint{margin:4px 0 0;font-size:13px;color:#c3cbf0}" +
    ".toy-tabs{display:flex;gap:8px;margin:8px 0}.toy-tab{flex:1;padding:10px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit;font-size:14px}.toy-tab.on{border-color:var(--accent)}" +
    ".toy-empty{display:flex;align-items:center;height:120px;color:var(--muted);font-size:13px}" +
    ".toy-gen{width:100%;margin-top:12px;padding:12px;border:2px solid var(--accent);border-radius:14px;background:none;color:var(--text);font:inherit;font-weight:700}.toy-gen:disabled,.toy-save:disabled{opacity:.5}" +
    ".toy-acts{display:flex;justify-content:center;gap:8px;margin-top:8px}.toy-act{padding:8px 14px;border:0;border-radius:14px;background:var(--accent);color:#fff;font:inherit;font-size:14px}" +
    ".toy-info{margin:0;max-width:100%;padding:8px 14px;border-radius:14px;background:rgba(8,12,40,.85);text-align:center;font-size:14px;overflow-wrap:anywhere}.toy-info:empty{display:none}" +
    ".toy-title{display:flex;align-items:center;justify-content:space-between;font-size:17px}.toy-preview{display:flex;justify-content:center}" +
    ".toy-label{margin:10px 0 6px;color:var(--muted);font-size:13px}.toy-row{display:flex;flex-wrap:wrap;gap:8px}" +
    ".toy-chip{min-width:44px;min-height:44px;padding:4px 10px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit;font-size:14px}" +
    ".toy-chip.dot{width:38px;min-width:38px;height:38px;min-height:38px;padding:0;border-radius:50%}" +
    ".toy-chip.on{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}" +
    ".toy-wish{width:100%;box-sizing:border-box;margin:14px 0 0;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit}" +
    ".toy-off{margin:12px 0;text-align:center;color:var(--muted);font-size:14px}" +
    ".toy-err{margin:6px 0;color:var(--red);font-size:13px}" +
    ".toy-save{margin-top:6px;width:100%;padding:13px;border:0;border-radius:14px;background:var(--accent);color:#fff;font:inherit;font-weight:700}" +
    ".toy-del{padding:8px 14px;border:0;border-radius:14px;background:rgba(8,12,40,.85);color:#ff8a94;font:inherit;font-size:14px}.toy-del[hidden]{display:none}" +
    "@keyframes toy-swing{0%,100%{rotate:-5deg}50%{rotate:5deg}}" +
    "@media (prefers-reduced-motion:reduce){.toy-hang,.toy-modal,.toy-modal *{animation:none!important;transition:none!important}}";
  document.head.append(css);

  // ссылка t.me/…/cabinet?startapp=tree открывает приложение сразу на ёлке (крестик возвращает в кабинет)
  function byLink() {
    var tg = window.Telegram && Telegram.WebApp, q = (tg && tg.initDataUnsafe) || {};
    if (q.start_param !== "tree" && !/[?&](tgWebAppStartParam=tree|tree=1)(&|$)/.test(location.search)) return false;
    // один раз за запуск: если уйти в игры и вернуться, ёлка сама не выскакивает
    var key = "toylink", run = String(q.query_id || q.auth_date || "1");
    try {
      if (sessionStorage.getItem(key) === run) return false;
      sessionStorage.setItem(key, run);
    } catch (e) {}
    return true;
  }

  // ждём, пока уйдёт «Загрузка…»; если доступ закрыт замком — ёлку не открываем
  function openWhenReady() {
    var boot = document.getElementById("boot"), lock = document.getElementById("lock");
    if (lock && !lock.hidden) return;
    if (boot && !boot.classList.contains("off")) return setTimeout(openWhenReady, 150);
    if (!modal) open();
  }

  // без входа (или без связи) игрушки просто не показываются
  call("toys").then(function (j) { data = j; renderBanner(); if (byLink()) openWhenReady(); }).catch(function () {});
})();

/* «Бегом до пары!» — бесконечный раннер по маршруту (3 дорожки, прыжок, подкат, погоня).
   Без библиотек, чистый canvas. Все персонажи рисуются кодом; если положить фото в
   /games/runner/skins/<id>.png, лицо персонажа заменится на фото (круглая обрезка). */
(function (root) {
  "use strict";

  /* ================= настройки: править здесь ================= */
  // Маршрут: на каких метрах какая «станция». Замените на свой настоящий путь.
  var ROUTE = [
    { at: 0,    name: "Выход из дома" },
    { at: 350,  name: "Остановка" },
    { at: 800,  name: "Переход через дорогу" },
    { at: 1300, name: "Вход в университет" },
    { at: 1800, name: "Вахта" },
    { at: 2300, name: "Аудитория — успел!" }
  ];
  // Персонажи. need — сколько метров лучшего забега нужно, чтобы открыть.
  var SKINS = [
    { id: "student", name: "Студент",         need: 0,    body: "#3b82f6", hair: "#2b1d12", look: "hoodie" },
    { id: "guard",   name: "Охранник",        need: 0,    body: "#1e293b", hair: "#222",    look: "guard" },
    { id: "mir",     name: "Мир Михайловна",  need: 500,  body: "#a855f7", hair: "#c9b8a4", look: "bun" },
    { id: "zigulya", name: "Зигуля",          need: 1000, body: "#14b8a6", hair: "#4a2e1b", look: "glasses" },
    { id: "g1",      name: "Одногруппник 1",  need: 1500, body: "#ef4444", hair: "#111",    look: "hoodie" },
    { id: "g2",      name: "Одногруппница 2", need: 2000, body: "#f59e0b", hair: "#7a4a22", look: "bun" },
    { id: "g3",      name: "Одногруппник 3",  need: 2500, body: "#22c55e", hair: "#3a3a3a", look: "cap" }
  ];
  var KEY = "rey-runner";

  /* ================= состояние ================= */
  var cv, cx, W, H, dpr = 1, host, onExit, ui, raf = 0, last = 0, running = false, bound = false;
  var save = load();
  var imgs = {};
  var g; // текущий забег

  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || "{}"); return { best: s.best || 0, coins: s.coins || 0, skin: s.skin || "student" }; }
    catch (e) { return { best: 0, coins: 0, skin: "student" }; }
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function skinById(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }
  function photo(id) {
    if (imgs[id] !== undefined) return imgs[id] && imgs[id].ok ? imgs[id].img : null;
    var im = new Image(), rec = { img: im, ok: false };
    imgs[id] = rec;
    im.onload = function () { rec.ok = true; };
    im.onerror = function () { imgs[id] = null; };
    im.src = "/games/runner/skins/" + id + ".png";
    return null;
  }

  /* ================= забег ================= */
  var LANE = [-1, 0, 1], F = 8, ZMAX = 70;
  function newRun() {
    var s = skinById(save.skin);
    g = {
      skin: s, chaser: s.id === "guard" ? skinById("zigulya") : skinById("guard"),
      z: 0, speed: 15, lane: 1, pos: 1, vy: 0, y: 0, roll: 0, t: 0,
      coins: 0, items: [], nextAt: 45, hits: 0, invul: 0, chase: 0, over: false, win: false,
      station: 0, banner: "", bannerT: 0, shake: 0
    };
    banner(ROUTE[0].name);
  }
  function banner(t) { g.banner = t; g.bannerT = 2.6; }
  function dist() { return Math.floor(g.z); }

  function spawn() {
    var at = g.nextAt;
    var r = Math.random(), free = Math.floor(Math.random() * 3), l;
    if (r < 0.28) { // дорожка монет
      l = Math.floor(Math.random() * 3);
      for (var i = 0; i < 6; i++) g.items.push({ k: "coin", lane: l, z: at + i * 2.2, y: 0.5 });
    } else if (r < 0.52) { // барьеры — прыгать
      for (l = 0; l < 3; l++) if (l !== free) g.items.push({ k: "barrier", lane: l, z: at, len: 0.6 });
      g.items.push({ k: "coin", lane: free, z: at, y: 0.5 }, { k: "coin", lane: free, z: at + 2, y: 0.5 });
    } else if (r < 0.72) { // перекладина — подкат
      var a = Math.floor(Math.random() * 3);
      g.items.push({ k: "sign", lane: a, z: at, len: 0.6 });
      if (Math.random() < 0.6) g.items.push({ k: "sign", lane: (a + 1) % 3, z: at, len: 0.6 });
      g.items.push({ k: "coin", lane: (a + 2) % 3, z: at + 1, y: 0.5 });
    } else if (r < 0.92) { // трамвай/автобус — объезжать
      for (l = 0; l < 3; l++) if (l !== free) { if (Math.random() < 0.8) g.items.push({ k: "train", lane: l, z: at, len: 7 }); }
      for (var j = 0; j < 4; j++) g.items.push({ k: "coin", lane: free, z: at + j * 2.4, y: 0.5 });
    } else { // высокие монеты над барьером
      l = Math.floor(Math.random() * 3);
      g.items.push({ k: "barrier", lane: l, z: at, len: 0.6 });
      for (var q = -1; q <= 1; q++) g.items.push({ k: "coin", lane: l, z: at + q * 1.4, y: 1.6 });
    }
    g.nextAt = at + 14 + Math.random() * 10 - Math.min(6, g.z / 400);
  }

  function hit() {
    if (g.invul > 0) return;
    g.hits++; g.shake = 0.35; g.invul = 1.4; tone(110, 0.25, "sawtooth", 0.12);
    if (g.hits >= 2 && g.chase > 0) { g.over = true; end(); return; }
    g.hits = 1; g.chase = 9; g.speed *= 0.82;
  }

  function step(dt) {
    if (g.over) return;
    g.t += dt;
    g.speed = Math.min(34, g.speed + dt * 0.45 + (g.speed < 15 + g.z / 250 ? dt * 3 : 0));
    g.z += g.speed * dt;
    g.pos += (g.lane - g.pos) * Math.min(1, dt * 14);
    if (g.y > 0 || g.vy > 0) { g.vy -= 34 * dt; g.y += g.vy * dt; if (g.y <= 0) { g.y = 0; g.vy = 0; } }
    if (g.roll > 0) g.roll -= dt;
    if (g.invul > 0) g.invul -= dt;
    if (g.chase > 0) { g.chase -= dt; if (g.chase <= 0) g.hits = 0; }
    if (g.shake > 0) g.shake -= dt;
    if (g.bannerT > 0) g.bannerT -= dt;
    if (g.nextAt - g.z < ZMAX) spawn();
    // станции маршрута
    while (g.station + 1 < ROUTE.length && g.z >= ROUTE[g.station + 1].at) { g.station++; banner(ROUTE[g.station].name); tone(660, 0.18, "triangle", 0.1); }
    if (!g.win && g.station === ROUTE.length - 1 && g.z >= ROUTE[g.station].at + 60) {
      g.win = true; g.coins += 100; banner("Маршрут пройден! +100"); tone(880, 0.4, "triangle", 0.12);
    }
    for (var i = g.items.length - 1; i >= 0; i--) {
      var it = g.items[i], rel = it.z - g.z;
      if (rel < -3) { g.items.splice(i, 1); continue; }
      if (Math.abs(g.pos - it.lane) > 0.55) continue;
      if (it.k === "coin") {
        if (rel > -0.6 && rel < 0.8 && Math.abs(g.y - (it.y - 0.5)) < 1.1) { g.coins++; g.items.splice(i, 1); tone(1200, 0.06, "square", 0.05); }
      } else {
        var end0 = it.z, end1 = it.z + (it.len || 0.6);
        if (g.z + 0.4 > end0 && g.z - 0.4 < end1) {
          if (it.k === "barrier" && g.y < 0.55) hit();
          else if (it.k === "sign" && g.roll <= 0) hit();
          else if (it.k === "train") hit();
        }
      }
    }
  }

  function end() {
    var d = dist();
    save.coins += g.coins;
    var rec = d > save.best;
    if (rec) save.best = d;
    store();
    setTimeout(function () { showEnd(d, rec); }, 700);
  }

  /* ================= управление ================= */
  function left() { if (g && !g.over && g.lane > 0) g.lane--; }
  function right() { if (g && !g.over && g.lane < 2) g.lane++; }
  function jump() { if (g && !g.over && g.y <= 0.01) { g.vy = 11.5; g.roll = 0; tone(520, 0.1, "sine", 0.06, 780); } }
  function slide() { if (g && !g.over) { g.roll = 0.7; if (g.y > 0) g.vy = -16; } }
  function onKey(e) {
    var k = e.key;
    if (!running || !g) return;
    if (k === "ArrowLeft" || k === "a" || k === "A") left();
    else if (k === "ArrowRight" || k === "d" || k === "D") right();
    else if (k === "ArrowUp" || k === "w" || k === "W" || k === " ") jump();
    else if (k === "ArrowDown" || k === "s" || k === "S") slide();
    else return;
    e.preventDefault();
  }
  var tx = 0, ty = 0, tid = null;
  function tStart(e) { var t = e.changedTouches ? e.changedTouches[0] : e; tx = t.clientX; ty = t.clientY; tid = 1; }
  function tEnd(e) {
    if (tid === null || !running) return;
    var t = e.changedTouches ? e.changedTouches[0] : e, dx = t.clientX - tx, dy = t.clientY - ty;
    tid = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) { jump(); return; }
    if (Math.abs(dx) > Math.abs(dy)) dx > 0 ? right() : left();
    else dy < 0 ? jump() : slide();
  }
  function tMove(e) {
    if (tid === null || !running) return;
    var t = e.changedTouches ? e.changedTouches[0] : e, dx = t.clientX - tx, dy = t.clientY - ty;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 34) return;
    tid = null;
    if (Math.abs(dx) > Math.abs(dy)) dx > 0 ? right() : left();
    else dy < 0 ? jump() : slide();
    if (e.cancelable) e.preventDefault();
  }

  /* ================= звук ================= */
  var ac = null;
  function tone(f, len, type, vol, to) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      var o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(a); a.connect(ac.destination); o.start(t); o.stop(t + len);
    } catch (e) {}
  }

  /* ================= отрисовка ================= */
  function proj(z) { return F / (F + z); }
  function laneW() { return Math.min(W * 0.27, 150 * dpr); }
  function sx(lane, z) { return W / 2 + (lane) * laneW() * proj(z); }
  function sy(z, h) { // экранная y точки на земле на расстоянии z, h — высота в «юнитах»
    var hor = H * 0.30, base = H * 0.80;
    return hor + (base - hor) * proj(z) - (h || 0) * laneW() * 0.9 * proj(z);
  }

  function drawBg() {
    var hor = H * 0.30;
    var sky = cx.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, "#5aa9ff"); sky.addColorStop(1, "#cfe9ff");
    cx.fillStyle = sky; cx.fillRect(0, 0, W, hor + 1);
    // дома по бокам
    for (var side = -1; side <= 1; side += 2) {
      for (var k = 0; k < 14; k++) {
        var z = ((k * 6 - (g.z % 6)) + 6) - 6; if (z < 0) continue;
        var seed = Math.floor((g.z - (g.z % 6)) / 6) + k;
        var bh = 2.4 + ((seed * 37) % 5) * 0.7, s = proj(z), s2 = proj(z + 5);
        var xn = W / 2 + side * laneW() * 2.2 * s, xf = W / 2 + side * laneW() * 2.2 * s2;
        var wid = laneW() * 1.6 * s;
        var yb = sy(z, 0), yt = sy(z, bh);
        cx.fillStyle = ["#8793a6", "#a6b0c0", "#7c8aa0", "#98a2b3"][seed % 4];
        var x0 = side < 0 ? xn - wid : xn, x1 = side < 0 ? xn : xn + wid;
        cx.fillRect(Math.min(x0, x1), yt, Math.abs(x1 - x0), yb - yt);
        cx.fillStyle = "rgba(255,240,170,.75)";
        for (var w = 0; w < 3; w++) cx.fillRect(Math.min(x0, x1) + Math.abs(x1 - x0) * (0.12 + w * 0.3), yt + (yb - yt) * 0.2, Math.abs(x1 - x0) * 0.18, (yb - yt) * 0.18);
      }
    }
    // земля
    var gr = cx.createLinearGradient(0, hor, 0, H);
    gr.addColorStop(0, "#6b7280"); gr.addColorStop(1, "#374151");
    cx.fillStyle = gr; cx.fillRect(0, hor, W, H - hor);
    // дорожное полотно
    var lw = laneW(), zN = -2, zF = ZMAX;
    cx.fillStyle = "#2b3040";
    cx.beginPath();
    cx.moveTo(sx(-1.5, zN), sy(zN)); cx.lineTo(sx(-1.5, zF), sy(zF)); cx.lineTo(sx(1.5, zF), sy(zF)); cx.lineTo(sx(1.5, zN), sy(zN)); cx.fill();
    cx.strokeStyle = "rgba(255,255,255,.35)"; cx.lineWidth = 2 * dpr;
    for (var l = -0.5; l <= 0.5; l++) { cx.beginPath(); cx.moveTo(sx(l, zN), sy(zN)); cx.lineTo(sx(l, zF), sy(zF)); cx.stroke(); }
    cx.strokeStyle = "#ffcf3f"; cx.lineWidth = 4 * dpr;
    for (var e = -1.5; e <= 1.5; e += 3) { cx.beginPath(); cx.moveTo(sx(e, zN), sy(zN)); cx.lineTo(sx(e, zF), sy(zF)); cx.stroke(); }
    // шпалы
    cx.strokeStyle = "rgba(255,255,255,.12)"; cx.lineWidth = 3 * dpr;
    for (var s = 0; s < 22; s++) {
      var z = s * 3.2 - (g.z % 3.2);
      if (z < -1) continue;
      cx.beginPath(); cx.moveTo(sx(-1.5, z), sy(z)); cx.lineTo(sx(1.5, z), sy(z)); cx.stroke();
    }
  }

  function box(lane, z0, z1, h0, h1, front, top, side) {
    var l0 = lane - 0.42, l1 = lane + 0.42;
    var fx0 = sx(l0, z0), fx1 = sx(l1, z0), fy0 = sy(z0, h0), fy1 = sy(z0, h1);
    var bx0 = sx(l0, z1), bx1 = sx(l1, z1), by1 = sy(z1, h1);
    cx.fillStyle = top; cx.beginPath(); cx.moveTo(fx0, fy1); cx.lineTo(fx1, fy1); cx.lineTo(bx1, by1); cx.lineTo(bx0, by1); cx.fill();
    if (lane !== 0) {
      cx.fillStyle = side; cx.beginPath();
      if (lane < 0) { cx.moveTo(fx1, fy1); cx.lineTo(bx1, by1); cx.lineTo(bx1, sy(z1, h0)); cx.lineTo(fx1, fy0); }
      else { cx.moveTo(fx0, fy1); cx.lineTo(bx0, by1); cx.lineTo(bx0, sy(z1, h0)); cx.lineTo(fx0, fy0); }
      cx.fill();
    }
    cx.fillStyle = front; cx.fillRect(fx0, fy1, fx1 - fx0, fy0 - fy1);
    return { x0: fx0, x1: fx1, y0: fy1, y1: fy0 };
  }

  function drawItem(it) {
    var z = it.z - g.z; if (z < -2 || z > ZMAX) return;
    var zz = Math.max(z, -1.5), lane = it.lane - 1;
    var fade = Math.min(1, (ZMAX - z) / 14);
    cx.globalAlpha = fade;
    if (it.k === "coin") {
      var x = sx(lane, zz), y = sy(zz, it.y), r = laneW() * 0.17 * proj(zz);
      var sq = Math.abs(Math.cos(g.t * 5 + it.z));
      cx.fillStyle = "#ffd23f"; cx.strokeStyle = "#b8860b"; cx.lineWidth = 2 * dpr;
      cx.beginPath(); cx.ellipse(x, y, Math.max(2, r * sq), r, 0, 0, 7); cx.fill(); cx.stroke();
    } else if (it.k === "barrier") {
      var b = box(lane, zz, zz + 0.6, 0, 0.55, "#f97316", "#fdba74", "#c2410c");
      cx.fillStyle = "#fff"; var n = 4, w = (b.x1 - b.x0) / n;
      for (var i = 0; i < n; i += 2) cx.fillRect(b.x0 + i * w, b.y0, w, b.y1 - b.y0);
    } else if (it.k === "sign") {
      var xa = sx(lane - 0.42, zz), xb = sx(lane + 0.42, zz), pw = Math.max(3, laneW() * 0.07 * proj(zz));
      cx.fillStyle = "#94a3b8"; cx.fillRect(xa - pw, sy(zz, 1.6), pw, sy(zz, 0) - sy(zz, 1.6)); cx.fillRect(xb, sy(zz, 1.6), pw, sy(zz, 0) - sy(zz, 1.6));
      cx.fillStyle = "#ef4444"; cx.fillRect(xa - pw, sy(zz, 1.6), xb - xa + pw * 2, sy(zz, 1.05) - sy(zz, 1.6));
      cx.fillStyle = "#fff"; cx.font = "bold " + Math.max(8, (xb - xa) * 0.28) + "px sans-serif"; cx.textAlign = "center"; cx.textBaseline = "middle";
      cx.fillText("СТОП", (xa + xb) / 2, (sy(zz, 1.6) + sy(zz, 1.05)) / 2);
    } else if (it.k === "train") {
      var t = box(lane, zz, it.z + it.len - g.z, 0, 1.9, "#1d4ed8", "#60a5fa", "#1e3a8a");
      cx.fillStyle = "#e0f2fe"; cx.fillRect(t.x0 + (t.x1 - t.x0) * 0.12, t.y0 + (t.y1 - t.y0) * 0.14, (t.x1 - t.x0) * 0.76, (t.y1 - t.y0) * 0.32);
      cx.fillStyle = "#fde047"; cx.fillRect(t.x0 + (t.x1 - t.x0) * 0.1, t.y0 + (t.y1 - t.y0) * 0.72, (t.x1 - t.x0) * 0.18, (t.y1 - t.y0) * 0.1);
      cx.fillRect(t.x0 + (t.x1 - t.x0) * 0.72, t.y0 + (t.y1 - t.y0) * 0.72, (t.x1 - t.x0) * 0.18, (t.y1 - t.y0) * 0.1);
    }
    cx.globalAlpha = 1;
  }

  /* --- персонаж: x, y — точка у ног, u — масштаб (высота ~ 3.2u) --- */
  function head(c, skin, x, y, r) {
    var im = photo(skin.id);
    if (im) {
      c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
      var s = Math.max(2 * r / im.width, 2 * r / im.height);
      c.drawImage(im, x - im.width * s / 2, y - im.height * s / 2, im.width * s, im.height * s);
      c.restore(); c.strokeStyle = "#fff"; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
      return;
    }
    c.fillStyle = "#f3c9a2"; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = skin.hair;
    c.beginPath(); c.arc(x, y - r * 0.18, r * 1.04, Math.PI, 0); c.fill();
    if (skin.look === "bun") { c.beginPath(); c.arc(x, y - r * 1.15, r * 0.42, 0, 7); c.fill(); }
    if (skin.look === "cap" || skin.look === "guard") {
      c.fillStyle = skin.look === "guard" ? "#0f172a" : "#16a34a";
      c.beginPath(); c.arc(x, y - r * 0.2, r * 1.06, Math.PI, 0); c.fill(); c.fillRect(x - r * 1.0, y - r * 0.28, r * 2.4, r * 0.28);
      if (skin.look === "guard") { c.fillStyle = "#facc15"; c.fillRect(x - r * 0.14, y - r * 0.85, r * 0.28, r * 0.28); }
    }
    c.fillStyle = "#1f2937";
    c.beginPath(); c.arc(x - r * 0.35, y + r * 0.05, r * 0.1, 0, 7); c.arc(x + r * 0.35, y + r * 0.05, r * 0.1, 0, 7); c.fill();
    if (skin.look === "glasses") {
      c.strokeStyle = "#111"; c.lineWidth = r * 0.09;
      c.beginPath(); c.arc(x - r * 0.35, y + r * 0.05, r * 0.28, 0, 7); c.arc(x + r * 0.35, y + r * 0.05, r * 0.28, 0, 7); c.stroke();
    }
    c.strokeStyle = "#9a3412"; c.lineWidth = r * 0.09; c.beginPath(); c.arc(x, y + r * 0.2, r * 0.38, 0.2, Math.PI - 0.2); c.stroke();
  }
  function person(c, skin, x, y, u, ph, o) {
    o = o || {};
    var roll = o.roll, lean = o.lean || 0;
    c.save(); c.translate(x, y);
    if (roll) c.scale(1, 0.55);
    c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(0, 0, u * 0.7, u * 0.18, 0, 0, 7); c.fill();
    var sw = Math.sin(ph) * u * 0.55, air = o.air;
    c.lineCap = "round"; c.lineWidth = u * 0.34;
    c.strokeStyle = skin.look === "guard" ? "#111827" : "#334155";
    c.beginPath(); c.moveTo(-u * 0.22, -u * 1.3); c.lineTo(-u * 0.22 + (air ? -u * 0.3 : -sw), air ? -u * 0.45 : -u * 0.05); c.stroke();
    c.beginPath(); c.moveTo(u * 0.22, -u * 1.3); c.lineTo(u * 0.22 + (air ? u * 0.3 : sw), air ? -u * 0.7 : -u * 0.05); c.stroke();
    c.fillStyle = skin.body; // корпус
    c.beginPath(); c.roundRect ? c.roundRect(-u * 0.55 + lean, -u * 2.45, u * 1.1, u * 1.3, u * 0.3) : c.rect(-u * 0.55 + lean, -u * 2.45, u * 1.1, u * 1.3); c.fill();
    if (skin.look === "guard") { c.fillStyle = "#facc15"; c.fillRect(u * 0.1 + lean, -u * 2.2, u * 0.28, u * 0.2); }
    c.strokeStyle = skin.body; c.lineWidth = u * 0.28;
    c.beginPath(); c.moveTo(-u * 0.55 + lean, -u * 2.2); c.lineTo(-u * 0.55 + sw * 0.6, -u * 1.5); c.stroke();
    c.beginPath(); c.moveTo(u * 0.55 + lean, -u * 2.2); c.lineTo(u * 0.55 - sw * 0.6, -u * 1.5); c.stroke();
    head(c, skin, lean, -u * 2.95, u * 0.62);
    if (o.bag !== false) { c.fillStyle = "#facc15"; c.fillRect(-u * 0.5 + lean, -u * 2.2, u * 0.2, u * 0.6); }
    c.restore();
  }

  function drawChaser() {
    if (g.chase <= 0 && g.hits === 0) return;
    var near = g.chase > 0 ? 1 : 0, z = -1.2 - (1 - near) * 4;
    var u = laneW() * 0.22 * proj(z), x = sx(g.pos - 1, z), y = sy(z);
    person(cx, g.chaser, x, y, u, g.t * 14 + 1.2, { bag: false });
  }

  function drawHero() {
    var u = laneW() * 0.22, x = sx(g.pos - 1, 0), y = sy(0) - g.y * laneW() * 0.9;
    if (g.invul > 0 && Math.floor(g.t * 14) % 2) cx.globalAlpha = 0.45;
    person(cx, g.skin, x, y, u, g.t * 16, { air: g.y > 0.05, roll: g.roll > 0, lean: (g.lane - g.pos) * -u * 0.5 });
    cx.globalAlpha = 1;
  }

  function drawHud() {
    var p = 14 * dpr, f = 16 * dpr;
    cx.textBaseline = "top"; cx.textAlign = "left";
    cx.font = "900 " + f * 1.5 + "px -apple-system,Segoe UI,sans-serif";
    cx.fillStyle = "#fff"; cx.strokeStyle = "rgba(0,0,0,.55)"; cx.lineWidth = 4 * dpr;
    var tw = dist() + " м";
    cx.strokeText(tw, p, p + 40 * dpr); cx.fillText(tw, p, p + 40 * dpr);
    cx.textAlign = "right";
    var cs = "● " + g.coins; cx.fillStyle = "#ffd23f";
    cx.strokeText(cs, W - p, p + 40 * dpr); cx.fillText(cs, W - p, p + 40 * dpr);
    // прогресс маршрута
    var bw = W - p * 2, by = p + 4 * dpr, total = ROUTE[ROUTE.length - 1].at;
    cx.fillStyle = "rgba(0,0,0,.4)"; cx.fillRect(p, by, bw, 10 * dpr);
    cx.fillStyle = "#4ade80"; cx.fillRect(p, by, bw * Math.min(1, g.z / total), 10 * dpr);
    for (var i = 0; i < ROUTE.length; i++) {
      cx.fillStyle = g.z >= ROUTE[i].at ? "#fff" : "#94a3b8";
      cx.beginPath(); cx.arc(p + bw * (ROUTE[i].at / total), by + 5 * dpr, 5 * dpr, 0, 7); cx.fill();
    }
    if (g.bannerT > 0) {
      cx.globalAlpha = Math.min(1, g.bannerT);
      cx.textAlign = "center"; cx.font = "900 " + f * 1.6 + "px -apple-system,Segoe UI,sans-serif";
      cx.fillStyle = "#fff"; cx.strokeStyle = "rgba(0,0,0,.65)"; cx.lineWidth = 6 * dpr;
      cx.strokeText(g.banner, W / 2, H * 0.14); cx.fillText(g.banner, W / 2, H * 0.14);
      cx.globalAlpha = 1;
    }
  }

  function draw() {
    cx.save();
    if (g.shake > 0) cx.translate((Math.random() - 0.5) * 12 * dpr, (Math.random() - 0.5) * 12 * dpr);
    drawBg();
    var order = g.items.slice().sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < order.length; i++) if (order[i].z - g.z > -0.01 || order[i].k === "train") drawItem(order[i]);
    drawChaser(); drawHero();
    for (i = 0; i < order.length; i++) if (order[i].z - g.z <= -0.01 && order[i].k !== "train") drawItem(order[i]);
    cx.restore();
    drawHud();
  }

  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    if (g && ui.play) { step(dt); draw(); }
    raf = requestAnimationFrame(frame);
  }

  /* ================= экраны ================= */
  var CSS = "#rn{position:fixed;inset:0;background:#0b0d16;touch-action:none}#rn canvas{position:absolute;inset:0;width:100%;height:100%}" +
    "#rn .ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px;text-align:center;color:#fff;background:rgba(8,10,20,.82);overflow:auto;font-family:-apple-system,Segoe UI,Roboto,sans-serif}" +
    "#rn h2{font-size:clamp(26px,6vw,40px);font-weight:900;margin:0}#rn p{margin:0;color:#aab2cc}" +
    "#rn .skins{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;max-width:560px}" +
    "#rn .sk{width:92px;background:#181c2b;border:2px solid #2a3045;border-radius:16px;padding:6px 4px 8px;color:#fff;font:inherit;font-size:12px;font-weight:700;cursor:pointer}" +
    "#rn .sk.on{border-color:#8b7bff;background:#262a45}#rn .sk[disabled]{opacity:.45}#rn .sk canvas{position:static;width:64px;height:76px;display:block;margin:0 auto 4px}" +
    "#rn .sk small{display:block;font-weight:600;color:#8d94ad}" +
    "#rn button.go{border:0;border-radius:16px;background:#8b7bff;color:#fff;font:inherit;font-weight:800;font-size:18px;padding:14px 34px;cursor:pointer}" +
    "#rn button.sec{border:0;border-radius:14px;background:#181c2b;color:#fff;font:inherit;font-weight:700;padding:11px 20px;cursor:pointer}";

  function ensureUi() {
    if (ui) return;
    var st = document.createElement("style"); st.textContent = CSS; document.head.append(st);
    var box = document.createElement("div"); box.id = "rn";
    cv = document.createElement("canvas"); box.append(cv); cx = cv.getContext("2d");
    var ov = document.createElement("div"); ov.className = "ov"; box.append(ov);
    host.replaceChildren(box);
    ui = { box: box, ov: ov, play: false };
    box.addEventListener("touchstart", tStart, { passive: true });
    box.addEventListener("touchmove", tMove, { passive: false });
    box.addEventListener("touchend", tEnd);
    box.addEventListener("mousedown", tStart);
    box.addEventListener("mouseup", tEnd);
  }
  function resize() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.width = Math.floor(cv.clientWidth * dpr); H = cv.height = Math.floor(cv.clientHeight * dpr);
  }

  function skinCard(s) {
    var open = save.best >= s.need, b = document.createElement("button");
    b.className = "sk" + (save.skin === s.id ? " on" : ""); b.type = "button"; b.disabled = !open;
    var c = document.createElement("canvas"); c.width = 128; c.height = 152;
    var cc = c.getContext("2d"); person(cc, s, 64, 140, 30, 0.6, { bag: false });
    var t = document.createElement("div"); t.textContent = s.name;
    var sm = document.createElement("small"); sm.textContent = open ? (save.skin === s.id ? "выбран" : "открыт") : "🔒 " + s.need + " м";
    b.append(c, t, sm);
    b.onclick = function () { save.skin = s.id; store(); showMenu(); };
    // фото может догрузиться позже — перерисовать карточку
    setTimeout(function () { if (photo(s.id)) { cc.clearRect(0, 0, 128, 152); person(cc, s, 64, 140, 30, 0.6, { bag: false }); } }, 400);
    return b;
  }
  function showMenu() {
    ui.play = false; g = null;
    var ov = ui.ov; ov.hidden = false; ov.replaceChildren();
    var h = document.createElement("h2"); h.textContent = "Бегом до пары!";
    var p = document.createElement("p"); p.textContent = "Свайп влево/вправо — дорожка · вверх — прыжок · вниз — подкат. Не дай охране тебя поймать!";
    var info = document.createElement("p"); info.textContent = "Рекорд: " + save.best + " м · монет: " + save.coins;
    var skins = document.createElement("div"); skins.className = "skins";
    skins.append.apply(skins, SKINS.map(skinCard));
    var go = document.createElement("button"); go.className = "go"; go.type = "button"; go.textContent = "▶ Бежать";
    go.onclick = start;
    var ex = document.createElement("button"); ex.className = "sec"; ex.type = "button"; ex.textContent = "← В библиотеку";
    ex.onclick = function () { if (onExit) onExit(); };
    ov.append(h, p, info, skins, go, ex);
  }
  function showEnd(d, rec) {
    if (!running) return;
    ui.play = false;
    var ov = ui.ov; ov.hidden = false; ov.replaceChildren();
    var h = document.createElement("h2"); h.textContent = g && g.win ? "Успел на пару! 🎓" : "Поймали! 🚨";
    var p = document.createElement("p"); p.textContent = d + " м · монет: " + g.coins + (rec ? " · новый рекорд!" : "");
    var go = document.createElement("button"); go.className = "go"; go.type = "button"; go.textContent = "↻ Ещё раз"; go.onclick = start;
    var m = document.createElement("button"); m.className = "sec"; m.type = "button"; m.textContent = "Выбрать героя"; m.onclick = showMenu;
    ov.append(h, p, go, m);
  }
  function start() { newRun(); ui.ov.hidden = true; ui.play = true; last = performance.now(); try { tone(440, 0.08, "sine", 0.05, 660); } catch (e) {} }

  /* ================= API для каталога ================= */
  root.ReyRunner = {
    open: function (el, exit) {
      host = el; onExit = exit; ui = null; running = true;
      el.hidden = false; ensureUi(); resize(); showMenu();
      if (!bound) { bound = true; window.addEventListener("resize", resize); window.addEventListener("keydown", onKey); }
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
    },
    back: function () { // кнопка «назад» в Telegram: из забега — в меню, из меню — в библиотеку
      if (ui && ui.play) { showMenu(); return true; }
      return false;
    },
    close: function () { running = false; cancelAnimationFrame(raf); if (host) host.replaceChildren(); ui = null; g = null; }
  };
})(window);

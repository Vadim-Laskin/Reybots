/* «Бегом до пары!» — 3D-раннер по железной дороге (чистый canvas, настоящая перспектива).
   Три пути, поезда, пандусы на крыши, барьеры, перекладины, бонусы, погоня.
   Персонажи рисуются кодом; фото кладётся в /games/runner/skins/<id>.png (круглая обрезка лица). */
(function (root) {
  "use strict";

  /* ================= настройки: править здесь ================= */
  // Маршрут: на каких метрах какая «станция». Замените на свой настоящий путь.
  var ROUTE = [
    { at: 0,    name: "Выход из дома" },
    { at: 400,  name: "Остановка" },
    { at: 900,  name: "Переход через дорогу" },
    { at: 1500, name: "Вход в колледж" },
    { at: 2100, name: "Вахта" },
    { at: 2800, name: "Кабинет — успел!" }
  ];
  // Персонажи. role: "run" — за кого бежим, "chase" — от кого убегаем. need — метров рекорда, чтобы открыть бегуна.
  var SKINS = [
    { id: "student", role: "run", name: "Студент 1", need: 0, skin: "#f1c27d", hair: "#3a2415", style: "short", top: "#2f6fe0", top2: "#ffffff", bottom: "#2c3a57", shoes: "#f4f4f4", out: "hoodie", bag: "#ffb81c" },
    { id: "g1", role: "run", name: "Студент 2", need: 500, skin: "#e9b98f", hair: "#111111", style: "short", top: "#d93636", top2: "#ffffff", bottom: "#33415c", shoes: "#ffffff", out: "hoodie", bag: "#222a3a" },
    { id: "g2", role: "run", name: "Студент 3", need: 1000, skin: "#f3cfae", hair: "#8a4f24", style: "pony", top: "#f59e0b", top2: "#fff7e0", bottom: "#3b5a8a", shoes: "#ffffff", out: "jacket", bag: "#e11d48" },
    { id: "g3", role: "run", name: "Студент 4", need: 1500, skin: "#d9a577", hair: "#2a2a2a", style: "cap", top: "#1fa650", top2: "#ffffff", bottom: "#2a2f3a", shoes: "#f4f4f4", out: "jacket", bag: "#3b82f6" },
    { id: "guard", role: "chase", name: "Охранник", need: 0, skin: "#e8b88a", hair: "#222222", style: "guard", top: "#1f2a44", top2: "#facc15", bottom: "#10172a", shoes: "#0b0f1a", out: "uniform", text: "ОХРАНА" },
    // Мира Михайловна: худая, строгая, белая рубашка в вертикальную сине-голубую полоску
    { id: "mir", role: "chase", name: "Мира Михайловна", need: 0, skin: "#f4d9c4", hair: "#8a8176", style: "short", top: "#f6f8fc", top2: "#cfe3f7", bottom: "#262b36", shoes: "#15171c", out: "stripes", mood: "angry", wide: 0.84 },
    // Ольга Юрьевна: добрая, полнее, тёмное платье до колен
    { id: "olga", role: "chase", name: "Ольга Юрьевна", need: 0, skin: "#f0c7a3", hair: "#5a3828", style: "bob", top: "#2a2838", top2: "#e8e6f0", bottom: "#2a2838", shoes: "#1c1b25", out: "dress", skirt: true, skirtLen: 0.86, skirtW: 0.6, mood: "kind", wide: 1.26 }
  ];
  var KEY = "rey-runner";

  /* ================= состояние ================= */
  var cv, cx, W = 300, H = 600, dpr = 1, LW = 100, U = 90, HOR = 200, G0 = 480, HC = 3.5, TOP = 0;
  var host, onExit, ui = null, raf = 0, last = 0, running = false, bound = false, paused = false;
  var save = load(), imgs = {}, g = null;
  var F = 7, ZMAX = 120, TH = 2.2, GRAV = 36, NEAR = -(F - 1), JETY = 4.8, JUMP = 10.4, JUMP2 = 11.4;

  function load() {
    var d = { best: 0, bestScore: 0, coins: 0, skin: "student", chaser: "guard" };
    try {
      var s0 = JSON.parse(localStorage.getItem(KEY) || "{}");
      d.best = s0.best || 0; d.coins = s0.coins || 0; d.bestScore = Math.max(s0.bestScore || 0, d.best); // очки не меньше метров
      if (s0.skin && roleOf(s0.skin) === "run") d.skin = s0.skin;
      if (s0.chaser && roleOf(s0.chaser) === "chase") d.chaser = s0.chaser;
    } catch (e) {}
    return d;
  }
  function roleOf(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i].role; return ""; }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} }
  function skinById(id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i]; return SKINS[0]; }
  function photo(id) {
    if (imgs[id] !== undefined) return imgs[id] && imgs[id].ok ? imgs[id].img : null;
    var im = new Image(), rec = { img: im, ok: false };
    imgs[id] = rec;
    im.onload = function () { rec.ok = true; if (ui && ui.refresh) ui.refresh(); };
    im.onerror = function () { imgs[id] = null; };
    im.src = "/games/runner/skins/" + id + ".png";
    return null;
  }
  function hash(n) { n = n | 0; n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return (n >>> 0) / 4294967296; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function shade(col, k) {
    var n = parseInt(col.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    if (k < 0) { r *= 1 + k; gg *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; gg += (255 - gg) * k; b += (255 - b) * k; }
    return "rgb(" + (r | 0) + "," + (gg | 0) + "," + (b | 0) + ")";
  }

  /* ================= забег ================= */
  var intro = null, introOff = 0;
  function newRun(demo) {
    var s = skinById(save.skin);
    g = {
      demo: !!demo, skin: s, chaser: skinById(save.chaser),
      z: 0, speed: demo ? 20 : 15, lane: 1, prev: 1, pos: 1, y: 0, vy: 0, roll: 0, t: 0, camX: 0, camY: 0, jetZ: 0,
      coins: 0, items: [], nextAt: 34, hits: 0, invul: 0, chase: 0, guardT: demo ? 0 : 3.2, chaseZ: -7, over: false, win: false,
      station: 0, banner: "", bannerT: 0, shake: 0, flash: 0, stumble: 0,
      jet: 0, mag: 0, sneak: 0, x2: 0, fx: [], dust: 0, botT: 0, run: 0, last: "", sect: 0
    };
    if (!demo) banner(ROUTE[0].name);
  }
  function banner(t) { g.banner = t; g.bannerT = 2.8; }
  function dist() { return Math.floor(g.z); }
  function score() { return Math.floor(g.z * (g.x2 > 0 ? 1 : 1)) + g.coins * 5 + (g.bonus || 0); }

  /* --- генерация участков пути: на каждом участке всегда есть проходимая дорожка --- */
  var COLS = [
    { body: "#d8362f", dark: "#8f1d19", light: "#e8706a" },
    { body: "#2f6fe0", dark: "#1a418e", light: "#7ea8f2" },
    { body: "#1fa061", dark: "#0f6538", light: "#6fd0a0" },
    { body: "#f08a1c", dark: "#a05309", light: "#f7bb74" },
    { body: "#7a4fd0", dark: "#4a2a8f", light: "#b496ec" },
    { body: "#e8e2d4", dark: "#8a8478", light: "#f6f2ea" }
  ];
  function add(k, lane, z, o) { var it = { k: k, lane: lane, z: z }; if (o) for (var p in o) it[p] = o[p]; g.items.push(it); return it; }
  function coinsLine(lane, z, n, step, y) { for (var i = 0; i < n; i++) add("coin", lane, z + i * (step || 1.7), { y: y || 0.6 }); }
  function pick(n, ex) { var l; do { l = Math.floor(Math.random() * n); } while (l === ex); return l; }
  function laneClear(l, z0, len, vz) { // свободна ли полоса на пути движущегося поезда: иначе он поедет сквозь чужие препятствия
    var path = (z0 - g.z) * (vz || 9) / 16 + 3; // пока герой добежит до поезда, тот проедет столько метров навстречу
    for (var i = 0; i < g.items.length; i++) { var o = g.items[i]; if (o.lane === l && o.z + (o.len || 0.4) > z0 - path && o.z < z0 + len + 1) return false; }
    return true;
  }
  function shuffle3() { var a = [0, 1, 2], i, j, t; for (i = 2; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function hardSection(z0) { // сложные секции: на каждой есть хотя бы один проход
    var r = Math.random(), L = shuffle3(), c = function () { return COLS[Math.floor(Math.random() * COLS.length)]; }, i;
    if (r < 0.28) { // поезд + барьер + перекладина: одна полоса поезд, одна прыжок, одна подкат
      var tl = 8 + Math.floor(Math.random() * 6);
      add("train", L[0], z0, { len: tl, col: c(), vz: 0 }); add("barrier", L[1], z0 + 2, { len: 0.7 }); add("bar", L[2], z0 + 2, { len: 0.5 });
      coinsLine(L[1], z0 - 1, 3); coinsLine(L[2], z0 - 1, 3);
      return tl + 4;
    }
    if (r < 0.52) { // ряды барьеров и перекладина подряд: прыжок, прыжок, подкат
      for (i = 0; i < 3; i++) if (i !== L[0]) add("barrier", i, z0, { len: 0.7 });
      for (i = 0; i < 3; i++) if (i !== L[1]) add("barrier", i, z0 + 5, { len: 0.7 });
      for (i = 0; i < 3; i++) if (i !== L[2]) add("bar", i, z0 + 10, { len: 0.5 });
      coinsLine(L[0], z0 - 1, 4); coinsLine(L[2], z0 + 8, 4);
      return 13;
    }
    if (r < 0.78) { // поезда едут навстречу: две полосы заняты, нужная свободна
      var tl2 = 10 + Math.floor(Math.random() * 6), n = 0;
      for (i = 1; i < 3; i++) {
        var vzz = 9 + Math.floor(Math.random() * 4);
        if (laneClear(L[i], z0 + i * 2, tl2, vzz)) { add("train", L[i], z0 + i * 2, { len: tl2, col: c(), vz: vzz }); n++; } else add("barrier", L[i], z0, { len: 0.7 });
      }
      coinsLine(L[0], z0, 8);
      return tl2 + 8;
    }
    // слалом из поездов в шахматном порядке
    for (i = 0; i < 3; i++) add("train", L[i], z0 + i * 11, { len: 8, col: c(), vz: 0 });
    for (i = 0; i < 3; i++) { var o = L[(i + 1) % 3]; add("barrier", o, z0 + i * 11 + 4, { len: 0.7 }); }
    coinsLine(L[0], z0 + 12, 5);
    return 34;
  }
  function section() {
    var z0 = g.nextAt, len = 8, free = Math.floor(Math.random() * 3), r = Math.random(), l, i, dif = clamp(g.z / 1400, 0, 1);
    if (g.sect < 2) r = g.sect === 0 ? 0.1 : 0.4; // в начале попроще
    g.sect++;
    if (g.sect > 3 && Math.random() < 0.12 + dif * 0.4) {
      len = hardSection(z0);
    } else if (r < 0.14) { // дорожка монет
      coinsLine(free, z0, 9); len = 16;
    } else if (r < 0.32) { // барьеры — прыгать
      for (l = 0; l < 3; l++) if (l !== free) add("barrier", l, z0, { len: 0.7 });
      coinsLine(free, z0 - 1, 5);
      for (l = 0; l < 3; l++) if (l !== free && Math.random() < 0.6) for (i = -1; i <= 1; i++) add("coin", l, z0 + i * 1.3, { y: 1.9 - Math.abs(i) * 0.3 });
      len = 6;
    } else if (r < 0.46) { // перекладины — подкат
      for (l = 0; l < 3; l++) if (l !== free) add("bar", l, z0, { len: 0.5 });
      coinsLine(free, z0 - 1, 5); len = 6;
    } else if (r < 0.66) { // поезда — объезжать
      var two = Math.random() < 0.55, tl = 9 + Math.floor(Math.random() * 8), col = COLS[Math.floor(Math.random() * COLS.length)];
      for (l = 0; l < 3; l++) if (l !== free && (two || l === (free + 1) % 3)) add("train", l, z0, { len: tl, col: COLS[Math.floor(Math.random() * COLS.length)], vz: !two && Math.random() < 0.4 && laneClear(l, z0, tl, 9) ? 9 : 0 });
      coinsLine(free, z0, 8); len = tl + 2;
    } else if (r < 0.84) { // пандус на крышу поезда
      var rl = Math.floor(Math.random() * 3);
      add("ramp", rl, z0, { len: 5.5 });
      add("train", rl, z0 + 5.5, { len: 15, top: true, col: COLS[Math.floor(Math.random() * COLS.length)], vz: 0 });
      coinsLine(rl, z0 + 6.5, 9, 1.5, TH + 0.6);
      var o = pick(3, rl); add("barrier", o, z0 + 4, { len: 0.7 }); coinsLine(pick(3, o), z0 + 2, 6); len = 22;
    } else if (r < 0.93) { // зиг-заг из поездов
      var a = Math.floor(Math.random() * 3), b = (a + 1) % 3;
      add("train", a, z0, { len: 8, col: COLS[Math.floor(Math.random() * COLS.length)], vz: 0 });
      add("train", b, z0 + 15, { len: 8, col: COLS[Math.floor(Math.random() * COLS.length)], vz: 0 });
      coinsLine((a + 2) % 3, z0, 4); coinsLine((b + 1) % 3, z0 + 12, 6); len = 24;
    } else { // бонус
      var types = ["jet", "mag", "sneak", "x2"];
      add("pu", free, z0, { t: types[Math.floor(Math.random() * types.length)], y: 0.8 });
      coinsLine(free, z0 + 3, 5); len = 10;
    }
    g.nextAt = z0 + len + 7 + (1 - dif) * 5 + g.speed * 0.24 + Math.random() * 4; // с дистанцией препятствия идут плотнее
  }

  function groundH() { // высота опоры под героем: пандус и крыша поезда
    var best = 0;
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if ((it.k !== "ramp" && !(it.k === "train" && it.top)) || Math.abs(g.pos - it.lane) > 0.5) continue;
      if (g.z < it.z || g.z > it.z + it.len) continue;
      var h = it.k === "ramp" ? (g.z - it.z) / it.len * TH : TH;
      if (g.y >= h - (it.k === "ramp" ? 0.5 : 0.25) - (g.tol || 0) && h > best) best = h;
    }
    return best;
  }
  function burst(x, y, col, n, sp) {
    for (var i = 0; i < n; i++) { var a = Math.random() * 7, v = (0.4 + Math.random()) * (sp || 160) * dpr; g.fx.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40 * dpr, l: 0.5, m: 0.5, c: col, r: (2 + Math.random() * 3) * dpr }); }
  }
  function hit(side) {
    if (g.invul > 0 || g.demo) return;
    g.shake = 0.4; g.flash = 0.35; g.invul = 1.4; g.stumble = 0.7; tone(120, 0.3, "sawtooth", 0.14, 60);
    burst(W / 2 + (g.pos - 1) * LW, G0 - U * 0.8, "#fff6b0", 10, 200);
    if (side) { g.lane = g.prev; }
    if (g.chase > 0 || g.hits >= 1) { g.over = true; end(); return; }
    g.hits = 1; g.chase = 8; g.speed *= 0.8;
  }

  function step(dt) {
    if (g.over) return;
    g.t += dt;
    if (!g.demo) g.speed = Math.min(34, g.speed + dt * (g.speed < 18 + g.z / 170 ? 2.4 : 0.3));
    var sp = g.speed * (g.jet > 0 ? 1.25 : 1);
    g.tol = Math.min(1.4, sp * dt * TH / 5.5 + Math.abs(g.vy) * dt); // допуск на размер кадра: на лагах за кадр пролетаем много, и герой не должен «проваливаться» с пандуса мимо крыши
    g.z += sp * dt;
    g.run += sp * dt * 0.55;
    if (g.demo) { g.botT -= dt; if (g.botT <= 0) { g.botT = 1.1 + Math.random() * 1.4; g.prev = g.lane; g.lane = Math.floor(Math.random() * 3); } }
    g.pos += (g.lane - g.pos) * Math.min(1, dt * 12);
    g.camX += ((g.pos - 1) * 0.96 - g.camX) * Math.min(1, dt * 9);
    if (g.roll > 0) g.roll -= dt;
    if (g.invul > 0) g.invul -= dt;
    if (g.stumble > 0) g.stumble -= dt;
    if (g.shake > 0) g.shake -= dt;
    if (g.flash > 0) g.flash -= dt;
    if (g.bannerT > 0) g.bannerT -= dt;
    if (g.guardT > 0) g.guardT -= dt;
    if (g.chase > 0) { g.chase -= dt; if (g.chase <= 0) g.hits = 0; }
    if (g.mag > 0) g.mag -= dt;
    if (g.sneak > 0) g.sneak -= dt;
    if (g.x2 > 0) g.x2 -= dt;
    g.chaseZ += ((g.chase > 0 || g.guardT > 0 ? -1.9 : -7) - g.chaseZ) * Math.min(1, dt * 2.5);

    // вертикаль
    var gh = groundH();
    if (g.jet > 0) {
      g.jet -= dt; g.vy = 0;
      g.y += (JETY + Math.sin(g.t * 5) * 0.12 - g.y) * Math.min(1, dt * 3.2);
      if (g.jet <= 0) { g.invul = Math.max(g.invul, 1.2); g.vy = 0; }
      // дорожка монет в воздухе на высоте полёта (только на ту дистанцию, что успеем пролететь)
      var lim = g.z + Math.min(ZMAX - 6, sp * g.jet - 6);
      if (g.jetZ < g.z + 12) g.jetZ = g.z + 12;
      while (g.jetZ < lim) {
        add("coin", clamp(Math.floor((Math.sin(g.jetZ * 0.045) + 1) * 1.5), 0, 2), g.jetZ, { y: JETY + 0.6 });
        g.jetZ += 1.8;
      }
    } else {
      g.vy -= GRAV * dt; g.y += g.vy * dt;
      if (g.y <= gh) { g.y = gh; g.vy = 0; }
    }
    var base = g.jet > 0 ? g.y : gh, camT = g.jet > 0 ? g.y * 0.5 : base * 0.82 + (g.y - base) * 0.25;
    g.camY += (camT - g.camY) * Math.min(1, dt * 5);
    if (g.y <= gh + 0.02 && g.vy <= 0 && !g.demo && g.jet <= 0) { // пыль из-под ног
      g.dust -= dt; if (g.dust <= 0) { g.dust = 0.07; g.fx.push({ x: W / 2 + (g.pos - 1) * LW + (Math.random() - 0.5) * 20 * dpr, y: PY(0, gh) , vx: (Math.random() - 0.5) * 60 * dpr, vy: -30 * dpr, l: 0.4, m: 0.4, c: "#d8d2c4", r: 4 * dpr }); }
    }

    if (g.nextAt - g.z < ZMAX) section();
    while (g.station + 1 < ROUTE.length && g.z >= ROUTE[g.station + 1].at) { g.station++; banner(ROUTE[g.station].name); tone(660, 0.2, "triangle", 0.1, 990); g.bonus = (g.bonus || 0) + 50; }
    if (!g.win && !g.demo && g.station === ROUTE.length - 1 && g.z >= ROUTE[g.station].at + 40) {
      g.win = true; g.bonus = (g.bonus || 0) + 500; banner("Маршрут пройден! +500"); tone(880, 0.5, "triangle", 0.12, 1320);
    }

    var cxp = W / 2 + (g.pos - 1 - g.camX) * LW;
    for (var i = g.items.length - 1; i >= 0; i--) {
      var it = g.items[i];
      if (it.vz) {
        it.z -= it.vz * dt;
        for (var qi = 0; qi < g.items.length; qi++) {
          var oq = g.items[qi];
          if (oq === it || oq.lane !== it.lane || oq.vz) continue;
          if (oq.z + (oq.len || 0.4) > it.z - 0.2 && oq.z < it.z + it.len && oq.z < it.z) { it.z += it.vz * dt; it.vz = 0; break; }
        }
      }
      var rel = it.z - g.z, len = it.len || 0.4;
      if (rel + len < NEAR - 0.5) { g.items.splice(i, 1); continue; }
      if (g.demo && !(intro && it.k === "coin")) continue;
      var dl = Math.abs(g.pos - it.lane);
      if (it.k === "coin" || it.k === "pu") {
        if (g.mag > 0 && it.k === "coin" && rel < 9 && rel > -1.5) { it.lane += (g.pos - it.lane) * Math.min(1, dt * 9); it.z -= rel * Math.min(1, dt * 6); it.y += (g.y + 0.6 - it.y) * Math.min(1, dt * 8); rel = it.z - g.z; dl = Math.abs(g.pos - it.lane); }
        if (rel > -0.8 && rel < 1.0 && dl < 0.6 && Math.abs(g.y + 0.55 - it.y) < 1.1) {
          g.items.splice(i, 1);
          if (it.k === "coin") { g.coins++; tone(1250 + (g.coins % 8) * 60, 0.07, "square", 0.045); burst(cxp, PY(0, it.y), "#ffd23f", 4, 120); }
          else { power(it.t); burst(cxp, PY(0, it.y), "#ffffff", 14, 220); }
        }
        continue;
      }
      if (g.jet > 0 || g.invul > 0) continue;
      if (dl > 0.55 || g.z + 0.3 < it.z || g.z - 0.3 > it.z + len) continue;
      if (it.k === "barrier" && g.y < 0.68) hit(false);
      else if (it.k === "bar" && !(g.roll > 0 && g.y < 0.6) && g.y < 3.4) hit(false);
      else if (it.k === "train" && g.y < TH - 0.25 - g.tol) hit(g.z - it.z > 1.0);
    }
    for (i = g.fx.length - 1; i >= 0; i--) {
      var f = g.fx[i]; f.l -= dt; if (f.l <= 0) { g.fx.splice(i, 1); continue; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dpr * dt;
    }
  }
  function power(t) {
    tone(520, 0.3, "triangle", 0.1, 1040);
    if (t === "jet") { g.jet = 6; g.vy = 0; g.invul = 7; g.jetZ = g.z + 14; }
    else if (t === "mag") g.mag = 10;
    else if (t === "sneak") g.sneak = 12;
    else if (t === "x2") g.x2 = 12;
    banner({ jet: "Реактивный ранец!", mag: "Магнит!", sneak: "Супер-кроссовки!", x2: "Очки x2!" }[t]);
  }
  function end() {
    var d = dist(), sc = score();
    save.coins += g.coins;
    if (d > save.best) save.best = d;
    var rec = sc > save.bestScore;
    if (rec) save.bestScore = sc;
    store();
    setTimeout(function () { showEnd(d, sc, rec); }, 900);
  }

  /* ================= управление ================= */
  function left() { if (canAct() && g.lane > 0) { g.prev = g.lane; g.lane--; tone(300, 0.06, "sine", 0.03, 200); } }
  function right() { if (canAct() && g.lane < 2) { g.prev = g.lane; g.lane++; tone(300, 0.06, "sine", 0.03, 200); } }
  function jump() { if (canAct() && g.jet <= 0 && g.y <= groundH() + 0.05) { g.vy = g.sneak > 0 ? JUMP2 : JUMP; g.roll = 0; tone(480, 0.12, "sine", 0.06, 820); } }
  function slide() { if (canAct()) { if (g.y > groundH() + 0.05) g.vy = -18; g.roll = 0.75; tone(240, 0.12, "sawtooth", 0.03, 120); } }
  function canAct() { return running && g && !g.over && !g.demo && ui && ui.play && !paused; }
  function onKey(e) {
    var k = e.key;
    if (!running || !g) return;
    if (k === "ArrowLeft" || k === "a" || k === "A") left();
    else if (k === "ArrowRight" || k === "d" || k === "D") right();
    else if (k === "ArrowUp" || k === "w" || k === "W" || k === " ") jump();
    else if (k === "ArrowDown" || k === "s" || k === "S") slide();
    else if (k === "p" || k === "P" || k === "Escape") { togglePause(); }
    else return;
    e.preventDefault();
  }
  var tx = 0, ty = 0, tid = null;
  function tStart(e) { if (e.target.closest && e.target.closest("button")) return; var t = e.changedTouches ? e.changedTouches[0] : e; tx = t.clientX; ty = t.clientY; tid = 1; }
  function swipe(dx, dy) { if (Math.abs(dx) > Math.abs(dy)) dx > 0 ? right() : left(); else dy < 0 ? jump() : slide(); }
  function tMove(e) {
    if (tid === null || !canAct()) return;
    var t = e.changedTouches ? e.changedTouches[0] : e, dx = t.clientX - tx, dy = t.clientY - ty;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    tid = null; swipe(dx, dy);
    if (e.cancelable) e.preventDefault();
  }
  function tEnd() { tid = null; }

  /* ================= звук ================= */
  var ac = null;
  function tone(f, len, type, vol, to) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
      var o = ac.createOscillator(), a = ac.createGain(), t = ac.currentTime;
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      a.gain.setValueAtTime(vol, t); a.gain.exponentialRampToValueAtTime(0.001, t + len);
      o.connect(a); a.connect(ac.destination); o.start(t); o.stop(t + len);
    } catch (e) {}
  }

  /* ================= свет, текстуры, материалы ================= */
  var TEX = null, PAT = null, GL = [], Q = 2, qSlow = 0, qFast = 0, qBack = 0, qEma = 0.017, SUN = { dx: -0.85, dz: -0.35 }, TPU = 90;
  function rnd(i) { return hash(i * 7919 + 13); }
  function mkTex(w, h, fn) { var c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h); return c; }
  function stamp(w, h, x, y, r, fn) { // рисует и «зеркальные» копии у краёв, чтобы текстура бесшовно повторялась
    var xs = [0], ys = [0];
    if (x < r + 1) xs.push(w); if (x > w - r - 1) xs.push(-w); if (y < r + 1) ys.push(h); if (y > h - r - 1) ys.push(-h);
    for (var a = 0; a < xs.length; a++) for (var b = 0; b < ys.length; b++) fn(x + xs[a], y + ys[b]);
  }
  function buildTex() {
    if (TEX) return; TEX = {}; var n = 0;
    TEX.gravel = mkTex(256, 256, function (c, w, h) {
      c.fillStyle = "#666b7c"; c.fillRect(0, 0, w, h);
      var i, x, y, r, v, t, rot;
      for (i = 0; i < 1300; i++) {
        x = rnd(n++) * w; y = rnd(n++) * h; r = 2 + rnd(n++) * 4;
        stamp(w, h, x, y, r, function (px, py) { c.fillStyle = "rgba(24,20,18,.22)"; c.beginPath(); c.ellipse(px + 1, py + 1.5, r * 1.1, r * 0.8, 0, 0, 7); c.fill(); });
      }
      for (i = 0; i < 2300; i++) {
        x = rnd(n++) * w; y = rnd(n++) * h; r = 1.3 + rnd(n++) * 3.1; v = 104 + rnd(n++) * 84 | 0; t = rnd(n++) * 16 | 0; rot = rnd(n++) * 3;
        (function (r, v, t, rot) {
          stamp(w, h, x, y, r, function (px, py) {
            c.fillStyle = "rgb(" + v + "," + (v - (t >> 1)) + "," + (v - t) + ")"; c.beginPath(); c.ellipse(px, py, r, r * 0.72, rot, 0, 7); c.fill();
            c.fillStyle = "rgba(255,255,255,.2)"; c.beginPath(); c.ellipse(px - r * 0.25, py - r * 0.3, r * 0.45, r * 0.28, rot, 0, 7); c.fill();
          });
        })(r, v, t, rot);
      }
      for (i = 0; i < 160; i++) { // снег между камнями
        x = rnd(n++) * w; y = rnd(n++) * h; r = 3 + rnd(n++) * 9;
        stamp(w, h, x, y, r, function (px, py) { c.fillStyle = "rgba(240,246,255," + (0.35 + rnd(n++) * 0.4) + ")"; c.beginPath(); c.ellipse(px, py, r, r * 0.55, rnd(n++) * 3, 0, 7); c.fill(); });
      }
    });
    TEX.conc = mkTex(256, 256, function (c, w, h) {
      c.fillStyle = "#e3eaf5"; c.fillRect(0, 0, w, h);
      var i, x, y;
      for (i = 0; i < 5200; i++) {
        x = rnd(n++) * w; y = rnd(n++) * h;
        c.fillStyle = rnd(n++) > 0.5 ? "rgba(255,255,255," + (0.3 + rnd(n++) * 0.4) + ")" : "rgba(70,95,150," + (0.06 + rnd(n++) * 0.12) + ")";
        c.fillRect(x, y, 1 + rnd(n++) * 2, 1 + rnd(n++) * 2);
      }
      for (i = 0; i < 9; i++) {
        x = rnd(n++) * w; y = rnd(n++) * h; var rr0 = 18 + rnd(n++) * 40, gr = c.createRadialGradient(x, y, 0, x, y, rr0);
        gr.addColorStop(0, "rgba(90,110,160,.16)"); gr.addColorStop(1, "rgba(90,110,160,0)"); c.fillStyle = gr; c.fillRect(x - rr0, y - rr0, rr0 * 2, rr0 * 2);
      }
      c.fillStyle = "rgba(60,80,130,.35)"; c.fillRect(0, 0, w, 2); c.fillRect(0, 0, 2, h);
      c.fillStyle = "rgba(255,255,255,.28)"; c.fillRect(0, 2, w, 1); c.fillRect(2, 0, 1, h);
    });
  }
  function patterns() {
    if (PAT) return PAT;
    buildTex();
    try { PAT = { ok: 1 }; if (typeof DOMMatrix === "undefined" || !cx.createPattern(TEX.gravel, "repeat").setTransform) throw 0; }
    catch (e) { PAT = { off: true }; if (Q > 1) Q = 1; }
    return PAT;
  }
  function glow(x, y, r, rgb, a) { if (Q >= 1 && r > 2) GL.push([x, y, r, rgb, a * cx.globalAlpha]); }
  function flushGlow() {
    if (!GL.length) return;
    cx.globalCompositeOperation = "lighter";
    for (var i = 0; i < GL.length; i++) {
      var o = GL[i], gr = cx.createRadialGradient(o[0], o[1], 0, o[0], o[1], o[2]);
      gr.addColorStop(0, "rgba(" + o[3] + "," + o[4] + ")"); gr.addColorStop(1, "rgba(" + o[3] + ",0)");
      cx.fillStyle = gr; cx.fillRect(o[0] - o[2], o[1] - o[2], o[2] * 2, o[2] * 2);
    }
    cx.globalCompositeOperation = "source-over"; GL.length = 0;
  }
  function blob(x, y, rx, ry, a) { // мягкая тень-пятно
    cx.save(); cx.translate(x, y); cx.scale(1, ry / rx);
    var gr = cx.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, "rgba(8,14,32," + a + ")"); gr.addColorStop(0.55, "rgba(8,14,32," + a * 0.62 + ")"); gr.addColorStop(1, "rgba(8,14,32,0)");
    cx.fillStyle = gr; cx.beginPath(); cx.arc(0, 0, rx, 0, 7); cx.fill(); cx.restore();
  }

  /* ================= геометрия ================= */
  function layout() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.width = Math.max(2, Math.floor(cv.clientWidth * dpr)); H = cv.height = Math.max(2, Math.floor(cv.clientHeight * dpr));
    LW = Math.min(W * 0.27, H * 0.2); U = LW * 0.92; HOR = H * 0.36; G0 = H * 0.82; HC = (G0 - HOR) / U;
    TOP = ui && ui.top ? ui.top * dpr : 0;
  }
  function P(x, z, h) { var k = F / (F + z); return [W / 2 + (x - g.camX) * LW * k, HOR + (G0 - HOR) * k - ((h || 0) - g.camY) * U * k]; }
  function PY(z, h) { var k = F / (F + z); return HOR + (G0 - HOR) * k - ((h || 0) - g.camY) * U * k; }
  function quad(a, b, c, d, fill) {
    cx.fillStyle = fill; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.lineTo(c[0], c[1]); cx.lineTo(d[0], d[1]); cx.closePath(); cx.fill();
  }
  function faceX(x, z0, z1, h0, h1, fill) { quad(P(x, z0, h0), P(x, z1, h0), P(x, z1, h1), P(x, z0, h1), fill); }
  function faceZ(z, x0, x1, h0, h1, fill) { quad(P(x0, z, h0), P(x1, z, h0), P(x1, z, h1), P(x0, z, h1), fill); }
  function faceY(h, x0, x1, z0, z1, fill) { quad(P(x0, z0, h), P(x1, z0, h), P(x1, z1, h), P(x0, z1, h), fill); }
  function quadG(a, b, c, d, p0, p1, c0, c1) {
    var gr = cx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]); gr.addColorStop(0, c0); gr.addColorStop(1, c1); quad(a, b, c, d, gr);
  }
  function fvx(x, z0, z1, h0, h1, top, bot) { var a = P(x, z0, h0), b = P(x, z1, h0), c = P(x, z1, h1), d = P(x, z0, h1); quadG(a, b, c, d, [0, (a[1] + b[1]) / 2], [0, (c[1] + d[1]) / 2], bot, top); }
  function fvz(z, x0, x1, h0, h1, top, bot) { var a = P(x0, z, h0), b = P(x1, z, h0), c = P(x1, z, h1), d = P(x0, z, h1); quadG(a, b, c, d, [0, (a[1] + b[1]) / 2], [0, (c[1] + d[1]) / 2], bot, top); }
  function box(x0, x1, z0, z1, h0, h1, top, front, sideL, sideR) {
    var zc = Math.max(z0, NEAR + 0.2); if (z1 <= zc) return;
    var sx = g.camX > x1 ? x1 : g.camX < x0 ? x0 : null;
    if (sx !== null) faceX(sx, zc, z1, h0, h1, sx === x1 ? sideR : sideL);
    if (z0 > NEAR + 0.2) faceZ(z0, x0, x1, h0, h1, front);
    faceY(h1, x0, x1, zc, z1, top);
  }
  function sub(a0, a1, u0, u1) { return [a0 + (a1 - a0) * u0, a0 + (a1 - a0) * u1]; }

  /* ================= фон ================= */
  var CLOUDS = [], SKY = [];
  for (var ci = 0; ci < 7; ci++) CLOUDS.push({ x: hash(ci * 7) , y: 0.05 + hash(ci * 13) * 0.2, s: 0.6 + hash(ci * 5) });
  for (var si = 0; si < 40; si++) SKY.push({ w: 0.04 + hash(si * 3) * 0.06, h: 0.03 + hash(si * 11) * 0.09, c: hash(si * 17) });
  var CLCV = null, CLKEY = "";
  function cloudLayer() { // облака с объёмом рисуем один раз в картинку (бесшовно по ширине) и просто сдвигаем
    var m = Math.ceil(W * 1.5), hh = Math.ceil(HOR), key = m + "x" + hh + "x" + Math.round(TOP) + "x" + Math.round(H);
    if (CLKEY === key && CLCV) return CLCV;
    CLKEY = key; CLCV = document.createElement("canvas"); CLCV.width = m; CLCV.height = hh; var c = CLCV.getContext("2d");
    for (var i = 0; i < CLOUDS.length; i++) {
      var cd = CLOUDS[i], y = cd.y * H + TOP * 0.3, r = 24 * cd.s * dpr;
      for (var rep2 = -1; rep2 <= 1; rep2++) {
        var x = cd.x * m + rep2 * m;
        for (var p = 0; p < 6; p++) {
          var px = x + (p - 2.5) * r * 0.85, py = y + Math.sin(p * 1.9 + i) * r * 0.2, pr = r * (0.75 + 0.55 * hash(i * 9 + p));
          var cg = c.createRadialGradient(px - pr * 0.22, py - pr * 0.38, pr * 0.05, px, py, pr);
          cg.addColorStop(0, "rgba(255,255,255,.96)"); cg.addColorStop(0.5, "rgba(236,243,253,.86)"); cg.addColorStop(0.82, "rgba(176,200,232,.4)"); cg.addColorStop(1, "rgba(176,200,232,0)");
          c.fillStyle = cg; c.beginPath(); c.arc(px, py, pr, 0, 7); c.fill();
        }
      }
    }
    return CLCV;
  }
  function drawSky() {
    var sky = cx.createLinearGradient(0, 0, 0, HOR);
    sky.addColorStop(0, "#0e1642"); sky.addColorStop(0.42, "#26377f"); sky.addColorStop(0.78, "#7a6bbd"); sky.addColorStop(1, "#dbbbea");
    cx.fillStyle = sky; cx.fillRect(0, 0, W, HOR + 2);
    var i, n = Q >= 1 ? 46 : 22;
    for (i = 0; i < n; i++) { // звёзды мерцают
      cx.globalAlpha = clamp(0.35 + 0.65 * Math.sin(g.t * 2.2 + i * 1.7), 0.1, 1) * (1 - hash(i * 5 + 3) * 0.5);
      cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(hash(i * 3 + 1) * W, hash(i * 7 + 2) * HOR * 0.62, (0.6 + hash(i * 11) * 1.3) * dpr, 0, 7); cx.fill();
    }
    cx.globalAlpha = 1;
    var mx = W * 0.78, my = HOR * 0.3, mr = W * 0.05;
    var halo = cx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 5); halo.addColorStop(0, "rgba(255,250,225,.5)"); halo.addColorStop(1, "rgba(255,250,225,0)");
    cx.fillStyle = halo; cx.fillRect(mx - mr * 5, my - mr * 5, mr * 10, mr * 10);
    cx.fillStyle = "#fffbe8"; cx.beginPath(); cx.arc(mx, my, mr, 0, 7); cx.fill();
    cx.fillStyle = "rgba(200,205,225,.35)"; cx.beginPath(); cx.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.28, 0, 7); cx.arc(mx + mr * 0.35, my + mr * 0.3, mr * 0.2, 0, 7); cx.fill();
    var cl = cloudLayer(), shift = g.t * 6 * dpr - g.camX * 8 * dpr, dxc = (((shift % cl.width) + cl.width) % cl.width) - W * 0.25;
    cx.globalAlpha = 0.2; cx.drawImage(cl, dxc, 0); cx.drawImage(cl, dxc - cl.width, 0); cx.globalAlpha = 1;
    // дальний заснеженный лес: два слоя
    for (var layer = 0; layer < 2; layer++) {
      var x0 = -((g.camX * (10 + layer * 16) * dpr) % W), tall = H * (layer ? 0.14 : 0.1);
      var xx = x0 - W * 0.1;
      for (var k = 0; xx < W * 1.1; k++) {
        var b = SKY[(k + layer * 9) % SKY.length], bw = b.w * W * 0.55, bh = tall * (0.7 + b.h * 2.2);
        cx.fillStyle = layer ? "#2b3877" : "#4a559c";
        cx.beginPath(); cx.moveTo(xx - bw * 0.1, HOR + 2); cx.lineTo(xx + bw * 0.5, HOR - bh); cx.lineTo(xx + bw * 1.1, HOR + 2); cx.fill();
        cx.fillStyle = layer ? "rgba(214,226,252,.55)" : "rgba(226,234,255,.45)";
        cx.beginPath(); cx.moveTo(xx + bw * 0.5, HOR - bh); cx.lineTo(xx + bw * 0.25, HOR - bh * 0.62); cx.lineTo(xx + bw * 0.75, HOR - bh * 0.62); cx.fill();
        xx += bw * 0.78;
      }
    }
  }
  var BED = null;
  function bedCtx() { // щебень и бетон рисуем в половинном разрешении и растягиваем: шум не страдает, а заливка в 4 раза дешевле
    var bw = Math.max(2, Math.ceil(W * 0.5)), bh = Math.max(2, Math.ceil((H - HOR) * 0.5));
    if (!BED || BED.cv.width !== bw || BED.cv.height !== bh) {
      var c = document.createElement("canvas"); c.width = bw; c.height = bh; var x = c.getContext("2d");
      BED = { cv: c, cx: x, gravel: x.createPattern(TEX.gravel, "repeat"), conc: x.createPattern(TEX.conc, "repeat") };
    }
    return BED;
  }
  function drawBed() { // перспективная фактура по строкам экрана
    var pt = patterns(); if (pt.off || Q < 1) return;
    var B = bedCtx(), bx = B.cx;
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, B.cv.width, B.cv.height); bx.setTransform(0.5, 0, 0, 0.5, 0, -0.5 * HOR);
    var camH = (HC + g.camY) * U, qs = Q >= 2 ? 1 : 1.6, y0 = Math.ceil(HOR) + 1, y, k, ym, z, al, a, d, v, e, f, stp;
    for (y = y0; y < H; y += stp) {
      k = (y + 4 * dpr - HOR) / camH; stp = Math.max(3, Math.round((2.6 + 8 * clamp(k, 0, 1.6)) * dpr * qs)); // у горизонта шаг мельче, у камеры крупнее
      ym = y + stp * 0.5; k = (ym - HOR) / camH; if (k < 0.2) { stp = Math.max(stp, 6); continue; }
      z = F / k - F; al = clamp((k - 0.2) / 0.3, 0, 1);
      a = LW * k / TPU; d = -(k * k * camH) / (TPU * F); v = (((z + g.z) * TPU) % 256 + 256) % 256; e = W / 2 - g.camX * LW * k; f = ym - d * v;
      var m = new DOMMatrix([a, 0, 0, d, e, f]);
      var xl = W / 2 + (-2.6 - g.camX) * LW * k, xa = W / 2 + (-1.62 - g.camX) * LW * k, xb = W / 2 + (1.62 - g.camX) * LW * k, xr = W / 2 + (2.6 - g.camX) * LW * k;
      bx.globalAlpha = al;
      B.conc.setTransform(m); bx.fillStyle = B.conc; bx.fillRect(xl, y, xa - xl, stp + 1); bx.fillRect(xb, y, xr - xb, stp + 1);
      B.gravel.setTransform(m); bx.fillStyle = B.gravel; bx.fillRect(xa, y, xb - xa, stp + 1);
    }
    bx.globalAlpha = 1;
    cx.drawImage(B.cv, 0, HOR, W, H - HOR);
  }
  function drawGround() {
    var gr = cx.createLinearGradient(0, HOR, 0, H);
    gr.addColorStop(0, "#d9cbea"); gr.addColorStop(0.15, "#b7bfd8"); gr.addColorStop(1, "#7c869f");
    cx.fillStyle = gr; cx.fillRect(0, HOR, W, H - HOR);
    var zb0 = Q >= 1 && PAT && !PAT.off ? 6 : NEAR;
    faceY(0, -2.6, 2.6, zb0, ZMAX, "#c6d0e4");
    var bed = cx.createLinearGradient(0, HOR, 0, H); bed.addColorStop(0, "#a3a9bd"); bed.addColorStop(1, "#6f768c");
    faceY(0, -1.62, 1.62, zb0, ZMAX, bed);
    drawBed();
    faceY(0.002, 1.62, 1.72, NEAR, ZMAX, "#e0c94c"); faceY(0.002, -1.72, -1.62, NEAR, ZMAX, "#e0c94c");
    // шпалы: тень в щебне, верх, торец
    var sp = 1.35, z0 = -((g.z) % sp), l, z, k;
    for (l = -1; l <= 1; l++) {
      for (z = z0 - sp; z < 56; z += sp) {
        if (z < NEAR) continue;
        k = clamp((56 - z) / 16, 0, 1); cx.globalAlpha = k;
        if (z < 24) faceY(0, l - 0.52, l + 0.52, z - 0.04, z + 0.32, "rgba(0,0,0,.24)");
        faceY(0.07, l - 0.46, l + 0.46, z, z + 0.24, "#6d5645");
        faceZ(z, l - 0.46, l + 0.46, 0, 0.07, "#2a2018");
      }
    }
    cx.globalAlpha = 1;
    // рельсы: тень, грани (по стороне камеры), головка, блик
    for (l = -1; l <= 1; l++) for (var sd = -1; sd <= 1; sd += 2) {
      var rx = l + sd * 0.3, vis = g.camX > rx ? rx + 0.04 : rx - 0.04, litF = vis > rx;
      faceY(0, rx - 0.15, rx + 0.03, NEAR, ZMAX, "rgba(0,0,0,.27)");
      faceX(vis, NEAR, ZMAX, 0, 0.11, litF ? "#a9b1bd" : "#555c67");
      faceY(0.11, rx - 0.045, rx + 0.045, NEAR, ZMAX, "#dde2ea");
      faceY(0.112, rx + 0.004, rx + 0.03, NEAR, ZMAX, "rgba(255,255,255,.9)");
    }
    // дома справа отбрасывают тень на пути (солнце справа-впереди)
    var zs = [NEAR + 0.2, 2, 8, 20, 45, ZMAX];
    for (var bi = 0; bi < zs.length - 1; bi++) {
      var zm = (zs[bi] + zs[bi + 1]) / 2, pa = P(0.1, zm, 0), pb = P(2.6, zm, 0), sg = cx.createLinearGradient(pa[0], 0, pb[0], 0);
      sg.addColorStop(0, "rgba(10,20,48,0)"); sg.addColorStop(1, "rgba(10,20,48,.34)");
      quad(P(0.1, zs[bi], 0), P(2.6, zs[bi], 0), P(2.6, zs[bi + 1], 0), P(0.1, zs[bi + 1], 0), sg);
    }
  }
  function shadowHull(x0, x1, z0, z1, h, a) {
    var lo = NEAR + 0.2;
    function S(x, z) { return P(x, clamp(z, lo, ZMAX), 0); }
    function hull(gw, al, hs) {
      var sx = SUN.dx * h * hs, sz = SUN.dz * h * hs, X0 = x0 - gw, X1 = x1 + gw, Z0 = z0 - gw, Z1 = z1 + gw;
      var q = [S(X0 + sx, Z1 + sz), S(X0 + sx, Z0 + sz), S(X1 + sx, Z0 + sz), S(X1, Z0), S(X1, Z1), S(X0, Z1)];
      cx.fillStyle = "rgba(8,16,38," + al + ")"; cx.beginPath(); cx.moveTo(q[0][0], q[0][1]);
      for (var i = 1; i < q.length; i++) cx.lineTo(q[i][0], q[i][1]);
      cx.closePath(); cx.fill();
    }
    hull(0.2, a * 0.45, 1.08); hull(0, a, 1);
  }
  function drawShadows() { // тени от поездов и препятствий падают на путь влево-к камере
    if (Q < 1) return;
    var its = g.items;
    for (var i = 0; i < its.length; i++) {
      var it = its[i], h, hw, len;
      if (it.k === "train") { h = TH; hw = 0.46; len = it.len; }
      else if (it.k === "barrier") { h = 0.7; hw = 0.42; len = 0.7; }
      else if (it.k === "bar") { h = 3.4; hw = 0.46; len = 0.6; }
      else if (it.k === "ramp") { h = 1.0; hw = 0.44; len = it.len; }
      else continue;
      var za = it.z - g.z, zb = za + len, xc = it.lane - 1;
      if (zb < NEAR + 0.3 || za > ZMAX * 0.8) continue;
      shadowHull(xc - hw, xc + hw, za, zb, h, it.k === "bar" ? 0.15 : 0.27);
      if (it.k === "train") { // тёмная кромка у борта (затенение окружения)
        faceY(0.001, xc - hw - 0.2, xc - hw, Math.max(za, NEAR + 0.2), zb, "rgba(0,0,0,.18)"); faceY(0.001, xc + hw, xc + hw + 0.2, Math.max(za, NEAR + 0.2), zb, "rgba(0,0,0,.18)");
      }
    }
  }

  var WALLS = ["#dfe6f2", "#cfd9ea", "#e8dfe6", "#d3e0e8"], PAINT = ["#ff3d4f", "#ffd23f", "#2ee6a6", "#3d8bff", "#ff7a2f", "#ff7ad0", "#ffffff"];


  /* ---------- ёлки: рисуем один раз в картинки, дальше только масштабируем ---------- */
  var TREES = null;
  function mkTree(kind) {
    var w = 220, h = 400, c = document.createElement("canvas"); c.width = w; c.height = h;
    var t = c.getContext("2d"), m = w / 2, tiers = kind === 2 ? 6 : 5, trunk = h * 0.07, i, j;
    t.fillStyle = "#4a2f1e"; t.fillRect(m - w * 0.05, h - trunk, w * 0.1, trunk);
    var step = (h - trunk * 0.6 - h * 0.06) / (tiers + 0.7), LIGHT = ["#ff4d5a", "#ffd23f", "#4db4ff", "#ff8ad8", "#7dffb0"];
    for (i = 0; i < tiers; i++) {
      var yb = h - trunk * 0.7 - i * step, yt = yb - step * 1.75, hw = w * 0.47 * (1 - i / tiers * 0.78);
      var gg = t.createLinearGradient(0, yt, 0, yb);
      if (kind === 1) { gg.addColorStop(0, "#e8f1ff"); gg.addColorStop(0.55, "#9bb7c9"); gg.addColorStop(1, "#2f6a52"); }
      else { gg.addColorStop(0, "#2a8a58"); gg.addColorStop(1, "#0c3b26"); }
      t.fillStyle = gg; t.beginPath(); t.moveTo(m, yt); t.lineTo(m + hw, yb);
      for (j = 1; j <= 5; j++) t.quadraticCurveTo(m + hw - (j - 0.5) * hw * 0.4, yb + step * 0.22, m + hw - j * hw * 0.4, yb);
      t.closePath(); t.fill();
      // снег: шапка и «бахрома» вдоль нижнего края
      t.fillStyle = "rgba(246,250,255,.95)"; t.beginPath(); t.moveTo(m, yt); t.lineTo(m + hw * 0.34, yt + (yb - yt) * 0.34); t.quadraticCurveTo(m, yt + (yb - yt) * 0.46, m - hw * 0.34, yt + (yb - yt) * 0.34); t.closePath(); t.fill();
      t.beginPath(); t.moveTo(m - hw, yb);
      for (j = 0; j < 5; j++) t.quadraticCurveTo(m - hw + (j + 0.5) * hw * 0.4, yb - step * 0.34, m - hw + (j + 1) * hw * 0.4, yb);
      t.lineTo(m + hw * 0.2, yb - step * 0.14); for (j = 0; j < 4; j++) t.quadraticCurveTo(m + hw * 0.2 - (j + 0.5) * hw * 0.25, yb - step * 0.04, m + hw * 0.2 - (j + 1) * hw * 0.25, yb - step * 0.14);
      t.fillStyle = "rgba(240,246,255," + (kind === 1 ? 0.95 : 0.85) + ")"; t.fill();
      // гирлянда
      if (kind !== 1) {
        var gy = yb - step * 0.5, gs = (kind === 2 ? 11 : 8);
        t.strokeStyle = "rgba(255,225,140,.8)"; t.lineWidth = 1.6; t.beginPath(); t.moveTo(m - hw * 0.62, gy - step * 0.1); t.quadraticCurveTo(m, gy + step * 0.5, m + hw * 0.62, gy - step * 0.1); t.stroke();
        for (j = 0; j < gs; j++) {
          var u = (j + 0.5) / gs, bx = m - hw * 0.62 + u * hw * 1.24, by = gy - step * 0.1 + 4 * u * (1 - u) * step * 0.3 + step * 0.1, col = LIGHT[(i * 3 + j) % LIGHT.length];
          var rg = t.createRadialGradient(bx, by, 0, bx, by, 8); rg.addColorStop(0, col); rg.addColorStop(0.35, col); rg.addColorStop(1, "rgba(255,255,255,0)");
          t.fillStyle = rg; t.beginPath(); t.arc(bx, by, 8, 0, 7); t.fill();
          t.fillStyle = "#fff"; t.beginPath(); t.arc(bx - 1, by - 1, 1.6, 0, 7); t.fill();
        }
      }
      if (kind === 2) for (j = 0; j < 3; j++) { // шары на краях ярусов
        var bxx = m + (j - 1) * hw * 0.62, byy = yb - step * 0.1 + (j === 1 ? step * 0.05 : 0), cl = LIGHT[(i + j * 2) % LIGHT.length];
        var bg2 = t.createRadialGradient(bxx - 3, byy - 3, 1, bxx, byy, 8); bg2.addColorStop(0, "#fff"); bg2.addColorStop(0.3, cl); bg2.addColorStop(1, "rgba(0,0,0,.45)");
        t.fillStyle = bg2; t.beginPath(); t.arc(bxx, byy, 7.5, 0, 7); t.fill();
      }
    }
    if (kind === 2) { // звезда на макушке
      var sx = m, sy = h * 0.055, R = 17, r2 = 7;
      var sg = t.createRadialGradient(sx, sy, 2, sx, sy, 34); sg.addColorStop(0, "rgba(255,235,140,.9)"); sg.addColorStop(1, "rgba(255,235,140,0)"); t.fillStyle = sg; t.beginPath(); t.arc(sx, sy, 34, 0, 7); t.fill();
      t.fillStyle = "#ffd84a"; t.beginPath();
      for (j = 0; j < 10; j++) { var rr = j % 2 ? r2 : R, an = -Math.PI / 2 + j * Math.PI / 5; t.lineTo(sx + Math.cos(an) * rr, sy + Math.sin(an) * rr); }
      t.closePath(); t.fill();
    }
    return c;
  }
  function ensureTrees() { if (!TREES) TREES = [mkTree(0), mkTree(1), mkTree(2)]; }
  function drawSeg(i, zA, zB, fadeK) {
    ensureTrees();
    for (var side = -1; side <= 1; side += 2) {
      var sd = hash(i * 2 + (side > 0 ? 1 : 0) + 77), xW = side * 2.6, xB = side * 3.6, zc = Math.max(zA, NEAR), lit = side < 0;
      cx.globalAlpha = fadeK;
      // за стеной стоят ёлки: большие нарядные, обычные с огоньками и заснеженные
      if (Q >= 0 && TREES) {
        var nt = 2, tz = [];
        for (var ti = 0; ti < nt; ti++) tz.push(ti);
        for (ti = 0; ti < nt; ti++) {
          var hr = hash(i * 17 + side * 5 + ti * 29), kind = hr < 0.45 ? 0 : hr < 0.78 ? 1 : 2, tzz = zA + (zB - zA) * (ti + 0.2 + hash(i * 7 + ti + side) * 0.5) / nt;
          if (tzz < NEAR + 0.6) continue;
          var tx = side * (4.2 + hash(i * 13 + ti * 3 + side) * 3.2), th = kind === 2 ? 8 + hash(i + ti) * 3 : 5 + hash(i * 3 + ti) * 3.6;
          var tp = P(tx, tzz, 0), tk = F / (F + tzz), hp = th * U * tk, wp = hp * 0.55;
          if (tp[0] + wp < 0 || tp[0] - wp > W) continue;
          cx.drawImage(TREES[kind], tp[0] - wp / 2, tp[1] - hp, wp, hp);
          if (kind !== 1 && Q >= 1 && tzz < 60) { var gp = 0.1 + 0.07 * Math.sin(g.t * 4 + i + ti * 2); glow(tp[0], tp[1] - hp * 0.45, wp * 0.26, kind === 2 ? "255,190,110" : "140,200,255", gp); }
          if (kind === 2) { var tp2 = tp[1] - hp; glow(tp[0], tp2 + hp * 0.02, wp * 0.18, "255,235,140", 0.5 + 0.3 * Math.sin(g.t * 3 + i)); }
        }
      }
      // стена вдоль платформы
      if (sd < 0.78) {
        var wc = WALLS[Math.floor(sd * 50) % WALLS.length], wh = 2.0;
        fvx(xW, zc, zB, 0, wh, lit ? shade(wc, 0.16) : shade(wc, -0.18), lit ? shade(wc, -0.14) : shade(wc, -0.4));
        faceX(xW, zc, zB, wh - 0.15, wh, lit ? shade(wc, 0.2) : shade(wc, -0.3));
        faceY(wh, side * 2.55, side * 2.9, zc, zB, "#fbfdff"); faceX(xW, zc, zB, wh - 0.22, wh, "#f4f8ff");
        for (var sj = 0; sj < 2; sj++) { var zl = zA + sj * 3; if (zl > NEAR) faceX(xW, zl, zl + 0.04, 0, wh - 0.15, "rgba(0,0,0,.2)"); }
        if (sd < 0.5 && zA > 0 && zA < 60) { // граффити
          var n = 2 + Math.floor(hash(i * 5 + side) * 3);
          for (var q = 0; q < n; q++) {
            var u0 = hash(i * 19 + q * 3 + side) * 0.7, w = 0.14 + hash(i * 23 + q) * 0.22, v0 = 0.12 + hash(i * 29 + q) * 0.45, hh = 0.2 + hash(i * 37 + q) * 0.3;
            var col = PAINT[Math.floor(hash(i * 41 + q * 5) * PAINT.length)], zs2 = sub(zA, zB, u0, Math.min(1, u0 + w)), hs = sub(0, wh, v0, Math.min(0.95, v0 + hh));
            if (q % 2) { var a = P(xW, zs2[0], hs[0]), b = P(xW, zs2[1], hs[0] + (hs[1] - hs[0]) * 0.3), c3 = P(xW, zs2[1], hs[1]), d = P(xW, zs2[0], hs[1] - (hs[1] - hs[0]) * 0.2); quad(a, b, c3, d, col); }
            else { var pc = P(xW, (zs2[0] + zs2[1]) / 2, (hs[0] + hs[1]) / 2), pr = P(xW, zs2[1], (hs[0] + hs[1]) / 2); cx.fillStyle = col; cx.beginPath(); cx.ellipse(pc[0], pc[1], Math.abs(pr[0] - pc[0]) + 1, (P(xW, zs2[0], hs[1])[1] - P(xW, zs2[0], hs[0])[1]) * -0.5 + 1, 0, 0, 7); cx.fill(); }
          }
        }
      } else { // забор с кустами
        var fc = "rgba(60,70,80,.9)";
        faceX(xW, zc, zB, 0, 1.3, "rgba(120,140,160,.35)");
        for (var pz = 0; pz < 4; pz++) { var zz = lerp(zA, zB, pz / 4); if (zz > NEAR) faceX(xW, zz, zz + 0.12, 0, 1.4, fc); }
        faceX(xW, zc, zB, 1.3, 1.4, fc);
        for (var bz = 0; bz < 2; bz++) {
          var zb = lerp(zA, zB, bz / 2 + 0.2);
          if (zb > NEAR) {
            var bp = P(xW - side * 0.3, zb, 0.5), br = P(xW, zb + 1.4, 0)[0] - P(xW, zb, 0)[0], brr = Math.abs(br) * 0.8 + 2;
            var bg = cx.createRadialGradient(bp[0] - brr * 0.3, bp[1] - brr * 0.4, brr * 0.1, bp[0], bp[1], brr * 1.1); bg.addColorStop(0, "#ffffff"); bg.addColorStop(0.6, "#d3e0f5"); bg.addColorStop(1, "#8fa6cf");
            cx.fillStyle = bg; cx.beginPath(); cx.ellipse(bp[0], bp[1], brr, Math.abs(br) * 0.55 + 2, 0, 0, 7); cx.fill();
          }
        }
      }
      // фонарь
      if (i % 3 === 0 && zA > NEAR) {
        faceX(side * 2.2, zA, zA + 0.1, 0, 3.4, "#555c66");
        var lp = P(side * 2.2, zA, 3.45), lq = P(side * 2.2 - side * 0.4, zA, 3.45);
        cx.strokeStyle = "#555c66"; cx.lineWidth = Math.max(1, 0.1 * LW * F / (F + zA)); cx.beginPath(); cx.moveTo(lp[0], lp[1]); cx.lineTo(lq[0], lq[1]); cx.stroke();
        if (zA > 3) glow(lq[0], lq[1], LW * 0.2 * F / (F + zA), "255,240,190", 0.32);
      }
      cx.globalAlpha = 1;
    }
  }

  function drawBridge(zA, fadeK) {
    if (zA <= -1) return; // над головой не рисуем: иначе перекрывает пол-экрана
    cx.globalAlpha = fadeK * clamp((zA + 1) / 3, 0, 1);
    faceX(-2.35, zA, zA + 0.5, 0, 4.6, "#4d5560"); faceX(2.35, zA, zA + 0.5, 0, 4.6, "#4d5560");
    faceY(4.4, -2.5, 2.5, zA, zA + 0.5, "#3b424c"); faceZ(zA, -2.5, 2.5, 4.4, 4.9, "#5d6672");
    faceZ(zA, -2.2, 2.2, 4.0, 4.4, "#e8c200");
    cx.globalAlpha = 1;
  }

  /* ================= объекты ================= */
  function drawCoin(it, rel) {
    var p = P(it.lane - 1, rel, it.y), k = F / (F + rel), r = LW * 0.2 * k, sq = Math.abs(Math.cos(g.t * 6 + it.z * 2));
    glow(p[0], p[1], r * 2.1, "255,196,60", 0.14);
    if (it.y > 0.3) { var sp = P(it.lane - 1, rel, 0); cx.fillStyle = "rgba(0,0,0,.18)"; cx.beginPath(); cx.ellipse(sp[0], sp[1], r * 0.8, r * 0.25, 0, 0, 7); cx.fill(); }
    cx.fillStyle = "#b8860b"; cx.beginPath(); cx.ellipse(p[0], p[1], Math.max(1.5, r * sq) + r * 0.08, r + r * 0.08, 0, 0, 7); cx.fill();
    var gr = cx.createLinearGradient(p[0] - r, p[1] - r, p[0] + r, p[1] + r); gr.addColorStop(0, "#fff0a0"); gr.addColorStop(1, "#ffb300");
    cx.fillStyle = gr; cx.beginPath(); cx.ellipse(p[0], p[1], Math.max(1.5, r * sq), r, 0, 0, 7); cx.fill();
    if (sq > 0.5) { cx.strokeStyle = "rgba(184,134,11,.8)"; cx.lineWidth = r * 0.12; cx.beginPath(); cx.ellipse(p[0], p[1], Math.max(1, r * sq * 0.6), r * 0.6, 0, 0, 7); cx.stroke(); }
    cx.fillStyle = "rgba(255,255,255,.75)"; cx.beginPath(); cx.ellipse(p[0] - r * sq * 0.35, p[1] - r * 0.4, Math.max(1, r * sq * 0.18), r * 0.14, -0.5, 0, 7); cx.fill();
  }
  var PU = { jet: ["#ff5a2a", "🚀"], mag: ["#e5322d", "🧲"], sneak: ["#2f9bff", "👟"], x2: ["#a64dff", "x2"] };
  function drawPu(it, rel) {
    var bob = Math.sin(g.t * 4) * 0.12, p = P(it.lane - 1, rel, it.y + bob), k = F / (F + rel), r = LW * 0.34 * k, def = PU[it.t];
    var gl = cx.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 2); gl.addColorStop(0, def[0] + "cc"); gl.addColorStop(1, def[0] + "00");
    cx.fillStyle = gl; cx.beginPath(); cx.arc(p[0], p[1], r * 2, 0, 7); cx.fill();
    cx.fillStyle = def[0]; cx.strokeStyle = "#fff"; cx.lineWidth = r * 0.14; cx.beginPath(); cx.arc(p[0], p[1], r, 0, 7); cx.fill(); cx.stroke();
    cx.fillStyle = "#fff"; cx.textAlign = "center"; cx.textBaseline = "middle"; cx.font = "900 " + r * 1.05 + "px sans-serif"; cx.fillText(def[1], p[0], p[1] + r * 0.05);
  }
  function drawBarrier(it, z0) {
    var x0 = it.lane - 1 - 0.42, x1 = it.lane - 1 + 0.42, z1 = z0 + 0.7, zc = Math.max(z0, NEAR + 0.2), hb = 0.7;
    var legs = P(0, 0, 0); // стойки
    faceZ(zc, x0 + 0.03, x0 + 0.12, 0, hb - 0.1, "#6b7280"); faceZ(zc, x1 - 0.12, x1 - 0.03, 0, hb - 0.1, "#6b7280");
    var sxb = g.camX > x1 ? x1 : x0;
    fvx(sxb, zc, z1, 0.25, hb, sxb === x1 ? "#e23a44" : "#8a1a26", sxb === x1 ? "#b8222c" : "#4f0e16");
    faceY(hb, x0, x1, zc, z1, "#ffffff");
    fvz(zc, x0, x1, 0.25, hb, "#ffffff", "#c9d1db");
    var n = 5, w = (x1 - x0) / n;
    for (var i = 0; i < n; i += 2) faceZ(zc, x0 + i * w, x0 + (i + 1) * w, 0.25, hb, "#e11d2e");
    faceZ(zc, x0, x1, hb - 0.06, hb, "#fff");
  }
  function drawBar(it, z0) {
    var x0 = it.lane - 1 - 0.46, x1 = it.lane - 1 + 0.46, z1 = z0 + 0.6, zc = Math.max(z0, NEAR + 0.2), H0 = 1.05, H1 = 3.4;
    faceZ(zc, x0, x0 + 0.14, 0, H1, "#59606b"); faceZ(zc, x1 - 0.14, x1, 0, H1, "#59606b");
    var sx = g.camX > x1 ? x1 : g.camX < x0 ? x0 : null;
    if (sx !== null) fvx(sx, zc, z1, H0, H1, sx === x1 ? "#5c6573" : "#2a303b", sx === x1 ? "#3b4352" : "#14181f");
    faceY(H1, x0, x1, zc, z1, "#cfd5de");
    fvz(zc, x0, x1, H0, H1, "#566074", "#2a303b");
    faceZ(zc, x0 + 0.1, x1 - 0.1, 2.9, 3.3, "#facc15");
    var n = 6, w = (x1 - x0) / n;
    for (var i = 0; i < n; i += 2) faceZ(zc, x0 + i * w, x0 + (i + 1) * w, H0, H0 + 0.5, "#e11d2e");
    for (i = 1; i < n; i += 2) faceZ(zc, x0 + i * w, x0 + (i + 1) * w, H0, H0 + 0.5, "#f8fafc");
    faceZ(zc, x0 + 0.2, x1 - 0.2, 1.85, 2.65, "#e11d2e"); faceZ(zc, x0 + 0.3, x1 - 0.3, 2.2, 2.3, "#fff");
  }
  function drawRamp(it, z0) {
    var x0 = it.lane - 1 - 0.44, x1 = it.lane - 1 + 0.44, z1 = z0 + it.len, zc = Math.max(z0, NEAR + 0.2), hh = (zc - z0) / it.len * TH;
    var sx = g.camX > x1 ? x1 : g.camX < x0 ? x0 : null;
    if (sx !== null) { cx.fillStyle = "#6b7280"; cx.beginPath(); var a = P(sx, zc, 0), b = P(sx, z1, 0), c = P(sx, z1, TH), d = P(sx, zc, hh); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.lineTo(c[0], c[1]); cx.lineTo(d[0], d[1]); cx.fill(); }
    quad(P(x0, zc, hh), P(x1, zc, hh), P(x1, z1, TH), P(x0, z1, TH), "#a9afb8");
    for (var i = 0; i < 6; i++) { var u0 = i / 6, u1 = u0 + 0.07, za = lerp(z0, z1, u0), zb = lerp(z0, z1, u1); if (zb < zc) continue; za = Math.max(za, zc); quad(P(x0, za, u0 * TH), P(x1, za, u0 * TH), P(x1, zb, u1 * TH), P(x0, zb, u1 * TH), i % 2 ? "#facc15" : "#2b2f38"); }
    quad(P(x0, zc, hh), P(x0 + 0.06, zc, hh), P(x0 + 0.06, z1, TH), P(x0, z1, TH), "#facc15"); quad(P(x1 - 0.06, zc, hh), P(x1, zc, hh), P(x1, z1, TH), P(x1 - 0.06, z1, TH), "#facc15");
  }
  function drawTrain(it, z0) {
    var x0 = it.lane - 1 - 0.46, x1 = it.lane - 1 + 0.46, z1 = z0 + it.len, zc = Math.max(z0, NEAR + 0.2);
    if (z1 < NEAR + 0.2) return;
    var col = it.col, sx = g.camX > x1 ? x1 : g.camX < x0 ? x0 : null, i, lit = sx === x1;
    if (sx !== null) {
      fvx(sx, zc, z1, 0.4, TH, lit ? shade(col.body, 0.3) : shade(col.body, -0.02), lit ? shade(col.body, -0.04) : shade(col.body, -0.38)); // кузов: отражает небо сверху, землю снизу
      fvx(sx, zc, z1, 0, 0.42, lit ? "#2d3038" : "#16181d", lit ? "#14161a" : "#0a0b0e");                                                     // юбка
      fvx(sx, zc, z1, 0.62, 0.8, lit ? shade(col.dark, 0.1) : shade(col.dark, -0.25), lit ? shade(col.dark, -0.1) : shade(col.dark, -0.35)); // ливрея
      if (lit) faceX(sx, zc, z1, 0.8, 0.83, "rgba(255,255,255,.4)");
      faceX(sx, zc, z1, TH - 0.2, TH, lit ? shade(col.light, -0.04) : shade(col.dark, -0.1));                                                  // скругление крыши
      for (var zz = it.z - g.z + 1.2; zz < z1 - 2.2; zz += 7) { // тележки с колёсами
        var b0 = Math.max(zz, zc); if (zz + 2.0 <= zc) continue;
        faceX(sx, b0, zz + 2.0, 0.05, 0.46, "#0e1014"); if (zz + 0.65 > zc) faceX(sx, Math.max(zz + 0.25, zc), zz + 0.65, 0.1, 0.38, "#2c3038"); if (zz + 1.75 > zc) faceX(sx, Math.max(zz + 1.35, zc), zz + 1.75, 0.1, 0.38, "#2c3038");
      }
      for (zz = it.z - g.z + 0.5; zz < z1 - 1.4; zz += 2.6) {
        var za = Math.max(zz, zc), zb = zz + 1.6; if (zb <= zc) continue;
        faceX(sx, za - 0.05, zb + 0.05, 1.0, 1.8, "#14171c");
        fvx(sx, za, zb, 1.05, 1.75, lit ? "#93c4f0" : "#4d6d92", lit ? "#142033" : "#0a111b");
        if (zz >= zc) quad(P(sx, zz + 0.35, 1.75), P(sx, zz + 0.8, 1.75), P(sx, zz + 0.45, 1.06), P(sx, zz + 0.0, 1.06), lit ? "rgba(255,255,255,.26)" : "rgba(255,255,255,.1)");
        faceX(sx, zz + 1.75 > zc ? zz + 1.75 : zc, zz + 1.83, 0.45, 1.85, lit ? shade(col.dark, -0.1) : shade(col.dark, -0.4));
      }
    }
    var rA = P(x0, zc, TH), rB = P(x1, zc, TH), rC = P(x1, z1, TH), rD = P(x0, z1, TH);
    quadG(rA, rB, rC, rD, rA, rB, shade(col.light, -0.14), shade(col.light, 0.1));
    faceY(TH + 0.005, x0 + 0.28, x1 - 0.28, zc, z1, shade(col.light, -0.2));
    faceY(TH + 0.006, x1 - 0.07, x1, zc, z1, "rgba(255,255,255,.45)");
    for (i = 0; i + 2 < it.len; i += 3) { // оборудование на крыше (кондиционеры)
      var vz = z0 + i + 1; if (vz > zc) { box(x0 + 0.28, x1 - 0.28, vz, vz + 0.9, TH, TH + 0.2, "#aab1bb", "#6e757f", "#5a616b", "#bcc3cc"); faceY(TH + 0.21, x0 + 0.38, x1 - 0.38, vz + 0.1, vz + 0.8, "rgba(0,0,0,.28)"); }
    }
    if (z0 > NEAR + 0.2) { // торец с кабиной
      fvz(z0, x0, x1, 0.35, TH, shade(col.body, 0.14), shade(col.body, -0.2));
      fvz(z0, x0, x1, 0, 0.4, "#23262c", "#0e1013");
      faceZ(z0, x0, x1, 0.42, 0.56, col.dark);
      faceZ(z0, x0 + 0.08, x1 - 0.08, 1.05, 1.85, "#10141b");
      fvz(z0, x0 + 0.1, x1 - 0.1, 1.1, 1.82, "#86b9ea", "#0f1826");
      quad(P(x0 + 0.2, z0, 1.8), P(x0 + 0.46, z0, 1.8), P(x0 + 0.26, z0, 1.12), P(x0 + 0.1, z0, 1.12), "rgba(255,255,255,.26)");
      faceZ(z0, x0 + 0.07, x0 + 0.2, 0.62, 0.86, "#fff7c2"); faceZ(z0, x1 - 0.2, x1 - 0.07, 0.62, 0.86, "#fff7c2");
      var gk = F / (F + z0), glr = LW * (it.vz ? 1.3 : 0.5) * gk, gl1 = P(x0 + 0.135, z0, 0.74), gl2 = P(x1 - 0.135, z0, 0.74);
      glow(gl1[0], gl1[1], glr, "255,244,190", it.vz ? 0.85 : 0.45); glow(gl2[0], gl2[1], glr, "255,244,190", it.vz ? 0.85 : 0.45);
      faceZ(z0, x0 + 0.38, x1 - 0.38, 0.62, 0.78, "#e8e8e8"); faceZ(z0, x0 + 0.4, x1 - 0.4, 0.18, 0.3, "#3a3f48");
    }
  }

  /* ================= персонажи ================= */
  // o: ph — фаза бега, air, tuck (угол кувырка), lean, view ('back'|'front'), jet, stumble, t, alpha
  function faceFront(c, s, x, y, r) {
    c.lineCap = "round";
    if (s.mood === "angry") { // строгое лицо: прищур, сведённые брови, опущенные уголки рта, впалые щёки
      c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x - r * 0.38, y + r * 0.13, r * 0.2, r * 0.12, 0, 0, 7); c.ellipse(x + r * 0.38, y + r * 0.13, r * 0.2, r * 0.12, 0, 0, 7); c.fill();
      c.fillStyle = "#1a0f0a"; c.beginPath(); c.arc(x - r * 0.35, y + r * 0.14, r * 0.095, 0, 7); c.arc(x + r * 0.35, y + r * 0.14, r * 0.095, 0, 7); c.fill();
      c.strokeStyle = "#2a1a12"; c.lineWidth = r * 0.15; c.beginPath(); c.moveTo(x - r * 0.7, y - r * 0.2); c.lineTo(x - r * 0.12, y + r * 0.01); c.moveTo(x + r * 0.7, y - r * 0.2); c.lineTo(x + r * 0.12, y + r * 0.01); c.stroke();
      c.strokeStyle = "rgba(110,60,45,.55)"; c.lineWidth = r * 0.05; c.beginPath(); c.moveTo(x - r * 0.06, y - r * 0.12); c.lineTo(x - r * 0.06, y + r * 0.04); c.moveTo(x + r * 0.06, y - r * 0.12); c.lineTo(x + r * 0.06, y + r * 0.04);
      c.moveTo(x - r * 0.62, y + r * 0.42); c.lineTo(x - r * 0.46, y + r * 0.7); c.moveTo(x + r * 0.62, y + r * 0.42); c.lineTo(x + r * 0.46, y + r * 0.7); c.stroke();
      c.strokeStyle = "#7a2418"; c.lineWidth = r * 0.1; c.beginPath(); c.arc(x, y + r * 0.82, r * 0.3, Math.PI + 0.35, Math.PI * 2 - 0.35); c.stroke();
    } else if (s.mood === "kind") { // добрая улыбка, мягкие брови, румянец
      c.fillStyle = "rgba(240,120,120,.3)"; c.beginPath(); c.arc(x - r * 0.62, y + r * 0.4, r * 0.22, 0, 7); c.arc(x + r * 0.62, y + r * 0.4, r * 0.22, 0, 7); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x - r * 0.38, y + r * 0.1, r * 0.2, r * 0.23, 0, 0, 7); c.ellipse(x + r * 0.38, y + r * 0.1, r * 0.2, r * 0.23, 0, 0, 7); c.fill();
      c.fillStyle = "#3a2214"; c.beginPath(); c.arc(x - r * 0.37, y + r * 0.12, r * 0.12, 0, 7); c.arc(x + r * 0.37, y + r * 0.12, r * 0.12, 0, 7); c.fill();
      c.strokeStyle = "#4a2e20"; c.lineWidth = r * 0.07; c.beginPath(); c.arc(x - r * 0.38, y - r * 0.02, r * 0.28, Math.PI + 0.5, Math.PI * 2 - 0.5); c.arc(x + r * 0.38, y - r * 0.02, r * 0.28, Math.PI + 0.5, Math.PI * 2 - 0.5); c.stroke();
      c.strokeStyle = "#b0502c"; c.lineWidth = r * 0.1; c.beginPath(); c.arc(x, y + r * 0.3, r * 0.42, 0.2, Math.PI - 0.2); c.stroke();
    } else {
      c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x - r * 0.38, y + r * 0.1, r * 0.2, r * 0.24, 0, 0, 7); c.ellipse(x + r * 0.38, y + r * 0.1, r * 0.2, r * 0.24, 0, 0, 7); c.fill();
      c.fillStyle = "#23160c"; c.beginPath(); c.arc(x - r * 0.36, y + r * 0.12, r * 0.12, 0, 7); c.arc(x + r * 0.4, y + r * 0.12, r * 0.12, 0, 7); c.fill();
      c.strokeStyle = "#a0471d"; c.lineWidth = r * 0.1; c.beginPath(); c.arc(x, y + r * 0.35, r * 0.34, 0.25, Math.PI - 0.25); c.stroke();
    }
  }
  function head(c, s, x, y, r, view, o) {
    var im = photo(s.id);
    if (im) {
      c.save(); c.beginPath(); c.arc(x, y, r * 1.02, 0, 7); c.clip();
      var k = Math.max(2 * r / im.width, 2 * r / im.height);
      c.drawImage(im, x - im.width * k / 2, y - im.height * k / 2, im.width * k, im.height * k); c.restore();
      c.strokeStyle = "#fff"; c.lineWidth = r * 0.14; c.beginPath(); c.arc(x, y, r * 1.02, 0, 7); c.stroke();
      return;
    }
    var back = view === "back", st = s.style;
    var sg = c.createRadialGradient(x + r * 0.38, y - r * 0.38, r * 0.08, x, y, r * 1.08);
    sg.addColorStop(0, shade(s.skin, 0.2)); sg.addColorStop(0.55, s.skin); sg.addColorStop(1, shade(s.skin, -0.3));
    var hg = c.createRadialGradient(x + r * 0.4, y - r * 0.55, r * 0.05, x, y - r * 0.1, r * 1.25);
    hg.addColorStop(0, shade(s.hair, 0.3)); hg.addColorStop(0.5, s.hair); hg.addColorStop(1, shade(s.hair, -0.35));
    c.fillStyle = sg; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    if (back) {
      if (st !== "cap" && st !== "guard") { c.fillStyle = hg; c.beginPath(); c.arc(x, y - r * 0.05, r * 1.04, 0, 7); c.fill(); }
      if (st === "bun") { c.fillStyle = hg; c.beginPath(); c.arc(x, y - r * 1.02, r * 0.42, 0, 7); c.fill(); c.strokeStyle = "#e11d74"; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x, y - r * 0.7, r * 0.36, 0, 7); c.stroke(); }
      if (st === "bob") { c.fillStyle = hg; c.beginPath(); c.ellipse(x, y + r * 0.45, r * 1.1, r * 0.78, 0, 0, 7); c.fill(); }
      if (st === "pony") { c.strokeStyle = s.hair; c.lineWidth = r * 0.5; c.lineCap = "round"; var sw = Math.sin(o.ph || 0) * r * 0.45; c.beginPath(); c.moveTo(x, y + r * 0.1); c.quadraticCurveTo(x + sw, y + r * 0.9, x + sw * 1.4, y + r * 1.5); c.stroke(); }
      if (st === "cap" || st === "guard") {
        c.fillStyle = hg; c.beginPath(); c.arc(x, y + r * 0.1, r * 1.0, 0, Math.PI); c.fill();
        c.fillStyle = st === "guard" ? "#101827" : "#e8f5ee"; c.beginPath(); c.arc(x, y - r * 0.12, r * 1.08, Math.PI, 0); c.fill(); c.fillRect(x - r * 1.08, y - r * 0.14, r * 2.16, r * 0.26);
        c.fillStyle = st === "guard" ? "#facc15" : s.top; c.fillRect(x - r * 1.08, y - r * 0.06, r * 2.16, r * 0.12);
      }
      c.fillStyle = shade(s.skin, -0.1); c.beginPath(); c.arc(x - r * 1.0, y + r * 0.1, r * 0.2, 0, 7); c.arc(x + r * 1.0, y + r * 0.1, r * 0.2, 0, 7); c.fill();
      c.strokeStyle = "rgba(255,238,190,.38)"; c.lineWidth = r * 0.12; c.beginPath(); c.arc(x, y, r * 0.97, -1.05, 0.55); c.stroke();
    } else { // вид спереди (меню)
      c.fillStyle = hg; c.beginPath();
      if (st === "cap" || st === "guard") { c.fillStyle = st === "guard" ? "#101827" : "#e8f5ee"; c.arc(x, y - r * 0.1, r * 1.06, Math.PI, 0); c.fill(); c.fillRect(x - r * 1.0, y - r * 0.12, r * 2.0, r * 0.22); c.fillStyle = st === "guard" ? "#facc15" : s.top; c.fillRect(x - r * 0.18, y - r * 0.78, r * 0.36, r * 0.3); c.fillStyle = st === "guard" ? "#0a0f1a" : "#c9ddd0"; c.beginPath(); c.ellipse(x, y + r * 0.1, r * 1.1, r * 0.2, 0, 0, 7); c.fill(); }
      else { c.arc(x, y - r * 0.15, r * 1.05, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(x + r * 0.7, y - r * 0.3); c.quadraticCurveTo(x, y - r * 0.75, x - r * 0.7, y - r * 0.3); c.fill();
        if (st === "bun") { c.beginPath(); c.arc(x, y - r * 1.12, r * 0.4, 0, 7); c.fill(); }
        if (st === "pony") { c.beginPath(); c.ellipse(x + r * 1.0, y + r * 0.1, r * 0.25, r * 0.6, 0.3, 0, 7); c.fill(); }
        if (st === "bob") { c.beginPath(); c.ellipse(x - r * 0.98, y + r * 0.35, r * 0.3, r * 0.75, 0.1, 0, 7); c.ellipse(x + r * 0.98, y + r * 0.35, r * 0.3, r * 0.75, -0.1, 0, 7); c.fill(); } }
      faceFront(c, s, x, y, r);
      if (s.glasses) { c.strokeStyle = "#111"; c.lineWidth = r * 0.09; c.beginPath(); c.arc(x - r * 0.38, y + r * 0.1, r * 0.3, 0, 7); c.arc(x + r * 0.38, y + r * 0.1, r * 0.3, 0, 7); c.moveTo(x - r * 0.08, y + r * 0.1); c.lineTo(x + r * 0.08, y + r * 0.1); c.stroke(); }
    }
  }
  function limb(c, x0, y0, x1, y1, w, col) {
    var mx = (x0 + x1) / 2, gr = c.createLinearGradient(mx - w / 2, 0, mx + w / 2, 0);
    gr.addColorStop(0, shade(col, -0.3)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, 0.24));
    c.strokeStyle = gr; c.lineWidth = w; c.lineCap = "round"; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }
  function shoe(c, x, y, u, s, lift) {
    var gr = c.createRadialGradient(x - u * 0.1, y - u * 0.22, u * 0.04, x, y - u * 0.12, u * 0.36);
    gr.addColorStop(0, shade(s.shoes, 0.25)); gr.addColorStop(0.6, s.shoes); gr.addColorStop(1, shade(s.shoes, -0.3));
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y - u * 0.12, u * 0.3, u * 0.2, 0, 0, 7); c.fill();
    c.fillStyle = s.shoes === "#ffffff" || s.shoes === "#f4f4f4" ? "#c9ced6" : shade(s.shoes, 0.32); c.fillRect(x - u * 0.3, y - u * 0.06, u * 0.6, u * 0.1);
    c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(x - u * 0.3, y + u * 0.01, u * 0.6, u * 0.04);
  }
  function char(c, s, x, y, u, o) {
    o = o || {};
    var ph = o.ph || 0, view = o.view || "back", back = view === "back", al = o.alpha == null ? 1 : o.alpha;
    c.save(); c.globalAlpha = al; c.translate(x, y);
    var bounce = o.air || o.tuck != null ? 0 : -Math.abs(Math.sin(ph)) * u * 0.14, lean = (o.lean || 0);
    if (o.tuck != null) { // подкат: кувырок клубком
      c.translate(0, -u * 0.95); c.rotate(o.tuck);
      var tgr = c.createRadialGradient(-u * 0.25, -u * 0.3, u * 0.1, 0, 0, u * 0.9); tgr.addColorStop(0, shade(s.top, 0.25)); tgr.addColorStop(1, shade(s.top, -0.25)); c.fillStyle = tgr; c.beginPath(); c.arc(0, 0, u * 0.82, 0, 7); c.fill();
      c.fillStyle = shade(s.top, -0.2); c.beginPath(); c.arc(u * 0.1, u * 0.1, u * 0.82, -0.6, 1.1); c.lineTo(0, 0); c.fill();
      head(c, s, 0, -u * 0.55, u * 0.5, view, o); shoe(c, -u * 0.4, u * 0.78, u, s); shoe(c, u * 0.4, u * 0.78, u, s);
      c.restore(); return;
    }
    c.translate(0, bounce); c.rotate(lean); if (s.wide) c.scale(s.wide, 1);
    var hipY = -u * 1.55, shY = -u * 2.75, ex = back ? 1 : 1;
    var legCol = s.skirt ? "#f1c9a8" : s.bottom;
    // ранец реактивный
    if (o.jet) { for (var j = -1; j <= 1; j += 2) { c.fillStyle = "#9aa3b2"; c.fillRect(j * u * 0.32 - u * 0.16, shY + u * 0.1, u * 0.32, u * 0.8); c.fillStyle = "#e11d2e"; c.fillRect(j * u * 0.32 - u * 0.16, shY + u * 0.1, u * 0.32, u * 0.18);
      var fl = u * (0.9 + Math.random() * 0.5); var gr = c.createLinearGradient(0, shY + u * 0.9, 0, shY + u * 0.9 + fl); gr.addColorStop(0, "#fff7a0"); gr.addColorStop(0.4, "#ff9a1f"); gr.addColorStop(1, "rgba(255,60,0,0)"); c.fillStyle = gr; c.beginPath(); c.moveTo(j * u * 0.32 - u * 0.15, shY + u * 0.9); c.lineTo(j * u * 0.32 + u * 0.15, shY + u * 0.9); c.lineTo(j * u * 0.32, shY + u * 0.9 + fl); c.fill(); } }
    // ноги
    for (var side = -1; side <= 1; side += 2) {
      var p = ph + (side > 0 ? Math.PI : 0), lift = o.air ? 0 : Math.max(0, Math.sin(p)), fx = side * u * 0.3, fy, kx = fx;
      if (o.jet) { fy = -u * (0.3 + 0.15 * side); }
      else if (o.air) { fy = side > 0 ? -u * 0.55 : -u * 0.25; }
      else fy = -lift * u * 0.75;
      if (o.stumble) { fy = -u * 0.1 * Math.sin(o.t * 30 + side); }
      limb(c, side * u * 0.26, hipY, fx, fy - u * 0.15, u * 0.44, legCol);
      if (s.skirt && !back) limb(c, side * u * 0.26, hipY, fx, fy - u * 0.15, u * 0.44, legCol);
      shoe(c, fx, fy, u, s, lift);
    }
    if (s.skirt) {
      var skw = s.skirtW || 0.75, skl = s.skirtLen || 0.5;
      c.fillStyle = s.bottom; c.beginPath(); c.moveTo(-u * 0.55, hipY - u * 0.35); c.lineTo(u * 0.55, hipY - u * 0.35); c.lineTo(u * skw, hipY + u * skl); c.lineTo(-u * skw, hipY + u * skl); c.fill();
      c.fillStyle = "rgba(0,0,0,.16)"; c.beginPath(); c.moveTo(0, hipY - u * 0.35); c.lineTo(u * 0.55, hipY - u * 0.35); c.lineTo(u * skw, hipY + u * skl); c.lineTo(0, hipY + u * skl); c.fill();
      c.strokeStyle = "rgba(255,255,255,.1)"; c.lineWidth = u * 0.04; c.beginPath(); c.moveTo(-u * 0.25, hipY - u * 0.3); c.lineTo(-u * skw * 0.55, hipY + u * skl); c.moveTo(u * 0.2, hipY - u * 0.3); c.lineTo(u * skw * 0.5, hipY + u * skl); c.stroke();
      c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(-u * skw, hipY + u * skl - u * 0.05, u * skw * 2, u * 0.05);
    }
    // руки сзади-торса
    var swing = o.air || o.jet ? 0 : Math.sin(ph);
    var armUp = o.air ? -u * 0.4 : 0;
    // корпус
    var tg = c.createLinearGradient(-u * 0.65, 0, u * 0.65, 0); tg.addColorStop(0, shade(s.top, 0.18)); tg.addColorStop(0.55, s.top); tg.addColorStop(1, shade(s.top, -0.25));
    c.fillStyle = tg; c.beginPath();
    c.moveTo(-u * 0.5, hipY - u * 0.1); c.lineTo(u * 0.5, hipY - u * 0.1); c.lineTo(u * 0.66, shY + u * 0.1); c.quadraticCurveTo(0, shY - u * 0.18, -u * 0.66, shY + u * 0.1); c.closePath(); c.fill();
    if (s.out === "stripes") { // белая рубашка в вертикальную сине-голубую полоску
      c.save(); c.clip();
      for (var sp2 = -u * 0.72; sp2 < u * 0.72; sp2 += u * 0.17) { c.fillStyle = "#3d82d4"; c.fillRect(sp2, shY - u * 0.3, u * 0.06, u * 2); c.fillStyle = "#9ccff5"; c.fillRect(sp2 + u * 0.085, shY - u * 0.3, u * 0.05, u * 2); }
      c.restore();
      c.fillStyle = "#eef4fb"; c.beginPath(); c.moveTo(-u * 0.3, shY + u * 0.02); c.lineTo(-u * 0.02, shY + u * 0.34); c.lineTo(0, shY - u * 0.06); c.fill(); c.beginPath(); c.moveTo(u * 0.3, shY + u * 0.02); c.lineTo(u * 0.02, shY + u * 0.34); c.lineTo(0, shY - u * 0.06); c.fill();
    }
    c.lineCap = "round"; c.strokeStyle = "rgba(0,0,0,.13)"; c.lineWidth = u * 0.05; // складки ткани
    c.beginPath(); c.moveTo(-u * 0.3, hipY - u * 0.2); c.quadraticCurveTo(-u * 0.1, hipY - u * 0.7, -u * 0.35, shY + u * 0.5); c.moveTo(u * 0.25, hipY - u * 0.25); c.quadraticCurveTo(u * 0.05, hipY - u * 0.8, u * 0.3, shY + u * 0.55); c.stroke();
    c.strokeStyle = "rgba(255,238,190,.34)"; c.lineWidth = u * 0.07; c.beginPath(); c.moveTo(u * 0.5, hipY - u * 0.1); c.lineTo(u * 0.66, shY + u * 0.1); c.stroke(); // контровой свет справа
    if (s.out === "hoodie" || s.out === "jacket") { c.fillStyle = shade(s.top, -0.18); c.fillRect(-u * 0.52, hipY - u * 0.28, u * 1.04, u * 0.22); }
    if (s.out === "hoodie" && back) { c.fillStyle = shade(s.top, -0.12); c.beginPath(); c.ellipse(0, shY - u * 0.02, u * 0.5, u * 0.3, 0, 0, 7); c.fill(); }
    if (s.out === "uniform") { c.fillStyle = s.top2; c.fillRect(-u * 0.6, hipY - u * 0.95, u * 1.2, u * 0.16); c.fillRect(-u * 0.6, hipY - u * 0.6, u * 1.2, u * 0.12); c.fillStyle = "#10172a"; c.fillRect(-u * 0.52, hipY - u * 0.15, u * 1.04, u * 0.14); }
    if ((s.out === "blazer" || s.out === "cardigan" || s.out === "dress") && !back) { c.fillStyle = s.top2; c.beginPath(); c.moveTo(-u * 0.28, shY + u * 0.05); c.lineTo(0, shY + u * 0.7); c.lineTo(u * 0.28, shY + u * 0.05); c.fill(); }
    if (s.out === "blazer" && back) { c.strokeStyle = shade(s.top, -0.3); c.lineWidth = u * 0.06; c.beginPath(); c.moveTo(0, shY + u * 0.2); c.lineTo(0, hipY); c.stroke(); }
    if (s.text && back) { c.fillStyle = s.out === "uniform" ? "#facc15" : s.top2; c.textAlign = "center"; c.textBaseline = "middle"; c.font = "900 " + u * (s.text.length > 2 ? 0.3 : 0.6) + "px sans-serif"; c.fillText(s.text, 0, shY + u * 0.6); }
    if (s.bag && back) {
      var bgr = c.createLinearGradient(-u * 0.42, 0, u * 0.42, 0); bgr.addColorStop(0, shade(s.bag, -0.28)); bgr.addColorStop(0.6, s.bag); bgr.addColorStop(1, shade(s.bag, 0.28));
      c.fillStyle = bgr; c.beginPath(); c.roundRect ? c.roundRect(-u * 0.42, shY + u * 0.05, u * 0.84, u * 0.95, u * 0.2) : c.rect(-u * 0.42, shY + u * 0.05, u * 0.84, u * 0.95); c.fill();
      c.fillStyle = "rgba(0,0,0,.22)"; c.fillRect(-u * 0.42, shY + u * 0.45, u * 0.84, u * 0.06);
      c.strokeStyle = "rgba(0,0,0,.32)"; c.lineWidth = u * 0.07; c.beginPath(); c.moveTo(-u * 0.25, shY + u * 0.05); c.lineTo(-u * 0.3, shY + u * 0.95); c.moveTo(u * 0.25, shY + u * 0.05); c.lineTo(u * 0.3, shY + u * 0.95); c.stroke();
      c.fillStyle = "rgba(255,255,255,.32)"; c.fillRect(-u * 0.3, shY + u * 0.1, u * 0.6, u * 0.04);
    }
    // руки
    for (side = -1; side <= 1; side += 2) {
      var pp = ph + (side > 0 ? 0 : Math.PI), hy = o.air ? shY - u * 0.1 + armUp * 0.3 : shY + u * 0.95 - Math.sin(pp) * u * 0.55, hx = side * (u * 0.82 + (o.air ? u * 0.25 : 0));
      if (o.stumble) { hy = shY + u * 0.3 + Math.sin(o.t * 26 + side) * u * 0.4; hx = side * u * 1.0; }
      limb(c, side * u * 0.62, shY + u * 0.2, hx, hy, u * 0.34, s.top);
      var hgr = c.createRadialGradient(hx + u * 0.05, hy, u * 0.02, hx, hy + u * 0.05, u * 0.2); hgr.addColorStop(0, shade(s.skin, 0.2)); hgr.addColorStop(1, shade(s.skin, -0.25)); c.fillStyle = hgr; c.beginPath(); c.arc(hx, hy + u * 0.05, u * 0.19, 0, 7); c.fill();
    }
    // шея и голова
    c.fillStyle = shade(s.skin, -0.2); c.fillRect(-u * 0.15, shY - u * 0.3, u * 0.3, u * 0.4);
    c.save(); if (s.wide) c.scale((1 + (s.wide - 1) * 0.35) / s.wide, 1); head(c, s, 0, shY - u * 0.6, u * 0.62, view, o); c.restore();
    c.restore();
  }

  function drawGuardAndHero() { /* порядок задаёт сцена */ }
  function heroPose() {
    var gh = groundH(), air = g.y > gh + 0.12;
    return { ph: g.run * 2, air: air && g.jet <= 0, jet: g.jet > 0, lean: (g.lane - g.pos) * 0.35 + (g.stumble > 0 ? 0.25 : 0), stumble: g.stumble > 0, t: g.t, alpha: g.invul > 0 && Math.floor(g.t * 16) % 2 ? 0.45 : 1, view: "back",
      tuck: g.roll > 0 && !air ? g.t * 22 : null };
  }
  function drawHero() {
    var uu = LW * 0.3, x = W / 2 + (g.pos - 1 - g.camX) * LW, gh = groundH(), y = PY(0, g.y);
    if (intro) { cx.save(); cx.translate(0, introOff); }
    var sh = clamp(1 - (g.y - gh) * 0.18, 0.4, 1), hgt = Math.max(0, g.y - gh);
    blob(x - uu * (0.35 + hgt * 0.3), PY(0, gh) + uu * 0.04, uu * 1.35 * sh, uu * 0.46 * sh, 0.55 * sh);
    blob(x, PY(0, gh), uu * 0.62 * sh, uu * 0.2 * sh, 0.45 * sh);
    char(cx, g.skin, x, y, uu, heroPose());
    if (intro) cx.restore();
  }
  function drawChaser() {
    if (g.chaseZ < (intro ? -5.6 : -3.3)) return;
    var z = g.chaseZ, k = F / (F + z), uu = LW * 0.3 * k, x = W / 2 + (g.pos - 1 - g.camX) * LW * k, y = PY(z, 0);
    blob(x - uu * 0.35, y + uu * 0.04, uu * 1.35, uu * 0.46, 0.5); blob(x, y, uu * 0.62, uu * 0.2, 0.4);
    char(cx, g.chaser, x, y, uu, { ph: g.run * 2 + 1.5, view: "back" });
  }

  /* ================= кадр ================= */
  function draw() {
    cx.save();
    if (g.shake > 0) cx.translate((Math.random() - 0.5) * 14 * dpr * g.shake * 2, (Math.random() - 0.5) * 14 * dpr * g.shake * 2);
    GL.length = 0; patterns();
    drawSky(); drawGround(); drawShadows();
    var ops = [], seg = 6, i0 = Math.floor(g.z / seg), imax = i0 + Math.ceil(ZMAX / seg) + 1, i;
    // 1) фон по бокам от путей — он никогда не загораживает пути, поэтому рисуется строго ПЕРВЫМ
    for (i = imax; i >= i0 - 1; i--) {
      var zA = i * seg - g.z, fk = clamp((ZMAX - zA) / 12, 0, 1);
      drawSeg(i, zA, zA + seg, fk);
      if (i % 11 === 0) (function (za, f) { ops.push({ z: za + 0.5, f: function () { drawBridge(za, f); } }); })(zA, fk);
    }
    // 2) всё, что на путях: поезда, пандусы, препятствия, монеты, герой, охранник
    var hz = cx.createLinearGradient(0, HOR - H * 0.06, 0, HOR + H * 0.1); hz.addColorStop(0, "rgba(219,187,234,0)"); hz.addColorStop(0.4, "rgba(219,187,234,.45)"); hz.addColorStop(1, "rgba(219,187,234,0)");
    for (i = 0; i < g.items.length; i++) (function (it) {
      var rel = it.z - g.z; if (rel > ZMAX || rel + (it.len || 0.4) < NEAR) return;
      var fade = clamp((ZMAX - rel) / 10, 0, 1);
      ops.push({ z: rel + (it.k === "train" || it.k === "ramp" ? it.len : 0), f: function () {
        cx.globalAlpha = fade;
        if (it.k === "coin") drawCoin(it, rel); else if (it.k === "pu") drawPu(it, rel);
        else if (it.k === "barrier") drawBarrier(it, rel); else if (it.k === "bar") drawBar(it, rel);
        else if (it.k === "ramp") drawRamp(it, rel); else if (it.k === "train") drawTrain(it, rel);
        cx.globalAlpha = 1;
      } });
    })(g.items[i]);
    if (!g.menuHero) { ops.push({ z: 0, f: drawHero }); ops.push({ z: g.chaseZ, f: drawChaser }); }
    ops.sort(function (a, b) { return b.z - a.z; });
    var hazed = false;
    for (i = 0; i < ops.length; i++) { ops[i].f(); }
    cx.fillStyle = hz; cx.fillRect(0, HOR - H * 0.06, W, H * 0.16);
    flushGlow();
    // частицы
    for (i = 0; i < g.fx.length; i++) { var f = g.fx[i]; cx.globalAlpha = clamp(f.l / f.m, 0, 1); cx.fillStyle = f.c; cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 7); cx.fill(); }
    cx.globalAlpha = 1;
    // линии скорости
    if (g.speed > 20 && (!g.demo || intro)) { cx.strokeStyle = "rgba(255,255,255,.22)"; cx.lineWidth = 2 * dpr; for (i = 0; i < 7; i++) { var a = hash(i * 9 + Math.floor(g.t * 12)) * 7, rr = (0.25 + hash(i * 3 + Math.floor(g.t * 12)) * 0.2) * H, x0 = W / 2 + Math.cos(a) * rr, y0 = HOR + (G0 - HOR) * 0.5 + Math.sin(a) * rr * 0.9; cx.beginPath(); cx.moveTo(x0, y0); cx.lineTo(x0 + Math.cos(a) * rr * 0.25, y0 + Math.sin(a) * rr * 0.25); cx.stroke(); } }
    cx.restore();
    var nf = Q >= 2 ? 110 : Q >= 1 ? 60 : 24, fi; // снегопад
    cx.fillStyle = "#fff";
    for (fi = 0; fi < nf; fi++) {
      var fz = hash(fi * 3 + 9), fy = (hash(fi * 5 + 1) + g.t * (0.08 + fz * 0.14) + g.speed * 0.0006 * g.t * fz) % 1, fx = (hash(fi * 7 + 4) + Math.sin(g.t * (0.6 + fz) + fi) * 0.02 - g.camX * 0.015 * fz + 1) % 1;
      cx.globalAlpha = 0.35 + fz * 0.55; cx.beginPath(); cx.arc(fx * W, fy * H, (0.8 + fz * 2.4) * dpr, 0, 7); cx.fill();
    }
    cx.globalAlpha = 1;
    if (Q >= 1) { // цветокоррекция: тёплый свет от солнца справа-сверху и холодные тени слева-снизу
      var cg = cx.createLinearGradient(W, 0, 0, H); cg.addColorStop(0, "rgba(255,150,210,.12)"); cg.addColorStop(0.5, "rgba(255,255,255,0)"); cg.addColorStop(1, "rgba(30,50,130,.26)");
      cx.fillStyle = cg; cx.fillRect(0, 0, W, H);
    }
    var vg = cx.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, H * 0.85); vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(10,12,30,.4)");
    cx.fillStyle = vg; cx.fillRect(0, 0, W, H);
    if (g.flash > 0) { cx.fillStyle = "rgba(255,70,60," + g.flash * 0.9 + ")"; cx.fillRect(0, 0, W, H); }
    if (!g.demo) drawHud();
  }
  function rr(x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  function drawHud() {
    var p = 12 * dpr, f = 15 * dpr, y0 = TOP + p, total = ROUTE[ROUTE.length - 1].at;
    cx.textBaseline = "middle";
    // очки
    var sc = String(score()); cx.font = "900 " + f * 1.45 + "px -apple-system,Segoe UI,sans-serif";
    var sw = cx.measureText(sc).width + f * 1.6;
    cx.fillStyle = "rgba(10,14,30,.55)"; rr(p, y0, sw, f * 2.6, f * 0.9); cx.fill();
    cx.fillStyle = "#fff"; cx.textAlign = "left"; cx.fillText(sc, p + f * 0.8, y0 + f * 1.05);
    cx.font = "700 " + f * 0.65 + "px sans-serif"; cx.fillStyle = "#9fb0d6"; cx.fillText("ОЧКИ · " + dist() + " м", p + f * 0.8, y0 + f * 2.0);
    // монеты
    var cs = String(g.coins); cx.font = "900 " + f * 1.3 + "px -apple-system,Segoe UI,sans-serif"; var cw = cx.measureText(cs).width + f * 3;
    var cxp = W - p - (ui && ui.pauseW ? ui.pauseW * dpr + p : 0);
    cx.fillStyle = "rgba(10,14,30,.55)"; rr(cxp - cw, y0, cw, f * 2.6, f * 0.9); cx.fill();
    cx.fillStyle = "#ffd23f"; cx.beginPath(); cx.arc(cxp - cw + f * 1.2, y0 + f * 1.3, f * 0.7, 0, 7); cx.fill(); cx.strokeStyle = "#b8860b"; cx.lineWidth = f * 0.14; cx.stroke();
    cx.fillStyle = "#fff"; cx.textAlign = "left"; cx.fillText(cs, cxp - cw + f * 2.3, y0 + f * 1.3);
    // маршрут
    var by = y0 + f * 3.4, bw = W - p * 2, pr = clamp(g.z / total, 0, 1);
    cx.fillStyle = "rgba(10,14,30,.5)"; rr(p, by, bw, f * 0.7, f * 0.35); cx.fill();
    cx.fillStyle = "#4ade80"; rr(p, by, Math.max(f * 0.7, bw * pr), f * 0.7, f * 0.35); cx.fill();
    for (var i = 0; i < ROUTE.length; i++) { cx.fillStyle = g.z >= ROUTE[i].at ? "#fff" : "#8190b3"; cx.beginPath(); cx.arc(p + bw * (ROUTE[i].at / total), by + f * 0.35, f * 0.38, 0, 7); cx.fill(); }
    // бонусы
    var bx = p, by2 = by + f * 1.8, defs = [["jet", g.jet, 6], ["mag", g.mag, 10], ["sneak", g.sneak, 12], ["x2", g.x2, 12]];
    for (i = 0; i < defs.length; i++) if (defs[i][1] > 0) {
      var d = PU[defs[i][0]], rcx = bx + f * 1.1, rcy = by2 + f * 1.1;
      cx.fillStyle = "rgba(10,14,30,.55)"; cx.beginPath(); cx.arc(rcx, rcy, f * 1.1, 0, 7); cx.fill();
      cx.strokeStyle = d[0]; cx.lineWidth = f * 0.3; cx.beginPath(); cx.arc(rcx, rcy, f * 0.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(defs[i][1] / defs[i][2], 0, 1)); cx.stroke();
      cx.fillStyle = "#fff"; cx.textAlign = "center"; cx.font = "900 " + f * 0.9 + "px sans-serif"; cx.fillText(d[1], rcx, rcy + f * 0.05); bx += f * 2.5;
    }
    if (g.bannerT > 0) {
      var al = clamp(g.bannerT * 1.2, 0, 1), bt = g.banner; cx.globalAlpha = al; cx.font = "900 " + f * 1.5 + "px -apple-system,Segoe UI,sans-serif";
      var tw = cx.measureText(bt).width + f * 3, by3 = H * 0.27 + (1 - al) * 10 * dpr;
      cx.fillStyle = "rgba(20,24,52,.78)"; rr(W / 2 - tw / 2, by3 - f * 1.3, tw, f * 2.6, f * 1.1); cx.fill(); cx.strokeStyle = "#8b7bff"; cx.lineWidth = 2 * dpr; cx.stroke();
      cx.fillStyle = "#fff"; cx.textAlign = "center"; cx.fillText(bt, W / 2, by3 + f * 0.05); cx.globalAlpha = 1;
    }
  }

  function frame(ts) {
    if (!running) return;
    var dt = Math.min(0.05, (ts - last) / 1000 || 0.016); last = ts;
    if (intro) stepIntro(dt);
    if (g && !paused) { step(dt); }
    qEma += (dt - qEma) * 0.05;
    if (qEma > 0.031 && Q > 0 && ui && ui.play && g && g.t > 4) { if (++qSlow > 60) { Q--; qSlow = 0; qFast = 0; qEma = 0.02; } } else qSlow = Math.max(0, qSlow - 1);
    // если телефон тянет с запасом, возвращаем детали (не больше двух раз, чтобы не мигало)
    if (ui && ui.play && Q < 2 && qBack < 2 && qEma < 0.02) { if (++qFast > 240) { Q++; qBack++; qFast = 0; } } else qFast = 0;
    if (g) draw();
    if (g && ui && !ui.play && ui.menuHero) drawMenuHero();
    raf = requestAnimationFrame(frame);
  }
  /* ================= заставка: тот же движок, что и в игре ================= */
  function ease(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  function startIntro() {
    newRun(true); g.menuHero = false; g.botT = 1e9; g.nextAt = 1e9; g.speed = 7; g.chaseZ = -6;
    ui.play = false; ui.menuHero = false; ui.ov.hidden = true; ui.pov.hidden = true; ui.pause.hidden = true;
    intro = { t: 0, hit: false, done: false }; introOff = H * 0.6;
    ensureTrees();
    SKINS.forEach(function (k) { photo(k.id); }); // фото лиц тоже подгружаем заранее
    // всё, что бывает в игре, мелькает по бокам: пока идёт заставка, движок успевает построить текстуры и «разогреть» отрисовку каждого вида объектов
    add("barrier", 0, 12, { len: 0.7 }); add("train", 0, 20, { len: 14, col: COLS[1], vz: 0 }); add("bar", 0, 44, { len: 0.5 }); add("train", 0, 58, { len: 16, col: COLS[2], vz: 0 });
    add("ramp", 2, 16, { len: 5.5 }); add("train", 2, 21.5, { len: 15, top: true, col: COLS[4], vz: 0 }); add("pu", 2, 46, { t: "jet", y: 0.8 }); add("train", 2, 62, { len: 18, col: COLS[0], vz: 0 });
    coinsLine(1, 9, 14, 1.9);
    var box = document.createElement("div"); box.className = "itl"; box.innerHTML = "<b>БЕГОМ ДО ПАРЫ!</b><i>❄ новогодний забег ❄</i>";
    var fl = document.createElement("div"); fl.className = "iflash";
    ui.itl = [box, fl]; ui.box.append(box, fl);
    for (var i = 0; i < 6; i++) (function (k) { setTimeout(function () { if (intro) tone(95 + (k % 2) * 20, 0.1, "triangle", 0.05); }, 250 + k * 170); })(i);
    tone(60, 1.2, "sawtooth", 0.04, 240);
  }
  function stepIntro(dt) {
    var t = (intro.t += dt);
    g.speed = 7 + 19 * ease(t / 2.2);
    introOff = H * 0.6 * (1 - ease(t / 0.95));
    g.chaseZ = t < 0.8 ? -4.4 : -4.4 + 2.0 * ease((t - 0.8) / 1.3);
    if (t > 1.35 && !intro.hit) { intro.hit = true; g.shake = 0.18; [392, 523, 659, 784].forEach(function (f, i) { setTimeout(function () { tone(f, 0.5, "square", 0.04); }, 70 * i); }); }
    if (t > 3.4 && !intro.done) endIntro();
  }
  function endIntro() {
    if (!intro || intro.done) return;
    intro.done = true;
    if (ui && ui.itl) ui.itl[0].classList.add("iout");
    setTimeout(function () { if (!running || !ui) return; intro = null; introOff = 0; showMenu(); if (ui.itl) { ui.itl.forEach(function (e) { e.remove(); }); ui.itl = null; } }, 330);
  }
  function drawMenuHero() {
    var s = skinById(save.skin), ch = skinById(save.chaser), uu = Math.min(W * 0.14, H * 0.075), fy = H * 0.5, bob = Math.sin(g.t * 5) * 3 * dpr;
    var x1 = W * 0.37, x2 = W * 0.73, u2 = uu * 0.92;
    var gl = cx.createRadialGradient(W / 2, fy - uu * 2, 0, W / 2, fy - uu * 2, uu * 5); gl.addColorStop(0, "rgba(139,123,255,.32)"); gl.addColorStop(1, "rgba(139,123,255,0)"); cx.fillStyle = gl; cx.fillRect(0, 0, W, H);
    blob(x2, fy + 4 * dpr, u2 * 1.3, u2 * 0.36, 0.45); blob(x1, fy + 4 * dpr, uu * 1.3, uu * 0.36, 0.5);
    char(cx, ch, x2, fy + Math.sin(g.t * 4 + 1) * 2 * dpr, u2, { ph: g.t * 8 + 2, view: "front", t: g.t });
    char(cx, s, x1, fy + bob, uu, { ph: g.t * 9, view: "front", t: g.t });
  }

  /* ================= экраны ================= */
  var CSS = "#rn{position:fixed;inset:0;background:#0b0d16;touch-action:none;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#fff;overflow:hidden}" +
    "#rn canvas.main{position:absolute;inset:0;width:100%;height:100%}" +
    "#rn .probe{position:absolute;visibility:hidden;left:0;top:0;width:1px;padding-top:max(env(safe-area-inset-top,0px),calc(var(--tg-safe-area-inset-top,0px) + var(--tg-content-safe-area-inset-top,0px)))}" +
    "#rn .ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:calc(var(--top,0px) + 12px) 14px calc(env(safe-area-inset-bottom,0px) + 16px);text-align:center;pointer-events:none}" +
    "#rn .ov>*{pointer-events:auto}#rn .ov[hidden]{display:none}" +
    "#rn .ttl{font-size:clamp(30px,8.5vw,52px);font-weight:900;font-style:italic;line-height:1;color:#fff;text-shadow:0 3px 0 #5b2aa8,0 6px 16px rgba(60,20,140,.6);letter-spacing:.5px;transform:rotate(-2deg)}" +
    "#rn .sub{font-size:14px;font-weight:800;color:#fff;margin-top:8px;text-shadow:0 1px 0 #3b1d78,0 2px 8px rgba(0,0,0,.7)}" +
    "#rn .bot{width:100%;max-width:560px;display:flex;flex-direction:column;gap:8px;align-items:center}" +
    "#rn .skins{display:flex;gap:8px;overflow-x:auto;width:100%;padding:4px 6px 6px;scroll-snap-type:x proximity;scrollbar-width:none}#rn .skins::-webkit-scrollbar{display:none}" +
    "#rn .sk{flex:none;scroll-snap-align:center;width:80px;background:rgba(18,22,44,.82);border:2px solid #343a62;border-radius:16px;padding:4px 3px 6px;color:#fff;font:inherit;font-size:11px;font-weight:800;line-height:1.15;cursor:pointer;backdrop-filter:blur(4px)}" +
    "#rn .lbl{align-self:flex-start;font-size:12px;font-weight:900;letter-spacing:.8px;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.9);padding-left:8px;margin-bottom:-6px}#rn .grp{width:100%;display:flex;flex-direction:column;align-items:center;gap:6px}" +
    "#rn .sk.on{border-color:#ffd23f;background:rgba(60,48,110,.9)}#rn .sk[disabled]{opacity:.5}#rn .sk canvas{width:54px;height:66px;display:block;margin:0 auto 2px}" +
    "#rn .sk small{display:block;font-weight:700;color:#9fb0d6;font-size:10px}" +
    "#rn button.go{border:0;border-bottom:5px solid #1b8f3c;border-radius:20px;background:linear-gradient(#5be07a,#2fbf56);color:#fff;font:inherit;font-weight:900;font-size:22px;letter-spacing:1px;padding:14px 56px;cursor:pointer;text-shadow:0 2px 0 rgba(0,0,0,.25);box-shadow:0 8px 22px rgba(0,0,0,.4)}" +
    "#rn button.go:active{transform:translateY(3px);border-bottom-width:2px}" +
    "#rn button.sec{white-space:nowrap;border:0;border-radius:14px;background:rgba(18,22,44,.8);color:#fff;font:inherit;font-weight:700;padding:10px 18px;cursor:pointer}" +
    "#rn .row{display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px}" +
    "#rn .chip{font-size:12px;background:rgba(10,14,30,.62);border-radius:14px;padding:7px 12px;font-weight:800;font-size:14px}" +
    "#rn .pause{position:absolute;right:12px;top:calc(var(--top,0px) + 12px);width:42px;height:42px;border:0;border-radius:14px;background:rgba(10,14,30,.6);color:#fff;font-size:18px;font-weight:900;cursor:pointer}" +
    "#rn .pause[hidden]{display:none}" +
    "#rn .itl{position:absolute;left:0;right:0;top:calc(var(--top,0px) + 7%);text-align:center;pointer-events:none}" +
    "#rn .itl b{display:block;font-size:clamp(28px,9vw,56px);font-weight:900;font-style:italic;line-height:1;white-space:nowrap;color:#fff;text-shadow:0 3px 0 #5b2aa8,0 6px 16px rgba(60,20,140,.6);animation:rn-slam .7s 1.35s cubic-bezier(.2,1.3,.4,1) backwards}" +
    "#rn .itl i{display:block;font-style:normal;margin-top:10px;font-size:clamp(15px,4.6vw,22px);font-weight:800;color:#fff;text-shadow:0 1px 0 #3b1d78,0 2px 8px rgba(0,0,0,.8);animation:rn-sub .5s 1.85s backwards}" +
    "#rn .iflash{position:absolute;inset:0;background:#fff;opacity:0;pointer-events:none;animation:rn-flash .6s 1.35s ease-out}" +
    "#rn .iout{animation:rn-out .35s forwards}" +
    "@keyframes rn-slam{from{opacity:0;transform:scale(3.2) skewX(-16deg)}}@keyframes rn-sub{from{opacity:0;transform:translateY(14px)}}@keyframes rn-flash{20%{opacity:.85}}@keyframes rn-out{to{opacity:0}}" +
    "#rn .panel{margin:auto;background:rgba(14,18,40,.92);border:2px solid #3a4075;border-radius:24px;padding:22px 26px;display:flex;flex-direction:column;gap:12px;align-items:center;min-width:min(86vw,320px)}" +
    "#rn .panel h2{margin:0;font-size:30px;font-weight:900}#rn .big{font-size:44px;font-weight:900;color:#ffd23f;line-height:1}#rn .panel p{margin:0;color:#aab6dd;font-size:14px}";

  function ensureUi() {
    PAT = null; BED = null;
    var st = document.getElementById("rn-style");
    if (!st) { st = document.createElement("style"); st.id = "rn-style"; st.textContent = CSS; document.head.append(st); }
    var box = document.createElement("div"); box.id = "rn";
    cv = document.createElement("canvas"); cv.className = "main"; box.append(cv); cx = cv.getContext("2d");
    var probe = document.createElement("div"); probe.className = "probe"; box.append(probe);
    var ov = document.createElement("div"); ov.className = "ov"; box.append(ov);
    var pb = document.createElement("button"); pb.className = "pause"; pb.type = "button"; pb.textContent = "II"; pb.hidden = true; pb.onclick = function () { togglePause(); }; box.append(pb);
    var pov = document.createElement("div"); pov.className = "ov"; pov.hidden = true; box.append(pov);
    host.replaceChildren(box);
    ui = { box: box, ov: ov, pov: pov, pause: pb, probe: probe, play: false, top: 0, pauseW: 0, cards: [] };
    box.addEventListener("touchstart", tStart, { passive: true });
    box.addEventListener("touchmove", tMove, { passive: false });
    box.addEventListener("touchend", tEnd);
    box.addEventListener("mousedown", tStart);
    box.addEventListener("mousemove", function (e) { if (e.buttons) tMove(e); });
    box.addEventListener("mouseup", tEnd);
  }
  function measure() {
    if (!ui) return;
    ui.top = ui.probe.clientHeight; ui.box.style.setProperty("--top", ui.top + "px");
    layout();
  }
  function togglePause() {
    if (!g || !ui || !ui.play || g.over) return;
    paused = !paused; ui.pov.hidden = !paused;
    if (paused) {
      ui.pov.replaceChildren();
      var p = document.createElement("div"); p.className = "panel";
      p.innerHTML = "<h2>Пауза</h2>";
      var a = document.createElement("button"); a.className = "go"; a.type = "button"; a.textContent = "▶ Дальше"; a.onclick = togglePause;
      var b = document.createElement("button"); b.className = "sec"; b.type = "button"; b.textContent = "В меню"; b.onclick = function () { paused = false; ui.pov.hidden = true; showMenu(); };
      p.append(a, b); ui.pov.append(p);
    }
  }

  function drawCard(canvas, s) {
    var c = canvas.getContext("2d"); c.clearRect(0, 0, canvas.width, canvas.height);
    char(c, s, canvas.width / 2, canvas.height - 14, 25, { ph: 0.6, view: "front", t: 0 });
  }
  function skinCard(s, kind) {
    var cur = (kind === "run" ? save.skin : save.chaser) === s.id, open = kind === "run" ? save.best >= s.need : true, b = document.createElement("button");
    b.className = "sk" + (cur ? " on" : ""); b.type = "button"; b.disabled = !open;
    var c = document.createElement("canvas"); c.width = 128; c.height = 156; drawCard(c, s);
    var t = document.createElement("div"); t.textContent = s.name;
    var sm = document.createElement("small"); sm.textContent = open ? (cur ? "выбран" : "\u00a0") : "🔒 " + s.need + " м";
    b.append(c, t, sm);
    b.onclick = function () { if (kind === "run") save.skin = s.id; else save.chaser = s.id; store(); showMenu(); };
    ui.cards.push([c, s]);
    return b;
  }
  function skinRow(label, kind) {
    var grp = document.createElement("div"); grp.className = "grp";
    var l = document.createElement("div"); l.className = "lbl"; l.textContent = label;
    var row = document.createElement("div"); row.className = "skins";
    row.append.apply(row, SKINS.filter(function (s) { return s.role === kind; }).map(function (s) { return skinCard(s, kind); }));
    grp.append(l, row);
    return grp;
  }
  function showMenu() {
    paused = false; ui.pov.hidden = true; ui.pause.hidden = true;
    ui.play = false; ui.menuHero = true; newRun(true); g.menuHero = true; ui.cards = [];
    ui.refresh = function () { for (var i = 0; i < ui.cards.length; i++) drawCard(ui.cards[i][0], ui.cards[i][1]); };
    var ov = ui.ov; ov.hidden = false; ov.replaceChildren();
    var top = document.createElement("div");
    var h = document.createElement("div"); h.className = "ttl"; h.textContent = "БЕГОМ ДО ПАРЫ!";
    var sb = document.createElement("div"); sb.className = "sub"; sb.textContent = "Рекорд " + save.bestScore + " очков · монет " + save.coins;
    top.append(h, sb);
    var bot = document.createElement("div"); bot.className = "bot";
    var r1 = skinRow("ТЫ", "run"), r2 = skinRow("ОТ КОГО БЕЖИШЬ", "chase");
    var go = document.createElement("button"); go.className = "go"; go.type = "button"; go.textContent = "▶ БЕЖАТЬ"; go.onclick = start;
    var row = document.createElement("div"); row.className = "row";
    var ex = document.createElement("button"); ex.className = "sec"; ex.type = "button"; ex.textContent = "← Выход"; ex.onclick = function () { if (onExit) onExit(); };
    var hint = document.createElement("div"); hint.className = "chip"; hint.textContent = "Свайпы: ← → прыжок ↑ подкат ↓";
    var lb = document.createElement("button"); lb.className = "sec"; lb.type = "button"; lb.textContent = "🏆 Лидеры"; lb.onclick = function () { if (root.ReyLB) root.ReyLB.open("runner"); };
    row.append(ex, lb);
    bot.append(r1, r2, go, row, hint);
    ov.append(top, bot);
    setTimeout(function () { var on = ov.querySelectorAll(".sk.on"); for (var i = 0; i < on.length; i++) on[i].scrollIntoView({ inline: "center", block: "nearest" }); }, 0);
  }
  function showEnd(d, sc, rec) {
    if (!running || !ui) return;
    ui.play = false; ui.pause.hidden = true; ui.menuHero = false;
    var ov = ui.pov; ov.hidden = false; ov.replaceChildren();
    var p = document.createElement("div"); p.className = "panel";
    var won = g && g.win, ch = g ? g.chaser : null;
    if (!won && ch) { var pc = document.createElement("canvas"); pc.width = 128; pc.height = 156; pc.style.cssText = "width:80px;height:98px"; drawCard(pc, ch); p.append(pc); }
    var h = document.createElement("h2"); h.textContent = won ? "Успел на пару! 🎓" : !ch ? "Поймали! 🚨" : ch.id === "guard" ? "Охранник поймал! 🚨" : ch.name + " поймала!";
    h.style.fontSize = "24px";
    var big = document.createElement("div"); big.className = "big"; big.textContent = sc;
    var pp = document.createElement("p"); pp.textContent = d + " м · монет " + g.coins + (rec ? " · новый рекорд!" : " · рекорд " + save.bestScore + " очков");
    var go = document.createElement("button"); go.className = "go"; go.type = "button"; go.textContent = "↻ ЕЩЁ РАЗ"; go.onclick = function () { ui.pov.hidden = true; start(); };
    var m = document.createElement("button"); m.className = "sec"; m.type = "button"; m.textContent = "Меню и герои"; m.onclick = function () { ui.pov.hidden = true; showMenu(); };
    var lb = document.createElement("button"); lb.className = "sec"; lb.type = "button"; lb.textContent = "🏆 Таблица лидеров"; lb.onclick = function () { if (root.ReyLB) root.ReyLB.open("runner"); };
    try { if (root.ReyLB) root.ReyLB.sync(); } catch (e) {}
    p.append(h, big, pp, go, lb, m); ov.append(p);
  }
  function start() {
    newRun(false); g.menuHero = false; ui.ov.hidden = true; ui.pov.hidden = true; ui.menuHero = false; ui.play = true; paused = false;
    ui.pause.hidden = false; ui.pauseW = 42; last = performance.now();
    tone(440, 0.1, "sine", 0.05, 880);
  }
  document.addEventListener && document.addEventListener("visibilitychange", function () { if (document.hidden && ui && ui.play && !paused) togglePause(); });

  /* ================= API для каталога ================= */
  root.ReyRunner = {
    open: function (el, exit) {
      host = el; onExit = exit; running = true; ui = null; paused = false;
      el.hidden = false; ensureUi(); measure(); intro = null; startIntro();
      ui.box.addEventListener("pointerdown", function () { if (intro && intro.t > 0.5) endIntro(); });
      if (!bound) { bound = true; window.addEventListener("resize", function () { if (ui) measure(); }); window.addEventListener("keydown", onKey); }
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
      setTimeout(measure, 150);
    },
    back: function () { // кнопка «назад» в Telegram: из забега — в меню, из меню — в библиотеку
      if (ui && ui.play) { showMenu(); return true; }
      return false;
    },
    close: function () { running = false; cancelAnimationFrame(raf); if (host) host.replaceChildren(); ui = null; g = null; }
  };
})(window);

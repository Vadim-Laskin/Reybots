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
          return j;
        });
      });
  }

  function plural(n) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? "игрушка" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "игрушки" : "игрушек";
  }

  function mine() { return data.toys.filter(function (t) { return t.mine; })[0]; }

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
    var my = mine(), n = data.toys.length;
    var hang = el("span", "toy-hang");
    hang.append(pic(my || { shape: 5, color: 1, deco: 3 }, 62));
    var txt = el("span", "toy-txt");
    txt.append(el("b", null, my ? "Твоя игрушка на ёлке" : "Создай свою игрушку!"),
      el("small", null, n ? "Уже " + n + " " + plural(n) + " ›" : "Повесь первую ›"));
    banner.replaceChildren(hang, txt);
  }

  /* ---------- объёмная ёлка: хвоя и места расположены по кругу и крутятся вместе ---------- */
  var COUNTS = [3, 4, 6, 7, 8, 10, 11, 12, 14]; // мест на каждом ярусе, всего 75 (столько же проверяет сервер)
  var SLOTS = [];
  COUNTS.forEach(function (n, level) {
    for (var j = 0; j < n; j++) SLOTS.push({ level: level, a: (j + (level % 2) * 0.5) / n * 6.2832 });
  });
  var TH = 480, TW = 360, rot = 0, needles = null, sprites = null, tree, canvas, nodes = [], sel = -1;
  var half = function (y) { return 14 + (y - 40) / 390 * 156; }; // радиус ёлки на высоте y

  function makeSprites() {
    var seed = 5, rnd = function (a, z) { seed = (seed * 16807) % 2147483647; return a + seed / 2147483647 * (z - a); };
    var twigs = [11, 16, 22].map(function (tone) {
      return [0, 1, 2].map(function () {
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
    var glow = document.createElement("canvas"); glow.width = glow.height = 32;
    var q = glow.getContext("2d"), gr = q.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,246,190,1)"); gr.addColorStop(.3, "rgba(255,205,80,.85)"); gr.addColorStop(1, "rgba(255,180,40,0)");
    q.fillStyle = gr; q.fillRect(0, 0, 32, 32);
    needles = [];
    for (var y = 44; y <= 430; y += 11) {
      var R = half(y) * (.82 + .18 * ((y - 40) / 78 % 1)), n = Math.round(5 + R / 4.5);
      for (var j = 0; j < n; j++) needles.push({ y: y + rnd(-5, 5), a: j / n * 6.2832 + rnd(-.25, .25) + y, r: R * rnd(.55, 1), k: Math.floor(rnd(0, 3)), len: rnd(30, 46) * (.6 + .4 * (y - 40) / 390) });
    }
    for (var i = 0; i < 80; i++) {
      var ly = 70 + 355 * Math.sqrt(rnd(0, 1));
      needles.push({ y: ly, a: rnd(0, 6.3), r: half(ly) * rnd(.85, 1), light: rnd(9, 17) });
    }
    sprites = { twigs: twigs, glow: glow };
  }

  function paint() {
    if (!canvas) return;
    var d = Math.min(window.devicePixelRatio || 1, 2), g = canvas.getContext("2d"), cx = TW / 2;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, TW, TH);
    g.fillStyle = "#6b4226"; g.fillRect(cx - 17, 405, 34, 62);
    g.fillStyle = "#0e3022"; g.beginPath(); g.moveTo(cx, 46); g.lineTo(cx + 132, 424); g.lineTo(cx - 132, 424); g.fill();
    needles.forEach(function (p) { p.z = Math.cos(p.a + rot); });
    needles.slice().sort(function (a, b) { return a.z * a.r - b.z * b.r; }).forEach(function (p) {
      var s = Math.sin(p.a + rot), x = cx + p.r * s, y = p.y + p.r * p.z * .07;
      if (p.light) {
        if (p.z < -.1) return;
        g.drawImage(sprites.glow, x - p.light / 2, y - p.light / 2, p.light, p.light);
        return;
      }
      var ang = Math.PI / 2 - s * 1.05, img = sprites.twigs[p.z < -.25 ? 0 : p.z < .55 ? 1 : 2][p.k];
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.drawImage(img, -p.len * .62, -p.len * .31, p.len, p.len * .625);
      g.restore();
    });
  }

  function place() {
    nodes.forEach(function (n) {
      var s = SLOTS[n.slot], y = 72 + s.level * 43, z = Math.cos(s.a + rot), R = half(y) * .96;
      var k = .72 + .32 * Math.max(0, z), shown = z > -.12;
      n.b.style.transform = "translate(" + (TW / 2 + R * Math.sin(s.a + rot) - 22) + "px," + (y + R * z * .07 - 22) + "px) scale(" + k.toFixed(3) + ")";
      n.b.style.zIndex = 10 + Math.round(z * 9);
      n.b.style.opacity = shown ? Math.min(1, .45 + z).toFixed(2) : 0;
      n.b.style.visibility = shown ? "visible" : "hidden";
    });
  }

  function spin() { paint(); place(); }

  // крутим пальцем или мышью в обе стороны, с разгоном
  function drag(box) {
    var x0 = 0, last = 0, v = 0, moved = false, down = false, raf = 0;
    box.addEventListener("pointerdown", function (e) { down = true; moved = false; x0 = last = e.clientX; v = 0; cancelAnimationFrame(raf); });
    box.addEventListener("pointermove", function (e) {
      if (!down) return;
      if (!moved && Math.abs(e.clientX - x0) < 7) return;
      if (!moved) { moved = true; try { box.setPointerCapture(e.pointerId); } catch (x) {} }
      v = (e.clientX - last) / 120;
      last = e.clientX;
      rot += v;
      spin();
    });
    function up() {
      if (!down) return;
      down = false;
      (function glide() {
        if (Math.abs(v) < .003 || !modal) return;
        v *= .93; rot += v; spin();
        raf = requestAnimationFrame(glide);
      })();
    }
    box.addEventListener("pointerup", up);
    box.addEventListener("pointercancel", up);
    // после прокрутки пальцем нажатие на игрушку не засчитываем
    box.addEventListener("click", function (e) { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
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
        b.append(pic(t, 44));
        b.onclick = function () { about(t); };
      } else {
        b.setAttribute("aria-label", "Свободное место");
        b.textContent = "+";
        b.onclick = function () { choose(i); };
      }
      tree.append(b);
      nodes.push({ slot: i, b: b });
    });
    place();
  }

  function about(t) {
    info.replaceChildren(el("b", null, t.name), el("span", null, t.wish ? " — " + t.wish : ""));
    if (data.admin && t.id && !t.mine) {
      var x = el("button", "toy-del", "Снять");
      x.type = "button";
      x.onclick = function () { send("toy_del", { id: t.id }); };
      info.append(x);
    }
  }

  /* ---------- мастерская: открывается после выбора места ---------- */
  var STYLES = [["glass", "Стекло"], ["plush", "Плюш"], ["comic", "Комикс"], ["retro", "Как в детстве"], ["clay", "Пластилин"], ["gold", "Золото"]];
  var draft, busy = false, info, preview, err, saveBtn, delBtn, editor, hint;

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
      editor.hidden = true;
      renderSlots();
      delBtn.hidden = !mine();
      draft = null;
      hint.textContent = hintText();
      info.textContent = action === "toy_set" ? "Повесил! Твоя игрушка светится." : "";
      if (action === "toy_set") modal.querySelector(".toy-box").scrollTo({ top: 0, behavior: "smooth" });
    }).catch(function (e) {
      (editor.hidden ? info : err).textContent = e.message;
    }).then(function () { busy = false; });
  }

  function hintText() {
    return mine() ? "Крути ёлку. Нажми на «+», чтобы перевесить или сделать новую." : "Крути ёлку и нажми на «+», где повесить игрушку.";
  }

  function choose(i) {
    sel = i;
    renderSlots();
    info.textContent = "";
    var my = mine();
    if (!draft) draft = my ? { mode: my.img ? "ai" : "own", img: my.img, keep: !!my.img, shape: my.shape, color: my.color, deco: my.deco, wish: my.wish, desc: "", style: 0 }
      : { mode: "ai", img: "", shape: 0, color: 0, deco: 3, wish: "", desc: "", style: 0 };
    buildEditor();
    editor.hidden = false;
    editor.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function buildEditor() {
    preview = el("div", "toy-preview");
    err = el("p", "toy-err");
    saveBtn = el("button", "toy-save", mine() ? "Перевесить сюда" : "Повесить сюда");
    saveBtn.type = "button";
    saveBtn.onclick = function () {
      var ai = draft.mode === "ai";
      send("toy_set", { slot: sel, shape: draft.shape, color: draft.color, deco: draft.deco, wish: draft.wish, img: ai && !draft.keep ? draft.img : "", keep: ai && !!draft.keep });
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
        .then(function (img) { draft.img = img; draft.keep = false; showPreview(); })
        .catch(function (e) { err.textContent = e.message; })
        .then(function () { busy = false; gen.disabled = false; gen.textContent = draft.img ? "Нарисовать заново" : "Нарисовать"; });
    };
    var aiBox = el("div");
    aiBox.append(desc, chips("Стиль", STYLES, "style", function (b, s) { b.textContent = s[1]; }), gen);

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
    editor.replaceChildren(el("div", "toy-title", "Моя игрушка"), tabs, preview, aiBox, own, wish, err, saveBtn);
    sync();
  }

  function close() { if (modal) { modal.remove(); modal = null; canvas = null; nodes = []; } }

  function open() {
    close();
    sel = -1;
    draft = null;
    modal = el("div", "toy-modal");
    modal.onclick = function (e) { if (e.target === modal) close(); };
    var box = el("div", "toy-box");
    var head = el("div", "toy-head");
    var x = el("button", "toy-x", "✕");
    x.type = "button";
    x.setAttribute("aria-label", "Закрыть");
    x.onclick = close;
    head.append(el("b", null, "Наша ёлка"), x);
    hint = el("p", "toy-hint", hintText());
    tree = el("div", "toy-tree");
    canvas = el("canvas");
    tree.append(canvas, el("div", "toy-top", "★"));
    info = el("p", "toy-info");
    editor = el("div");
    editor.hidden = true;
    delBtn = el("button", "toy-del", "Снять мою игрушку");
    delBtn.type = "button";
    delBtn.hidden = !mine();
    delBtn.onclick = function () { send("toy_del"); };
    box.append(head, hint, tree, info, editor, delBtn);
    modal.append(box);
    document.body.append(modal);
    TW = Math.min(tree.clientWidth, 360);
    tree.style.width = TW + "px";
    var d = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = TW * d;
    canvas.height = TH * d;
    if (!needles) makeSprites();
    var my = mine();
    if (my) rot = -SLOTS[my.slot].a; // своя игрушка сразу спереди
    drag(tree);
    renderSlots();
    paint();
    // пока окно было закрыто, могли повесить новые игрушки
    call("toys").then(function (j) { data = j; renderBanner(); if (modal) { renderSlots(); delBtn.hidden = !mine(); } }).catch(function () {});
  }

  var css = document.createElement("style");
  css.textContent =
    ".toy-ban{display:flex;align-items:center;gap:14px;width:100%;margin:-4px 0 10px;padding:0 16px;border:0;background:none;color:var(--text);font:inherit;text-align:left;cursor:pointer}" +
    ".toy-hang{position:relative;flex:none;width:62px;height:70px;transform-origin:50% -26px;animation:toy-swing 3.4s ease-in-out infinite}" +
    ".toy-hang::before{content:'';position:absolute;left:30px;top:-26px;width:2px;height:31px;background:repeating-linear-gradient(#e8334a 0 4px,#fff 4px 8px)}" +
    ".toy-hang svg,.toy-hang img{position:relative;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))}" +
    ".toy-txt b{display:block;font-size:17px}.toy-txt small{color:var(--muted);font-size:14px}" +
    ".toy-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6)}" +
    ".toy-box{width:100%;max-width:520px;max-height:90%;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding:16px 16px calc(20px + env(safe-area-inset-bottom,0px) + var(--tg-safe-area-inset-bottom,0px));border-radius:24px 24px 0 0;background:var(--bg);color:var(--text)}" +
    ".toy-head{display:flex;align-items:center;justify-content:space-between;font-size:19px;margin-bottom:8px}" +
    ".toy-x{width:36px;height:36px;border:0;border-radius:12px;background:var(--card);color:var(--text);font-size:15px}" +
    ".toy-tree{position:relative;height:480px;margin:6px auto 0;width:100%;border-radius:20px;overflow:hidden;background:radial-gradient(1.5px 1.5px at 12% 18%,#fff,transparent),radial-gradient(1px 1px at 82% 12%,#fff,transparent),radial-gradient(1.5px 1.5px at 90% 40%,#cfe0ff,transparent),radial-gradient(1px 1px at 8% 52%,#fff,transparent),radial-gradient(1px 1px at 68% 26%,#fff,transparent),radial-gradient(1.5px 1.5px at 28% 8%,#cfe0ff,transparent),linear-gradient(#0a1240,#141c52 60%,#1d2a5e);touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none}" +
    ".toy-tree canvas{position:absolute;left:0;top:0;width:100%;height:100%}" +
    ".toy-top{position:absolute;left:0;right:0;top:22px;text-align:center;font-size:34px;line-height:1;color:#ffd34d;text-shadow:0 0 14px #ffb300;z-index:20;pointer-events:none}" +
    ".toy-on{position:absolute;left:0;top:0;width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer}" +
    ".toy-on svg,.toy-on img{display:block;pointer-events:none;filter:drop-shadow(0 4px 5px rgba(0,0,0,.45))}" +
    ".toy-on.my svg,.toy-on.my img{filter:drop-shadow(0 0 7px #ffd34d) drop-shadow(0 0 3px #fff)}" +
    ".toy-on.free{width:34px;height:34px;margin:5px;border-radius:50%;background:rgba(60,150,255,.55);box-shadow:inset 0 0 8px #bfe0ff,0 0 8px rgba(80,170,255,.6);color:#fff;font:300 22px/34px system-ui}" +
    ".toy-on.free.sel{background:#ffb300;box-shadow:0 0 0 3px #fff,0 0 16px #ffd34d}" +
    ".toy-hint{margin:0;text-align:center;font-size:13px;color:var(--muted)}" +
    ".toy-tabs{display:flex;gap:8px;margin:8px 0}.toy-tab{flex:1;padding:10px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit;font-size:14px}.toy-tab.on{border-color:var(--accent)}" +
    ".toy-empty{display:flex;align-items:center;height:120px;color:var(--muted);font-size:13px}" +
    ".toy-gen{width:100%;margin-top:12px;padding:12px;border:2px solid var(--accent);border-radius:14px;background:none;color:var(--text);font:inherit;font-weight:700}.toy-gen:disabled,.toy-save:disabled{opacity:.5}" +
    ".toy-info{min-height:22px;margin:10px 0 4px;text-align:center;font-size:14px;overflow-wrap:anywhere}" +
    ".toy-title{margin:14px 0 2px;font-weight:700;font-size:17px}.toy-preview{display:flex;justify-content:center}" +
    ".toy-label{margin:10px 0 6px;color:var(--muted);font-size:13px}.toy-row{display:flex;flex-wrap:wrap;gap:8px}" +
    ".toy-chip{min-width:44px;min-height:44px;padding:4px 10px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit;font-size:14px}" +
    ".toy-chip.dot{width:38px;min-width:38px;height:38px;min-height:38px;padding:0;border-radius:50%}" +
    ".toy-chip.on{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}" +
    ".toy-wish{width:100%;box-sizing:border-box;margin:14px 0 0;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit}" +
    ".toy-err{margin:6px 0;color:var(--red);font-size:13px}" +
    ".toy-save{margin-top:6px;width:100%;padding:13px;border:0;border-radius:14px;background:var(--accent);color:#fff;font:inherit;font-weight:700}" +
    ".toy-del{display:block;margin:8px auto 0;padding:6px 10px;border:0;background:none;color:var(--red);font:inherit;font-size:14px}.toy-del[hidden]{display:none}" +
    "@keyframes toy-swing{0%,100%{rotate:-5deg}50%{rotate:5deg}}" +
    "@media (prefers-reduced-motion:reduce){.toy-hang{animation:none}}";
  document.head.append(css);

  // без входа (или без связи) игрушки просто не показываются
  call("toys").then(function (j) { data = j; renderBanner(); }).catch(function () {});
})();

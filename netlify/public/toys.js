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
          if (!r.ok || !j.toys) throw new Error(j.error || "Не получилось");
          return j;
        });
      });
  }

  function plural(n) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? "игрушка" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "игрушки" : "игрушек";
  }

  function mine() { return data.toys.filter(function (t) { return t.mine; })[0]; }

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
    var pic = el("span", "toy-hang");
    pic.innerHTML = svg(my || { shape: 5, color: 1, deco: 3 }, 62);
    var txt = el("span", "toy-txt");
    txt.append(el("b", null, my ? "Твоя игрушка на ёлке" : "Создай свою игрушку!"),
      el("small", null, n ? "Уже " + n + " " + plural(n) + " ›" : "Повесь первую ›"));
    banner.replaceChildren(pic, txt);
  }

  /* ---------- общая ёлка и мастерская ---------- */
  function renderTree(box, info) {
    var list = data.toys, rows = [], left = list.length, cap = 1;
    while (left > 0) { var k = Math.min(cap, left, 6); rows.push(k); left -= k; cap++; }
    var h = Math.max(300, rows.length * 56 + 110);
    var tree = el("div", "toy-tree");
    tree.style.height = h + "px";
    tree.append(el("div", "toy-crown"), el("div", "toy-top", "★"));
    var i = 0;
    rows.forEach(function (k, r) {
      var y = 58 + r * ((h - 120) / Math.max(rows.length, 4));
      var span = Math.min(84, (y + 40) / h * 92); // ширина ёлки на этой высоте, %
      for (var j = 0; j < k; j++, i++) {
        (function (t) {
          var b = el("button", "toy-on" + (t.mine ? " my" : ""));
          b.type = "button";
          b.setAttribute("aria-label", "Игрушка: " + t.name);
          b.innerHTML = svg(t, 44);
          b.style.left = "calc(" + (50 + ((j + 0.5) / k - 0.5) * span) + "% - 22px)";
          b.style.top = (y + (j % 2) * 14) + "px";
          b.style.animationDelay = -(i % 7) * 0.45 + "s";
          b.onclick = function () {
            info.replaceChildren(el("b", null, t.name), el("span", null, t.wish ? " — " + t.wish : ""));
            if (data.admin && t.id && !t.mine) {
              var x = el("button", "toy-del", "Снять");
              x.type = "button";
              x.onclick = function () { send("toy_del", { id: t.id }); };
              info.append(x);
            }
          };
          tree.append(b);
        })(list[i]);
      }
    });
    box.replaceChildren(tree);
  }

  var draft, busy = false, treeBox, info, preview, err, saveBtn, delBtn;

  function chips(title, items, key, paint) {
    var wrap = el("div", "toy-row");
    items.forEach(function (it, i) {
      var b = el("button", "toy-chip" + (draft[key] === i ? " on" : ""));
      b.type = "button";
      paint(b, it, i);
      b.onclick = function () {
        draft[key] = i;
        [].forEach.call(wrap.children, function (c, n) { c.classList.toggle("on", n === i); });
        showPreview();
      };
      wrap.append(b);
    });
    var f = document.createDocumentFragment();
    f.append(el("div", "toy-label", title), wrap);
    return f;
  }

  function showPreview() { preview.innerHTML = svg(draft, 96); }

  function send(action, extra) {
    if (busy) return;
    busy = true;
    err.textContent = "";
    call(action, extra).then(function (j) {
      data = j;
      renderBanner();
      if (!modal) return;
      renderTree(treeBox, info);
      var my = mine();
      info.textContent = action === "toy_set" ? "Повесил! Найди свою по свечению." : "Нажми на игрушку, чтобы узнать, чья она.";
      saveBtn.textContent = my ? "Перевесить" : "Повесить на ёлку";
      delBtn.hidden = !my;
      if (action === "toy_set") modal.querySelector(".toy-box").scrollTo({ top: 0, behavior: "smooth" });
    }).catch(function (e) { err.textContent = e.message; }).then(function () { busy = false; });
  }

  function close() { if (modal) { modal.remove(); modal = null; } }

  function open() {
    close();
    var my = mine();
    draft = my ? { shape: my.shape, color: my.color, deco: my.deco, wish: my.wish } : { shape: 0, color: 0, deco: 3, wish: "" };
    modal = el("div", "toy-modal");
    modal.onclick = function (e) { if (e.target === modal) close(); };
    var box = el("div", "toy-box");
    var head = el("div", "toy-head");
    var x = el("button", "toy-x", "✕");
    x.type = "button";
    x.setAttribute("aria-label", "Закрыть");
    x.onclick = close;
    head.append(el("b", null, "Наша ёлка"), x);
    treeBox = el("div");
    info = el("p", "toy-info", "Нажми на игрушку, чтобы узнать, чья она.");
    preview = el("div", "toy-preview");
    var wish = el("input", "toy-wish");
    wish.maxLength = 60;
    wish.placeholder = "Пожелание всем (необязательно)";
    wish.value = draft.wish;
    wish.oninput = function () { draft.wish = wish.value; };
    err = el("p", "toy-err");
    saveBtn = el("button", "toy-save", my ? "Перевесить" : "Повесить на ёлку");
    saveBtn.type = "button";
    saveBtn.onclick = function () { send("toy_set", draft); };
    delBtn = el("button", "toy-del", "Снять мою игрушку");
    delBtn.type = "button";
    delBtn.hidden = !my;
    delBtn.onclick = function () { send("toy_del"); };
    box.append(head, treeBox, info, el("div", "toy-title", "Моя игрушка"), preview,
      chips("Форма", SHAPES, "shape", function (b, s, i) { b.innerHTML = svg({ shape: i, color: 7, deco: 0 }, 34); b.title = s[0]; b.setAttribute("aria-label", s[0]); }),
      chips("Цвет", COLORS, "color", function (b, c) { b.classList.add("dot"); b.style.background = c; b.setAttribute("aria-label", "Цвет " + c); }),
      chips("Узор", DECOS, "deco", function (b, name) { b.textContent = name; }),
      wish, err, saveBtn, delBtn);
    modal.append(box);
    document.body.append(modal);
    renderTree(treeBox, info);
    showPreview();
    // пока окно было закрыто, могли повесить новые игрушки
    call("toys").then(function (j) { data = j; renderBanner(); if (modal) { renderTree(treeBox, info); delBtn.hidden = !mine(); } }).catch(function () {});
  }

  var css = document.createElement("style");
  css.textContent =
    ".toy-ban{display:flex;align-items:center;gap:14px;width:100%;margin:-4px 0 10px;padding:0 16px;border:0;background:none;color:var(--text);font:inherit;text-align:left;cursor:pointer}" +
    ".toy-hang{position:relative;flex:none;width:62px;height:70px;transform-origin:50% -26px;animation:toy-swing 3.4s ease-in-out infinite}" +
    ".toy-hang::before{content:'';position:absolute;left:30px;top:-26px;width:2px;height:31px;background:repeating-linear-gradient(#e8334a 0 4px,#fff 4px 8px)}" +
    ".toy-hang svg{position:relative;filter:drop-shadow(0 6px 8px rgba(0,0,0,.35))}" +
    ".toy-txt b{display:block;font-size:17px}.toy-txt small{color:var(--muted);font-size:14px}" +
    ".toy-modal{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.6)}" +
    ".toy-box{width:100%;max-width:520px;max-height:90%;overflow-y:auto;overscroll-behavior:contain;box-sizing:border-box;padding:16px 16px calc(20px + env(safe-area-inset-bottom,0px) + var(--tg-safe-area-inset-bottom,0px));border-radius:24px 24px 0 0;background:var(--bg);color:var(--text)}" +
    ".toy-head{display:flex;align-items:center;justify-content:space-between;font-size:19px;margin-bottom:8px}" +
    ".toy-x{width:36px;height:36px;border:0;border-radius:12px;background:var(--card);color:var(--text);font-size:15px}" +
    ".toy-tree{position:relative}" +
    ".toy-crown{position:absolute;inset:18px 2% 26px;background:#0d3326 url(/fir.webp) 0 0/300px auto;clip-path:polygon(50% 0,64% 22%,58% 22%,77% 47%,68% 46%,90% 74%,80% 73%,100% 100%,0 100%,20% 73%,10% 74%,32% 46%,23% 47%,42% 22%,36% 22%)}" +
    ".toy-tree::after{content:'';position:absolute;bottom:0;left:calc(50% - 14px);width:28px;height:28px;background:#6b4226;border-radius:0 0 6px 6px}" +
    ".toy-top{position:absolute;left:0;right:0;top:-4px;text-align:center;font-size:34px;line-height:1;color:#ffd34d;text-shadow:0 0 14px #ffb300}" +
    ".toy-on{position:absolute;width:44px;height:44px;padding:0;border:0;background:none;cursor:pointer;transform-origin:50% 4px;animation:toy-swing 3.4s ease-in-out infinite}" +
    ".toy-on.my{filter:drop-shadow(0 0 7px #ffd34d) drop-shadow(0 0 3px #fff)}" +
    ".toy-info{min-height:22px;margin:10px 0 4px;text-align:center;font-size:14px;overflow-wrap:anywhere}" +
    ".toy-title{margin:14px 0 2px;font-weight:700;font-size:17px}.toy-preview{display:flex;justify-content:center}" +
    ".toy-label{margin:10px 0 6px;color:var(--muted);font-size:13px}.toy-row{display:flex;flex-wrap:wrap;gap:8px}" +
    ".toy-chip{min-width:44px;min-height:44px;padding:4px 10px;border:2px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit;font-size:14px}" +
    ".toy-chip.dot{width:38px;min-width:38px;height:38px;min-height:38px;padding:0;border-radius:50%}" +
    ".toy-chip.on{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent)}" +
    ".toy-wish{width:100%;box-sizing:border-box;margin:14px 0 0;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--card);color:var(--text);font:inherit}" +
    ".toy-err{margin:6px 0;color:var(--red);font-size:13px}" +
    ".toy-save{width:100%;padding:13px;border:0;border-radius:14px;background:var(--accent);color:#fff;font:inherit;font-weight:700}" +
    ".toy-del{display:block;margin:8px auto 0;padding:6px 10px;border:0;background:none;color:var(--red);font:inherit;font-size:14px}.toy-del[hidden]{display:none}" +
    "@keyframes toy-swing{0%,100%{rotate:-5deg}50%{rotate:5deg}}" +
    "@media (prefers-reduced-motion:reduce){.toy-hang,.toy-on{animation:none}}";
  document.head.append(css);

  // без входа (или без связи) игрушки просто не показываются
  call("toys").then(function (j) { data = j; renderBanner(); }).catch(function () {});
})();

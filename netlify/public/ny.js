/* Таймер до Нового года (по Новосибирску). Весь декабрь — отсчёт, 1 января — поздравление, дальше не показывается.
   <script src="/ny.js" data-where="cabinet">  — вместо блока с текущей парой
   <script src="/ny.js" data-where="schedule"> — окно поверх расписания и строчка над кнопкой ёлки */
(function () {
  "use strict";
  var where = document.currentScript.dataset.where;
  var nsk = new Date(Date.now() + 7 * 3600e3);
  var month = nsk.getUTCMonth(), day = nsk.getUTCDate();
  var year = month === 0 ? nsk.getUTCFullYear() - 1 : nsk.getUTCFullYear();
  if (!(month === 11 || (month === 0 && day === 1))) return;
  var target = Date.UTC(year, 11, 31, 17); // 1 января 00:00 НСК

  var css = document.createElement("style");
  css.textContent =
    ".ny{display:block;width:100%;border:0;font:inherit;color:#fff;text-align:center;border-radius:20px;padding:14px 12px 12px;margin:0 0 14px;" +
    "background:linear-gradient(140deg,#c31f3a,#7a1030 55%,#14532d);box-shadow:0 10px 26px rgba(195,31,58,.35),inset 0 0 0 1.5px rgba(255,214,110,.55)}" +
    ".ny-t{font-weight:800;font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#ffe08a;margin-bottom:10px}" +
    ".ny-r{display:flex;justify-content:center;gap:8px;perspective:420px}" +
    ".ny-c{flex:1;max-width:84px;min-width:0}" +
    ".ny-n{display:block;position:relative;overflow:hidden;border-radius:12px;padding:8px 0;font-size:30px;font-weight:900;line-height:1.1;font-variant-numeric:tabular-nums;" +
    "background:#12141c;color:#fff;box-shadow:0 4px 0 rgba(0,0,0,.35);transform-origin:50% 0}" +
    ".ny-n::after{content:'';position:absolute;left:0;right:0;top:50%;height:1.5px;background:rgba(0,0,0,.55)}" +
    ".ny-l{display:block;margin-top:8px;font-size:11px;font-weight:700;text-transform:uppercase;opacity:.85}" +
    ".ny-n.hit{animation:ny-hit .42s cubic-bezier(.18,1.9,.35,1)}" +
    "@keyframes ny-hit{0%{transform:rotateX(-95deg) scale(1.18);color:#ffe08a;background:#ff2e4d}45%{background:#8f1530}100%{transform:none}}" +
    ".ny-hello{font-size:26px;font-weight:900;color:#ffe08a;padding:8px 0;animation:ny-drop .5s cubic-bezier(.18,1.8,.35,1) both}" +
    "@keyframes ny-drop{from{transform:translateY(-60px) scale(1.6);opacity:0}}" +
    ".ny-w{position:fixed;inset:0;z-index:150;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(5,7,16,.86);animation:ny-fade .15s steps(3) both}" +
    "@keyframes ny-fade{from{opacity:0}}" +
    ".ny-w .ny{max-width:420px;margin:0;padding:26px 14px 18px;border-radius:28px;animation:ny-slam .45s cubic-bezier(.16,1.7,.3,1) both}" +
    "@keyframes ny-slam{from{transform:scale(2.2) rotate(-7deg);opacity:0}}" +
    ".ny-w .ny-t{font-size:20px;margin-bottom:18px}.ny-w .ny-n{font-size:40px;padding:14px 0}" +
    ".ny-w .ny-c{animation:ny-drop .42s cubic-bezier(.18,1.9,.35,1) both}" +
    ".ny-w .ny-c:nth-child(1){animation-delay:.18s}.ny-w .ny-c:nth-child(2){animation-delay:.26s}.ny-w .ny-c:nth-child(3){animation-delay:.34s}.ny-w .ny-c:nth-child(4){animation-delay:.42s}" +
    ".ny-last .ny-c:first-child{display:none}.ny-last .ny-c{max-width:104px}.ny .ny-n{transition:font-size .2s}.ny.ny-last .ny-n{font-size:40px}.ny-w .ny.ny-last .ny-n{font-size:52px}" +
    ".ny-x{margin-top:22px;border:0;border-radius:14px;padding:13px 34px;font:inherit;font-weight:800;background:#ffe08a;color:#4a0d1c}" +
    "@media (prefers-reduced-motion:reduce){.ny-n.hit,.ny-w,.ny-w .ny,.ny-w .ny-c,.ny-hello{animation:none}}";
  document.head.appendChild(css);

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function word(n, a, b, c) {
    var d = n % 10, h = n % 100;
    return d === 1 && h !== 11 ? a : d >= 2 && d <= 4 && (h < 12 || h > 14) ? b : c;
  }
  var timers = [];
  function make(tag) {
    var box = el(tag, "ny"), title = el("div", "ny-t"), row = el("div", "ny-r"), cells = [];
    for (var i = 0; i < 4; i++) {
      var c = el("div", "ny-c"), n = el("span", "ny-n"), l = el("span", "ny-l");
      c.append(n, l);
      row.append(c);
      cells.push({ n: n, l: l });
    }
    box.append(title, row);
    timers.push({ box: box, title: title, row: row, cells: cells, done: false });
    return box;
  }
  function tick() {
    var left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
    var v = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60];
    var w = [word(v[0], "день", "дня", "дней"), word(v[1], "час", "часа", "часов"), "мин", "сек"];
    timers.forEach(function (t) {
      if (!left) {
        if (t.done) return;
        t.done = true;
        t.title.textContent = "🎄 " + (year + 1) + " 🎄";
        t.row.replaceWith(el("div", "ny-hello", "С Новым годом!"));
        return;
      }
      t.title.textContent = "До Нового года";
      t.box.classList.toggle("ny-last", !v[0]); // последние сутки: без дней, цифры крупнее
      t.cells.forEach(function (c, i) {
        var s = String(v[i]).padStart(2, "0");
        c.l.textContent = w[i];
        if (c.n.textContent === s) return;
        var first = !c.n.textContent;
        c.n.textContent = s;
        if (first) return;
        c.n.classList.remove("hit");
        void c.n.offsetWidth; // перезапустить анимацию
        c.n.classList.add("hit");
      });
    });
  }

  if (where === "cabinet") {
    var now = document.getElementById("now");
    if (!now) return;
    window.ReyNY = true; // renderNow() прячет блок с парой
    now.hidden = true;
    var card = make("button");
    card.type = "button";
    card.id = "ny-card";
    card.onclick = function () { var s = document.getElementById("go-schedule"); if (s) s.click(); };
    now.before(card);
  } else {
    var header = document.querySelector("header");
    if (header) {
      var line = make("div");
      line.id = "ny-card";
      line.style.cssText = "margin:12px 12px 10px;width:auto";
      var place = function () {
        var ban = document.querySelector(".toy-ban");
        if (ban && ban.previousElementSibling !== line) ban.before(line);
      };
      header.after(line);
      place();
      new MutationObserver(function () { place(); }).observe(header.parentNode, { childList: true });
    }
    // окно поверх расписания: «Скрыть» убирает только до следующего открытия
    var wrap = el("div", "ny-w"), big = make("div"), x = el("button", "ny-x", "Скрыть");
    x.type = "button";
    x.onclick = function () { wrap.remove(); };
    big.append(x);
    wrap.append(big);
    document.body.append(wrap);
  }
  tick();
  setInterval(tick, 250);
})();

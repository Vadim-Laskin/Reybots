/* Мини-реклама при входе в расписание и кабинет (в играх этого файла нет).
   «Скрыть» — до следующего захода, «Больше не показывать» — эту рекламу никогда, новые будут показываться. */
(function () {
  "use strict";
  var KEY = "ad-hidden"; // что скрыли в этом заходе: переходы расписание ↔ кабинет перезагружают страницу

  function call(action, extra) {
    var tg = window.Telegram && Telegram.WebApp, session = "";
    try { session = (window.ReyApp && ReyApp.session && ReyApp.session()) || ""; } catch (e) {}
    var initData = (tg && tg.initData) || "";
    if (!initData && !session) return Promise.reject(new Error("Нет входа"));
    var body = Object.assign({ action: action, initData: initData, session: session }, extra || {});
    return fetch("/.netlify/functions/cabinet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }
  function hidden() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch (e) { return []; }
  }
  function hide(id) {
    try { sessionStorage.setItem(KEY, JSON.stringify(hidden().concat(id))); } catch (e) {}
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // раздел: в кабинете нажимаем его плитку, с расписания переходим в кабинет с ?go=
  function goSection(to) {
    var cab = location.pathname.indexOf("/cabinet") === 0;
    if (to === "schedule") {
      if (cab) location.href = "/";
      return;
    }
    if (!cab) return location.replace("/cabinet/?go=" + encodeURIComponent(to));
    var b = document.querySelector(to === "tree" ? ".toy-ban" : "#go-" + to);
    if (b && getComputedStyle(b).display !== "none") b.click();
  }
  function goLink(url) {
    var tg = window.Telegram && Telegram.WebApp;
    if (tg && tg.initData) {
      if (/^https:\/\/t\.me\//i.test(url)) tg.openTelegramLink(url);
      else tg.openLink(url);
    } else location.href = url;
  }

  var never_ = []; // «больше не показывать», отмеченные за этот заход

  function show(ad, next) {
    var css = el("style");
    css.textContent =
      ".rad{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(5,7,16,.78);animation:rad-in .3s ease both}" +
      ".rad-box{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;max-width:340px;max-height:100%}" +
      ".rad-pic{position:relative;display:flex;justify-content:center;min-height:0}" +
      // картинку нельзя сохранить: долгое нажатие и перетаскивание до неё не доходят
      ".rad,.rad *{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}.rad-pic img{pointer-events:none;-webkit-user-drag:none}" +
      ".rad-pic img{display:block;max-width:100%;max-height:62vh;border-radius:22px;box-shadow:0 16px 40px rgba(0,0,0,.5)}" +
      ".rad-x{position:absolute;top:8px;right:8px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(0,0,0,.6);color:#fff;font-size:15px;cursor:pointer}" +
      ".rad-go{width:100%;padding:13px;border:0;border-radius:16px;background:#8b7bff;color:#fff;font:700 16px/1.2 system-ui,sans-serif;cursor:pointer}" +
      ".rad-never{padding:8px;border:0;background:none;color:#c3c7d8;font:14px/1.2 system-ui,sans-serif;text-decoration:underline;cursor:pointer}" +
      "@keyframes rad-in{from{opacity:0}}";
    var wrap = el("div", "rad"), box = el("div", "rad-box"), pic = el("div", "rad-pic");
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", "Реклама");
    var close = function () { hide(ad.id); wrap.remove(); css.remove(); };
    var skip = function () { close(); next(); }; // закрыли — показываем следующую
    var img = el("img");
    img.alt = "Реклама";
    img.draggable = false;
    wrap.oncontextmenu = function (e) { e.preventDefault(); };
    var x = el("button", "rad-x", "✕");
    x.type = "button";
    x.setAttribute("aria-label", "Скрыть");
    x.onclick = skip;
    pic.append(img, x);
    box.append(pic);
    if (ad.button) {
      var go = el("button", "rad-go", ad.button);
      go.type = "button";
      go.onclick = function () {
        close();
        if (ad.url) goLink(ad.url);
        else goSection(ad.section);
      };
      box.append(go);
    }
    var never = el("button", "rad-never", "Больше не показывать");
    never.type = "button";
    never.onclick = function () {
      never_.push(ad.id);
      call("ad_off", { ids: never_ }).catch(function () {});
      skip();
    };
    box.append(never);
    wrap.append(box);
    wrap.onclick = function (e) { if (e.target === wrap) skip(); };
    // показываем, только когда картинка загрузилась: без неё пустое затемнение не нужно
    img.onload = function () { document.head.append(css); document.body.append(wrap); };
    img.onerror = next;
    img.src = "/.netlify/functions/news-img?id=" + encodeURIComponent(ad.img);
  }

  // пришли по ссылке прямо на ёлку — не перекрываем её
  var tg = window.Telegram && Telegram.WebApp;
  if ((tg && tg.initDataUnsafe && tg.initDataUnsafe.start_param === "tree") || /[?&](tree=1|go=)/.test(location.search)) return;
  call("ad_get", { skip: hidden() }).then(function (j) {
    var list = j.ads || []; // заблокированным сервер ничего не отдаёт
    (function next() {
      var ad = list.shift();
      if (ad) show(ad, next);
    })();
  }).catch(function () {});
})();

/* Заглушка для заблокированных админом на страницах вне кабинета: <script src="/block.js" data-section="games"> */
(function () {
  "use strict";
  var section = document.currentScript.dataset.section;
  var tg = window.Telegram && Telegram.WebApp, session = "";
  try { session = (window.ReyApp && ReyApp.session && ReyApp.session()) || ""; } catch (e) {}
  var initData = (tg && tg.initData) || "";
  if (!initData && !session) return;
  fetch("/.netlify/functions/cabinet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "info", initData: initData, session: session }) })
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j.banned && (j.blocks || []).indexOf(section) < 0) return;
      var w = document.createElement("div");
      w.setAttribute("role", "alertdialog");
      w.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:#0e1014;color:#eceef5;font:16px/1.4 system-ui,sans-serif";
      var b = document.createElement("b"), s = document.createElement("span");
      b.style.fontSize = "22px";
      b.textContent = j.banned ? "Доступ заблокирован" : "Раздел закрыт";
      s.textContent = "Так решил админ. Если это ошибка, напиши ему.";
      w.append(b, s);
      if (!j.banned && section !== "cabinet") {
        var back = document.createElement("button");
        back.textContent = "В кабинет";
        back.style.cssText = "margin-top:10px;padding:12px 22px;border:0;border-radius:14px;background:#8b7bff;color:#fff;font:700 16px system-ui,sans-serif";
        back.onclick = function () { location.replace("/cabinet/"); };
        w.append(back);
      }
      document.body.append(w);
    })
    .catch(function () {});
})();

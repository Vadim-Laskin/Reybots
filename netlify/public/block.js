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
      var mine = (j.blocks || []).indexOf(section) >= 0, reason = (j.closed || {})[section];
      if (!j.banned && !mine && !reason) return;
      var to = j.banned || mine ? j.blockTo : reason.to;
      var till = to ? new Date(to).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
      var w = document.createElement("div");
      w.setAttribute("role", "alertdialog");
      w.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:#0e1014;color:#eceef5;font:16px/1.4 system-ui,sans-serif";
      var ic = document.createElement("div");
      ic.style.cssText = "width:84px;height:84px;margin-bottom:12px;display:flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;background:linear-gradient(140deg,#ff7a85,#e0334c);box-shadow:0 0 0 12px rgba(255,93,108,.14),0 12px 30px rgba(224,51,76,.45)";
      ic.innerHTML = '<svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="10.5" width="16" height="10.5" rx="3"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.4" fill="currentColor"/></svg>';
      w.append(ic);
      var b = document.createElement("b"), s = document.createElement("span");
      b.style.fontSize = "22px";
      b.textContent = j.banned ? "Доступ заблокирован" : mine ? "Раздел заблокирован" : "Раздел временно закрыт";
      s.textContent = j.banned || mine ? "Так решил админ. Если это ошибка, напиши ему." + (till ? "\nОткроется " + till : "")
        : [reason.reason && "Причина: " + reason.reason, till ? "Откроется " + till : !reason.reason && "Скоро откроем."].filter(Boolean).join("\n");
      s.style.whiteSpace = "pre-line";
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

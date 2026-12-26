/* Админка: мини-реклама. Использует $, el, api, fail, note, ask, show из index.html */
(function () {
  "use strict";
  const TO = [
    ["link", "Кнопка ведёт по ссылке"], ["schedule", "Расписание"], ["news", "Новости"], ["bells", "Расписание звонков"],
    ["mine", "Мои звуки"], ["ideas", "Улучшения"], ["hw", "Домашка"], ["mat", "Информатика"], ["bd", "День рождения"],
    ["knights", "Реестр"], ["games", "Игры"], ["tree", "Ёлка"],
  ];
  const src = (id) => "/.netlify/functions/news-img?id=" + id;
  let img = "", busy = false;

  const to = $("#ad-to");
  TO.forEach(([v, t]) => { const o = el("option", null, v === "link" ? t : "Раздел: " + t); o.value = v; to.append(o); });
  to.onchange = () => ($("#ad-url").hidden = to.value !== "link" || !$("#ad-btn").value.trim());
  $("#ad-btn").oninput = () => { to.hidden = !$("#ad-btn").value.trim(); to.onchange(); };

  function reset() {
    img = "";
    $("#ad-prev").hidden = true;
    $("#ad-btn").value = $("#ad-url").value = $("#ad-file").value = "";
    to.value = "link";
    $("#ad-btn").oninput();
    $("#ad-save").disabled = true;
  }

  $("#ad-file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      note("#ok", "Загружаю картинку…", 1500);
      const j = await api("news_img", { data: cv.toDataURL("image/jpeg", 0.85).split(",")[1] });
      img = j.url.split("id=")[1];
      $("#ad-prev").src = j.url;
      $("#ad-prev").hidden = false;
      $("#ad-save").disabled = false;
    } catch (err) { fail(err); }
  };

  function render(items) {
    const box = $("#ad-list");
    box.replaceChildren();
    if (!items.length) box.append(el("div", "muted", "Реклам пока нет."));
    items.forEach((a, i) => {
      const c = el("div", "card"), row = el("div", "row"), left = el("div");
      const pic = el("img");
      pic.src = src(a.img); pic.alt = ""; pic.loading = "lazy";
      pic.style.cssText = "width:56px;height:80px;object-fit:cover;border-radius:10px;flex:none";
      const where = !a.button ? "Без кнопки" : `«${a.button}» → ${a.url || (TO.find((t) => t[0] === a.section) || [])[1]}`;
      left.style.cssText = "flex:1;min-width:0;overflow-wrap:anywhere";
      left.append(el("b", null, `${i + 1}. ${a.on ? "Показывается" : "Выключена"}`), el("div", "muted", where));
      const act = (action, extra) => async () => {
        try { render((await api(action, { id: a.id, ...extra })).items); } catch (err) { fail(err); }
      };
      const btns = el("div", "btns");
      const tog = el("button", "link", a.on ? "Выключить" : "Включить");
      tog.onclick = act("ad_toggle");
      const del = el("button", "link", "Удалить");
      del.onclick = () => ask("Удалить эту рекламу?", act("ad_del"));
      const up = el("button", "link", "↑ Выше"), down = el("button", "link", "↓ Ниже");
      up.disabled = i === 0;
      down.disabled = i === items.length - 1;
      up.onclick = act("ad_move", { up: true });
      down.onclick = act("ad_move", { up: false });
      [up, down].forEach((b) => (b.style.opacity = b.disabled ? ".35" : ""));
      btns.style.flexWrap = "wrap";
      btns.append(up, down, tog, del);
      btns.style.cssText = "justify-content:flex-end;margin-top:8px";
      row.append(pic, left);
      c.append(row, btns);
      box.append(c);
    });
  }

  $("#ad-save").onclick = async () => {
    if (busy || !img) return;
    busy = true;
    try {
      const j = await api("ad_save", { img, button: $("#ad-btn").value, section: to.value === "link" ? "" : to.value, url: $("#ad-url").value });
      reset();
      render(j.items);
      note("#ok", "Опубликовано", 2000);
    } catch (err) { fail(err); }
    busy = false;
  };

  window.ReyAds = {
    async open() {
      reset();
      show("ads");
      try { render((await api("ad_list")).items); } catch (err) { fail(err); }
    },
  };
})();

/* Админка: профиль участника. Использует $, el, api, fail, note, ask, show, openUsers из index.html */
(function () {
  "use strict";
  const NAMES = {
    schedule: "Расписание", news: "Новости", bells: "Расписание звонков", mine: "Мои звуки", ideas: "Улучшения", hw: "Домашка",
    mat: "Информатика", bd: "День рождения", knights: "Реестр", games: "Игры", tree: "Ёлка", cat: "Мурзик (ИИ)", player: "Плеер", lehi: "Имена Лёхи",
  };
  let cur = 0;

  const fmt = (ms) => new Date(ms).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const periodText = (p) => [p.from > Date.now() && "с " + fmt(p.from), p.to && "до " + fmt(p.to)].filter(Boolean).join(" ") || "бессрочно";
  // два необязательных поля «С» и «До»; value() отдаёт метки времени в мс
  function periodFields(from, to, change) {
    const box = el("div");
    const local = (ms) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
    const [a, b] = [["С (пусто — сразу)", from], ["До (пусто — пока не откроешь)", to]].map(([label, v]) => {
      const i = el("input");
      i.type = "datetime-local";
      i.value = local(v);
      i.setAttribute("aria-label", label);
      if (change) i.onchange = change;
      box.append(el("div", "muted", label), i);
      return i;
    });
    box.value = () => ({ from: a.value ? new Date(a.value).getTime() : undefined, to: b.value ? new Date(b.value).getTime() : undefined });
    return box;
  }

  function renderClosed(closed) {
    const box = $("#closed-body");
    box.replaceChildren();
    const keys = Object.keys(closed);
    if (keys.length) {
      const c = card("Закрытые разделы");
      keys.forEach((k) => {
        const row = el("div", "row"), left = el("div"), e = closed[k], later = e.from > Date.now(), open = el("button", "link", later ? "Отменить" : "Открыть");
        row.style.cssText = "align-items:center;padding:8px 0";
        left.style.cssText = "flex:1;min-width:0;overflow-wrap:anywhere";
        left.append(el("b", null, (later ? "🕒 " : "🔒 ") + NAMES[k]), el("div", "muted", periodText(e)), el("div", "muted", e.reason || "без причины"));
        open.onclick = async () => {
          try { renderClosed((await api("closed_open", { section: k, name: NAMES[k] })).closed); note("#ok", later ? "Отменено" : "Открыт", 1500); } catch (e) { fail(e); }
        };
        row.append(left, open);
        c.append(row);
      });
      box.append(c);
    }
    const c = card("Закрыть"), picked = new Set();
    const btn = el("button", "btn", "Закрыть выбранные");
    btn.disabled = true;
    Object.entries(NAMES).filter(([k]) => !(k in closed)).forEach(([k, name]) => {
      c.append(toggle(name, false, (i) => {
        if (i.checked) picked.add(k); else picked.delete(k);
        btn.disabled = !picked.size;
      }));
    });
    const reason = el("input");
    reason.type = "text";
    reason.maxLength = 200;
    reason.placeholder = "Причина (необязательно)";
    reason.style.marginTop = "8px";
    const when = periodFields();
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        const names = [...picked].map((k) => NAMES[k]).join(", ");
        renderClosed((await api("closed_set", { sections: [...picked], reason: reason.value, ...when.value(), name: names })).closed);
        note("#ok", "Закрыто", 1500);
      } catch (e) { fail(e); btn.disabled = false; }
    };
    c.append(when, reason, btn);
    box.append(c);
  }
  window.ReyClosed = {
    async open() {
      $("#closed-body").replaceChildren(el("div", "muted", "Загрузка…"));
      show("closed");
      try { renderClosed((await api("closed_list")).closed); } catch (e) { fail(e); }
    },
  };

  const card = (title) => {
    const c = el("div", "card");
    c.append(el("div", "h3", title));
    c.firstChild.style.marginTop = "0";
    return c;
  };
  function toggle(text, checked, change) {
    const l = el("label"), i = el("input");
    l.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;cursor:pointer";
    i.type = "checkbox";
    i.checked = checked;
    i.style.cssText = "width:22px;height:22px;flex:none";
    i.onchange = () => change(i);
    l.append(el("span", null, text), i);
    return l;
  }

  function render(d) {
    const u = d.user, box = $("#uprof-body");
    box.replaceChildren();
    box.append(el("h1", null, u.name || "Без имени"));
    const bd = /^\d{2}-\d{2}$/.test(u.bd) ? u.bd.slice(3) + "." + u.bd.slice(0, 2) : "не указан";
    const nt = u.notif === 1 ? (u.dmOff ? "включены, но не доходят" : "включены") : u.notif === -1 ? "выключены" : "не отвечал";
    const info = el("div", "hi", [u.username ? "@" + u.username : "без username", "ID " + u.id, "День рождения: " + bd, "Уведомления: " + nt,
      "Был: " + (u.ts ? new Date(u.ts).toLocaleString("ru-RU", { timeZone: "Asia/Novosibirsk", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—")].join("\n"));
    info.style.whiteSpace = "pre-line";
    box.append(info);

    if (d.tester) {
      const t = card("🧪 Тестовый аккаунт");
      t.append(el("div", "muted", "Не виден другим в днях рождения, на ёлке и в «Морском бою»."));
      const rm = el("button", "btn", "Удалить тестовый аккаунт");
      rm.onclick = () => ask("Удалить тестовый аккаунт и все его данные?", async () => {
        try { await api("tester_remove", { id: String(u.id), name: u.name }); note("#ok", "Удалён", 1500); openUsers(); } catch (e) { fail(e); }
      });
      t.append(rm);
      box.append(t);
    }

    const sg = card("Подгруппа"), row = el("div", "row");
    [[1, "1"], [2, "2"], [0, "Нет"]].forEach(([v, t]) => {
      const b = el("button", "btn", t);
      b.style.opacity = u.sg === v ? "1" : ".4";
      b.onclick = async () => {
        try { await api("setsg", { id: String(u.id), sg: v }); u.sg = v; render(d); note("#ok", "Подгруппа изменена", 1500); } catch (e) { fail(e); }
      };
      row.append(b);
    });
    sg.append(row);
    box.append(sg);

    const toys = card("Ёлка");
    toys.append(el("div", "muted", "Игрушек на ёлке: " + d.toys));
    if (d.toys) {
      const del = el("button", "btn", "Снять все игрушки");
      del.onclick = () => ask("Снять все его игрушки?", async () => {
        try { await api("user_toys_clear", { id: String(u.id), name: u.name }); d.toys = 0; render(d); } catch (e) { fail(e); }
      });
      toys.append(del);
    }
    box.append(toys);

    const bl = card("Блокировка");
    if (u.admin) bl.append(el("div", "muted", "Это админ, его заблокировать нельзя."));
    else {
      const save = async (input, all, sections) => {
        input.disabled = true;
        try {
          const { from, to } = d.block;
          d.block = (await api("user_block", { id: String(u.id), name: u.name, all, sections, from, to })).block;
          note("#ok", "Сохранено", 1500);
        } catch (e) { fail(e); }
        if (cur === u.id) render(d);
      };
      bl.append(toggle("🔒 Весь сервис", d.block.all, (i) => save(i, i.checked, d.block.sections)));
      bl.append(el("div", "muted", d.block.all ? "Закрыто всё: кабинет, расписание, бот и приложения." : "Или только отдельные разделы (галочка — закрыт). Кнопка у него останется, но при нажатии скажет, что раздел заблокирован."));
      // один срок на всю блокировку этого человека; без галочек он просто запоминается до первой
      const when = periodFields(d.block.from, d.block.to, () => {
        Object.assign(d.block, when.value());
        if (d.block.all || d.block.sections.length) save(when.querySelector("input"), d.block.all, d.block.sections);
      });
      if (d.block.all || d.block.sections.length) bl.append(el("div", "muted", "Срок: " + periodText(d.block)));
      bl.append(when);
      if (!d.block.all) Object.entries(NAMES).forEach(([k, name]) => {
        bl.append(toggle(name, d.block.sections.includes(k), (i) =>
          save(i, false, i.checked ? [...d.block.sections, k] : d.block.sections.filter((x) => x !== k))));
      });
    }
    box.append(bl);
  }

  $("#tester-add").onclick = async () => {
    try {
      const { link } = await api("tester_link");
      const box = $("#tester-box"), a = el("a", null, link), copy = el("button", "btn", "Скопировать ссылку");
      a.href = link;
      a.style.cssText = "display:block;overflow-wrap:anywhere;margin:8px 0;color:var(--accent)";
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(link); note("#ok", "Скопировано", 1500); } catch (e) { fail(new Error("Не получилось, скопируй ссылку вручную")); }
      };
      box.replaceChildren(el("div", "muted", "Открой эту ссылку со второго аккаунта и нажми «Старт». Действует 15 минут, срабатывает один раз."), a, copy);
      box.hidden = false;
    } catch (e) { fail(e); }
  };

  window.ReyUser = {
    async open(id) {
      cur = id;
      $("#uprof-body").replaceChildren(el("div", "muted", "Загрузка…"));
      show("uprof");
      try {
        const d = await api("user_get", { id: String(id) });
        if (cur === id) render(d);
      } catch (e) { fail(e); }
    },
  };
})();

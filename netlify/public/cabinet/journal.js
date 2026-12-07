/* Журнал оценок: таблица по предмету и месяцу, ввод вручную и черновик по фото.
   Использует функции страницы кабинета: $, el, ico, api, show, ask, fail, note, openImg. */
(function () {
  "use strict";
  const css = `
.jr-w{overflow:auto;max-height:68vh;background:var(--card);border-radius:16px;margin:0 -4px 12px}
.jr-t{border-collapse:separate;border-spacing:0;font-size:14px;min-width:100%}
.jr-t th,.jr-t td{border-bottom:1px solid var(--line);border-right:1px solid var(--line);text-align:center;padding:0;height:42px;min-width:42px;background:var(--card)}
.jr-t th{position:sticky;top:0;z-index:2;font-size:12px;color:var(--muted);padding:4px}
.jr-t .nm{position:sticky;left:0;z-index:1;text-align:left;padding:0 8px;min-width:128px;max-width:150px;font-weight:600;font-size:13px;line-height:1.2}
.jr-t th.nm{z-index:3}
.jr-t .tot{background:var(--line);font-weight:700}
.jr-t td button,.jr-t th button{width:100%;height:100%;min-height:40px;border:0;background:none;color:inherit;font:inherit;font-weight:700}
.jr-t input{width:48px;height:40px;border:0;background:none;color:var(--text);font:inherit;font-weight:700;text-align:center;padding:0}
.jr-t input.q{background:rgba(245,185,66,.3)}
.jr-t th input{width:62px;height:30px;background:var(--line);border-radius:8px;font-size:12px}
.jr-t tr.off td{opacity:.4}
.jr-t .nm label{display:flex;gap:8px;align-items:center}
.jr-t .nm small{display:block;color:var(--amber);font-weight:700}
.jr-t .m5{color:var(--green)}.jr-t .m2,.jr-t .mn{color:var(--red)}.jr-t .m3{color:var(--amber)}
.jr-sheet{position:fixed;left:0;right:0;bottom:0;z-index:120;background:var(--card);border-radius:22px 22px 0 0;padding:16px 16px calc(var(--bot) + 16px);box-shadow:0 -8px 40px rgba(0,0,0,.45)}
.jr-sheet .k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}
.jr-sheet .k button{border:0;border-radius:14px;padding:14px 4px;background:var(--line);color:var(--text);font:inherit;font-weight:700;font-size:17px}
.jr-sheet .k button.on{background:var(--accent);color:#fff}
.jr-sp{height:300px}
.jr-img{width:100%;border-radius:14px;display:block;margin-bottom:12px}
.jr-date{width:100%;background:var(--line);color:var(--text);border:0;border-radius:12px;padding:12px;font:inherit}`;
  document.head.append(el("style", null, css));

  const MON = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
  const KEYS = ["5", "4", "3", "2", "нб", "н/а", "зач", "нз"];
  let J = null, MONTH = "", DRAFT = null, PHOTO = "", BUSY = "", ADDED = [], DATES = "", FIXED = [];

  const short = (c) => (c.length === 7 ? "Итог" : c.slice(8) + "." + c.slice(5, 7));
  const markClass = (v) => (/^5/.test(v) ? "m5" : /^3/.test(v) ? "m3" : /^2/.test(v) ? "m2" : /^н/.test(v) ? "mn" : "");
  const btn = (text, cls, onclick, icon) => {
    const b = el("button", cls);
    if (icon) b.append(ico(icon));
    b.append(document.createTextNode(text));
    b.onclick = onclick;
    return b;
  };
  const option = (value, text) => { const o = el("option", null, text); o.value = value; return o; };
  async function load(action, extra) {
    J = await api(action, extra);
    render();
  }
  const run = (p) => p.catch(fail);

  function open() {
    show("journal");
    closeSheet();
    if (!J) $("#jr-body").replaceChildren(el("div", "muted", "Загружаю…"));
    run(load("jr_get", { subject: J?.subject }));
  }

  /* ---------- главный экран ---------- */
  function months() {
    const set = new Set(J.cols.concat(ADDED).map((c) => c.slice(0, 7)));
    return [...set].sort();
  }
  const columns = () => [...new Set(J.cols.concat(ADDED))].filter((c) => c.slice(0, 7) === MONTH)
    .sort((a, b) => (a.length === 7 ? a + "-99" : a).localeCompare(b.length === 7 ? b + "-99" : b));

  function render() {
    const box = $("#jr-body");
    // после каждой оценки таблица строится заново: прокрутку оставляем на месте
    const old = box.querySelector(".jr-w"), key = (J.subject || "") + MONTH;
    const pos = old && old.dataset.key === key ? [old.scrollLeft, old.scrollTop] : null;
    box.replaceChildren();

    const sel = el("select");
    sel.style.marginTop = "0";
    if (!J.subjects.length) sel.append(option("", "Выбери предмет"));
    J.subjects.forEach((s) => sel.append(option(s.id, s.title)));
    if (J.suggest.length) {
      const g = el("optgroup");
      g.label = "Добавить из расписания";
      J.suggest.forEach((t) => g.append(option("+" + t, "＋ " + t)));
      sel.append(g);
    }
    sel.append(option("*", "＋ Другой предмет…"));
    sel.value = J.subject;
    const own = el("div");
    own.hidden = true;
    const title = el("input", "fld");
    title.type = "text"; title.maxLength = 120; title.placeholder = "Название предмета"; title.style.marginTop = "8px";
    own.append(title, btn("Добавить предмет", "btn", () => { ADDED = []; MONTH = ""; run(load("jr_subject_add", { title: title.value })); }));
    sel.onchange = () => {
      own.hidden = sel.value !== "*";
      if (sel.value === "*") return title.focus();
      closeSheet(); ADDED = []; MONTH = "";
      if (sel.value[0] === "+") run(load("jr_subject_add", { title: sel.value.slice(1) }));
      else run(load("jr_get", { subject: sel.value }));
    };
    box.append(sel, own);

    const file = el("input");
    file.type = "file"; file.accept = "image/*"; file.hidden = true;
    file.onchange = () => { const f = file.files[0]; file.value = ""; if (f) run(readPhoto(f)); };
    const photo = btn(BUSY || "Добавить по фото", "btn", () => file.click(), "image");
    photo.disabled = !!BUSY || !J.subject;
    photo.id = "jr-photo";
    // даты в шапке мелкие, и ИИ их путает: лучше впиши сам, он тогда читает только оценки
    const dates = el("textarea"), cnt = el("div", "muted");
    dates.placeholder = "Даты колонок слева направо, например: 03.09 10.09 17.09 24.09 итог 09 01.10 08.10 …";
    dates.value = DATES; dates.rows = 2; dates.style.marginTop = "14px";
    const count = () => { const n = (DATES.match(DATES_RE) || []).length; cnt.textContent = n ? `Колонок: ${n}. ИИ даты читать не будет.` : "Без дат ИИ прочитает их сам, но может ошибиться."; };
    dates.oninput = () => { DATES = dates.value; count(); };
    count();
    box.append(el("div", "h3", "Даты колонок на фото"), dates, cnt, file, photo);
    if (!J.subject) box.append(el("div", "muted", "Сначала выбери предмет."));
    else renderTable(box);
    renderRoster(box);
    box.append(el("div", "jr-sp"));
    const wrap = box.querySelector(".jr-w"), chips = box.querySelector(".chips"), on = chips?.querySelector(".on");
    if (wrap) {
      wrap.dataset.key = (J.subject || "") + MONTH;
      if (pos) [wrap.scrollLeft, wrap.scrollTop] = pos;
    }
    if (on) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - 8;
  }

  function renderTable(box) {
    const list = months();
    if (!list.includes(MONTH)) MONTH = list[list.length - 1] || "";
    const chips = el("div", "chips");
    chips.style.marginTop = "14px";
    list.forEach((m) => chips.append(btn(MON[+m.slice(5) - 1] + " " + m.slice(0, 4), m === MONTH ? "on" : "", () => { MONTH = m; closeSheet(); render(); })));
    box.append(chips);

    if (!J.students.length) box.append(el("div", "muted", "Список группы пуст: добавь фамилии ниже или загрузи фото журнала."));
    else if (!MONTH) box.append(el("div", "muted", "Оценок пока нет. Добавь дату занятия или фото."));
    else {
      const cols = columns(), days = cols.filter((c) => c.length === 10);
      const wrap = el("div", "jr-w"), t = el("table", "jr-t"), head = el("tr");
      head.append(el("th", "nm", "Студент"));
      cols.forEach((c) => {
        const th = el("th", c.length === 7 ? "tot" : "");
        th.append(btn(short(c), "", () => ask(`Удалить колонку «${short(c)}» со всеми оценками?`, () => {
          ADDED = ADDED.filter((x) => x !== c);
          closeSheet();
          run(api("jr_col_del", { subject: J.subject, col: c }).then((r) => { Object.assign(J, r); render(); }));
        })));
        head.append(th);
      });
      head.append(el("th", "", "Ср."), el("th", "", "Нб"));
      t.append(head);
      J.students.forEach((s) => {
        const tr = el("tr"), row = J.marks[s.id] || {};
        tr.append(el("td", "nm", s.name));
        cols.forEach((c) => {
          const v = row[c] || "", td = el("td", (c.length === 7 ? "tot " : "") + markClass(v));
          td.append(btn(v, "", () => openSheet(s.id, c)));
          tr.append(td);
        });
        const nums = days.flatMap((c) => String(row[c] || "").split("/")).map((v) => parseInt(v, 10)).filter(Boolean);
        const avg = nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2) : "–";
        tr.append(el("td", "tot", avg), el("td", "tot", String(days.filter((c) => row[c] === "нб").length || "")));
        t.append(tr);
      });
      wrap.append(t);
      box.append(wrap);
    }

    const date = el("input", "jr-date");
    date.type = "date";
    box.append(el("div", "h3", "Новая колонка"), date,
      btn("Добавить дату", "btn ghost", () => addCol(date.value), "plus"),
      btn("Добавить «Итог за месяц»", "btn ghost", () => (MONTH || date.value ? addCol(MONTH || date.value.slice(0, 7)) : fail(new Error("Сначала выбери дату"))), "plus"));
  }

  // колонка попадёт на сервер вместе с первой оценкой
  function addCol(c) {
    if (!c) return fail(new Error("Выбери дату"));
    if (!J.students.length) return fail(new Error("Сначала добавь список группы"));
    if (!J.cols.includes(c) && !ADDED.includes(c)) ADDED.push(c);
    MONTH = c.slice(0, 7);
    render();
    openSheet(J.students[0].id, c);
  }

  function renderRoster(box) {
    const d = el("details", "dmd");
    d.style.marginTop = "16px";
    d.append(el("summary", null, `Список группы: ${J.students.length}`));
    J.students.forEach((s) => {
      const r = el("div", "row");
      r.style.padding = "6px 0";
      const x = el("button", "sq");
      setIcon(x, "trash");
      x.onclick = () => ask(`Убрать из журнала: ${s.name}?`, () => run(load("jr_student_del", { id: s.id, subject: J.subject })));
      r.append(el("span", null, s.name), x);
      d.append(r);
    });
    const area = el("textarea");
    area.placeholder = "Новые студенты, по одному в строке: Фамилия И.О.";
    area.style.marginTop = "8px";
    d.append(area, btn("Добавить в список", "btn", () => run(load("jr_students_add", { names: area.value, subject: J.subject })), "plus"));
    box.append(d);
  }

  /* ---------- ввод оценки: после выбора переходим к следующему студенту ---------- */
  function closeSheet() { $("#jr-sheet")?.remove(); }
  function openSheet(sid, col) {
    closeSheet();
    const i = J.students.findIndex((s) => s.id === sid);
    if (i < 0) return;
    const cur = J.marks[sid]?.[col] || "";
    const box = el("div", "jr-sheet");
    box.id = "jr-sheet";
    const head = el("div", "row"), left = el("div");
    left.append(el("b", null, J.students[i].name), el("div", "muted", (col.length === 7 ? "Итог за " + MON[+col.slice(5) - 1].toLowerCase() : short(col)) + ` · ${i + 1} из ${J.students.length}`));
    const x = el("button", "sq");
    setIcon(x, "close");
    x.onclick = closeSheet;
    head.append(left, x);
    const keys = el("div", "k");
    const next = () => (J.students[i + 1] ? openSheet(J.students[i + 1].id, col) : closeSheet());
    let saving = false;
    // по одной записи за раз, чтобы быстрые нажатия не затирали друг друга
    const set = async (value) => {
      if (saving) return;
      saving = true;
      box.style.opacity = ".6";
      try {
        const r = await api("jr_set", { subject: J.subject, student: sid, col, value });
        Object.assign(J, r);
        render();
        next();
      } catch (e) { saving = false; box.style.opacity = ""; fail(e); }
    };
    KEYS.forEach((k) => keys.append(btn(k, k === cur ? "on" : "", () => set(k))));
    keys.append(btn("Стереть", "", () => set("")), btn("Пропустить", "", () => { if (!saving) next(); }));
    keys.lastChild.style.gridColumn = keys.lastChild.previousSibling.style.gridColumn = "span 2";
    box.append(head, keys);
    $("#journal").append(box);
  }

  /* ---------- фото ---------- */
  // полоски фото [откуда, докуда] (доли высоты), склеенные сверху вниз в одну картинку
  function cut(bmp, bands) {
    const heights = bands.map(([a, b]) => Math.round((b - a) * bmp.height));
    const total = heights.reduce((x, y) => x + y, 0);
    const k = Math.min(1, 2200 / Math.max(bmp.width, total));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(total * k);
    const g = c.getContext("2d");
    let y = 0;
    bands.forEach(([a], i) => {
      g.drawImage(bmp, 0, Math.round(a * bmp.height), bmp.width, heights[i], 0, Math.round(y * k), c.width, Math.round(heights[i] * k));
      y += heights[i];
    });
    return c.toDataURL("image/jpeg", 0.9);
  }
  // высокую страницу режем на две части, чтобы ИИ видел почерк крупнее; во второй повторяем шапку
  async function prepare(file) {
    const bmp = await createImageBitmap(file).catch(() => { throw new Error("Не получилось открыть фото. Попробуй JPG или скриншот"); });
    const full = cut(bmp, [[0, 1]]);
    return { full, parts: bmp.height > bmp.width * 0.8 ? [cut(bmp, [[0, 0.6]]), cut(bmp, [[0, 0.31], [0.52, 1]])] : [full] };
  }
  function status(text) {
    BUSY = text;
    const b = $("#jr-photo");
    if (b) { b.disabled = true; b.lastChild.textContent = text; }
  }
  const DATES_RE = /итог\s*\d{1,2}|\d{1,2}[.\/]\d{1,2}/gi;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // на бесплатном тарифе у ИИ лимит в минуту: ждём и повторяем сами
  async function recognize(image, prev, label) {
    for (let attempt = 0; ; attempt++) {
      status(label);
      try {
        return await api("jr_photo", { image, ...(prev ? { prev } : {}), ...(FIXED.length ? { cols: FIXED } : {}) });
      } catch (e) {
        if (e.status !== 429 || !(e.retry <= 90) || attempt >= 2) throw e;
        for (let s = e.retry + 2; s > 0; s--) { status(`Ждём лимит ИИ: ${s} с`); await sleep(1000); }
      }
    }
  }
  async function readPhoto(file) {
    const subject = J.subject;
    FIXED = (DATES.match(DATES_RE) || []).map(colParse);
    if (FIXED.includes("") || new Set(FIXED).size !== FIXED.length) throw new Error("Проверь даты колонок: 03.09 или «итог 09», без повторов");
    BUSY = "Готовлю фото…"; closeSheet(); render();
    try {
      const { full, parts } = await prepare(file);
      let r = null, partial = "";
      for (let i = 0; i < parts.length; i++) {
        try {
          r = await recognize(parts[i], r, parts.length > 1 ? `ИИ читает фото: часть ${i + 1} из ${parts.length}…` : "ИИ читает фото…");
        } catch (e) {
          if (!r) throw e;
          partial = e.message;
        }
      }
      PHOTO = full;
      DRAFT = { subject, partial, cols: r.cols, expelled: r.expelled, rows: r.rows.map((x) => ({ ...x, on: !!x.id || x.marks.some(Boolean) })) };
      renderDraft();
      if (curScreen() === "journal") show("jrimp");
    } finally { BUSY = ""; render(); }
  }

  // «23.10» — дата, «итог 10» — итог за месяц
  const colText = (c) => (!c ? "" : c.length === 7 ? "итог " + c.slice(5) : short(c));
  function colParse(text) {
    const t = text.trim().toLowerCase();
    const d = /^(\d{1,2})[.\/](\d{1,2})$/.exec(t), m = /^итог\s*(\d{1,2})$/.exec(t);
    if (!d && !m) return "";
    const mo = +(d ? d[2] : m[1]);
    if (mo < 1 || mo > 12) return "";
    const now = new Date(), start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
    const base = `${mo >= 9 ? start : start + 1}-${String(mo).padStart(2, "0")}`;
    return d ? base + "-" + String(d[1]).padStart(2, "0") : base;
  }

  function renderDraft() {
    const box = $("#jr-imp");
    const at = box.querySelector(".jr-w"), pos = at && DRAFT.texts ? [at.scrollLeft, at.scrollTop, window.scrollY] : null;
    box.replaceChildren();
    // даты, уже исправленные руками, не теряем при перерисовке
    const edited = DRAFT.texts;
    const subj = J.subjects.find((s) => s.id === DRAFT.subject);
    box.append(el("div", "h3", subj ? subj.title : ""));
    const img = el("img", "jr-img");
    img.src = PHOTO; img.alt = "Фото журнала";
    img.onclick = () => openImg(PHOTO);
    box.append(img);
    if (DRAFT.partial) box.append(el("div", "tstb", "Низ страницы прочитать не удалось: " + DRAFT.partial + ". Здесь только верхняя часть."));
    if (DRAFT.expelled.length) {
      const gone = el("div", "card");
      gone.style.cursor = "default";
      gone.append(el("b", null, "Зачёркнуты (отчислены), не берём"));
      DRAFT.expelled.forEach((x, n) => {
        const r = el("div", "row");
        r.style.paddingTop = "8px";
        const back = btn("Это ошибка", "link", () => {
          DRAFT.expelled.splice(n, 1);
          DRAFT.rows.push({ ...x, marks: DRAFT.cols.map(() => ""), on: true });
          renderDraft();
        });
        back.style.margin = "0";
        r.append(el("span", null, x.name + (x.id ? " (уберу из списка группы)" : "")), back);
        gone.append(r);
      });
      box.append(gone);
    }
    const wrap = el("div", "jr-w"), t = el("table", "jr-t"), head = el("tr");
    head.append(el("th", "nm", "Студент"));
    // колонки, дату которых ИИ уже прочитал, но в них пусто у всех, тоже показываем: оценку можно дописать
    DRAFT.texts = edited || DRAFT.cols.map(colText);
    DRAFT.inputs = [];
    // подозрительные даты: нет даты, будущее, воскресенье, нарушен порядок
    const issues = () => {
      const out = [], today = new Date().toISOString().slice(0, 10);
      let prev = "";
      DRAFT.cols.forEach((_, i) => {
        const c = colParse(DRAFT.texts[i] || ""), t = `«${DRAFT.texts[i] || "пусто"}»`;
        const has = DRAFT.rows.some((r) => r.on && String(r.marks[i]).trim());
        if (!c) { if (has) out.push({ i, msg: `колонка ${i + 1}: нет даты` }); return; }
        if (c.length === 7) return;
        if (c > today) out.push({ i, msg: `${t}: эта дата ещё не наступила` });
        else if (new Date(c + "T00:00:00Z").getUTCDay() === 0) out.push({ i, msg: `${t}: воскресенье` });
        else if (prev && c <= prev) out.push({ i, msg: `${t}: идёт не по порядку (или повторяется)` });
        else prev = c;
      });
      return out;
    };
    const warn = el("div", "tstb");
    const mark = () => {
      const list = issues();
      DRAFT.inputs.forEach((inp, i) => { inp.className = list.some((x) => x.i === i) ? "q" : ""; });
      warn.hidden = !list.length;
      warn.textContent = list.length ? "Проверь даты по фото: " + list.map((x) => x.msg).join("; ") : "";
    };
    // по каким месяцам разойдутся оценки; если ИИ ошибся с первым месяцем, сдвигаем все сразу
    const info = el("div", "card"), pick = el("select"), sum = el("div", "muted");
    info.style.cursor = "default";
    pick.style.marginTop = "6px";
    MON.forEach((m, i) => pick.append(option(String(i + 1), m)));
    const monthOf = (text) => { const c = colParse(text); return c ? +c.slice(5, 7) : 0; };
    const summary = () => {
      const by = new Map();
      DRAFT.cols.forEach((_, i) => {
        const n = DRAFT.rows.filter((r) => r.on && !["", "?"].includes(String(r.marks[i]).trim())).length;
        const c = colParse(DRAFT.texts[i]);
        if (n && c) by.set(c.slice(0, 7), (by.get(c.slice(0, 7)) || 0) + n);
      });
      mark();
      sum.textContent = "Разойдётся по месяцам: " + ([...by].sort().map(([m, n]) => `${MON[+m.slice(5) - 1].toLowerCase()} ${m.slice(0, 4)} (${n})`).join(", ") || "пока нечего");
    };
    const first = () => DRAFT.texts.map(monthOf).find(Boolean);
    pick.value = String(first() || 9);
    pick.onchange = () => {
      if (!first()) return;
      const delta = +pick.value - first();
      DRAFT.texts = DRAFT.texts.map((t) => {
        const c = colParse(t);
        if (!c) return t;
        const mo = String(((+c.slice(5, 7) - 1 + delta + 12) % 12) + 1).padStart(2, "0");
        return c.length === 7 ? "итог " + mo : c.slice(8) + "." + mo;
      });
      renderDraft();
    };
    info.append(el("b", null, "Месяц первой колонки"), pick, sum, warn);
    box.append(info);
    DRAFT.texts.forEach((text, i) => {
      const th = el("th"), inp = el("input");
      inp.value = text; inp.placeholder = "дата";
      inp.oninput = () => { DRAFT.texts[i] = inp.value; if (first()) pick.value = String(first()); summary(); };
      DRAFT.cols[i] = DRAFT.cols[i] || "";
      DRAFT.inputs[i] = inp;
      th.append(inp);
      head.append(th);
    });
    t.append(head);
    DRAFT.rows.forEach((r) => {
      const tr = el("tr", r.on ? "" : "off"), nm = el("td", "nm"), lab = el("label"), cb = el("input"), who = el("span", null, r.name);
      cb.type = "checkbox"; cb.checked = r.on; cb.style.cssText = "width:18px;height:18px;flex:none";
      cb.onchange = () => { r.on = cb.checked; tr.className = r.on ? "" : "off"; summary(); };
      if (!r.id) who.append(el("small", null, "новый"));
      lab.append(cb, who);
      nm.append(lab);
      tr.append(nm);
      r.marks.forEach((v, i) => {
        const td = el("td"), inp = el("input");
        inp.value = v; inp.maxLength = 7; inp.autocapitalize = "off";
        if (v === "?") inp.className = "q";
        inp.oninput = () => { r.marks[i] = inp.value; inp.className = inp.value === "?" ? "q" : ""; summary(); };
        td.append(inp);
        tr.append(td);
      });
      t.append(tr);
    });
    wrap.append(t);
    summary();
    const go = async (force) => {
      const rows = DRAFT.rows.filter((r) => r.on);
      // колонки, где у отмеченных студентов пусто, не сохраняем
      const keep = DRAFT.cols.map((_, i) => i).filter((i) => rows.some((r) => String(r.marks[i]).trim()));
      const cols = keep.map((i) => colParse(DRAFT.texts[i]));
      if (!rows.length || !keep.length) return fail(new Error("Нечего сохранять"));
      if (cols.includes("")) return fail(new Error("Проверь даты в шапке: 23.10 или «итог 10»"));
      const bad = issues().filter((x) => keep.includes(x.i));
      if (bad.length && !force) return ask("Есть подозрительные даты: " + bad.map((x) => x.msg).join("; ") + ". Сохранить как есть?", () => go(true));
      if (rows.some((r) => keep.some((i) => String(r.marks[i]).trim() === "?"))) return fail(new Error("Исправь или сотри клетки со знаком «?»"));
      save.disabled = true;
      try {
        J = await api("jr_import", { subject: DRAFT.subject, cols, expelled: DRAFT.expelled.map((x) => x.id).filter(Boolean), rows: rows.map((r) => ({ id: r.id, name: r.name, marks: keep.map((i) => r.marks[i]) })) });
        MONTH = [...cols].sort().pop().slice(0, 7);
        ADDED = [];
        render();
        show("journal");
        note("#ok", `Сохранено оценок и отметок: ${J.count}`, 4000);
        DRAFT = null; PHOTO = "";
      } catch (e) { save.disabled = false; fail(e); }
    };
    const save = btn("Сохранить в журнал", "btn", () => go(false), "check");
    box.append(el("div", "muted", "Жёлтые клетки ИИ не разобрал. Строки без галочки не сохраняются. Пустые клетки не стирают то, что уже есть в журнале."), wrap, save);
    if (pos) { [wrap.scrollLeft, wrap.scrollTop] = pos; window.scrollTo(0, pos[2]); }
  }

  window.ReyJournal = { open };
})();

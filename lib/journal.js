// Журнал оценок. Фамилии и оценки лежат только в хранилище сайта, в коде их нет.
//   journal-meta   — { students: [{ id, name, off? }], subjects: [{ id, title }] }
//   journal-<id>   — { cols: [колонки], marks: { studentId: { колонка: оценка } } }
// колонка — дата занятия «2026-10-23» или итог за месяц «2026-10»
const { isAdmin } = require("./sounds");

// кому можно в журнал. Пока только админ (тест); старосту и зама добавим сюда
const canJournal = (userId) => isAdmin(userId);

const MAX_STUDENTS = 60, MAX_SUBJECTS = 40, MAX_COLS = 200;
const META = "journal-meta";
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clean = (s, n) => String(s || "").replace(/\s+/g, " ").trim().slice(0, n);
const low = (s) => String(s || "").toLowerCase().replace(/ё/g, "е");

const colOk = (c) => {
  const m = /^(20\d\d)-(\d\d)(?:-(\d\d))?$/.exec(String(c));
  if (!m || +m[2] < 1 || +m[2] > 12) return false;
  if (!m[3]) return true;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCDate() === +m[3];
};
const colSort = (a, b) => (a.length === 7 ? a + "-99" : a).localeCompare(b.length === 7 ? b + "-99" : b);

// приводим оценку к одному виду; "" — пусто, null — не оценка
function normMark(v) {
  let t = low(v).replace(/\s+/g, "").replace(/[.,°·'"]+$/g, "").replace(/[−–—]/g, "-").replace(/\\/g, "/");
  if (!t || t === "-") return "";
  t = t.replace(/h/g, "н").replace(/a/g, "а");
  if (/^[нпи]б$/.test(t)) return "нб";
  if (/^[нч]\/?а$/.test(t)) return "н/а";
  if (t === "зач" || t === "нз") return t;
  return /^[2-5][+-]?(\/[2-5][+-]?)?$/.test(t) ? t : null;
}

/* ---------- хранилище ---------- */
// ошибки чтения не глушим: иначе следующее сохранение затёрло бы журнал пустым
async function loadMeta(st) {
  const m = (await st.get(META, { type: "json" })) || {};
  return { students: m.students || [], subjects: m.subjects || [] };
}
async function loadSheet(st, id) {
  const s = (await st.get("journal-" + id, { type: "json" })) || {};
  return { cols: s.cols || [], marks: s.marks || {} };
}

/* ---------- фамилии ---------- */
const nameParts = (s) => {
  const w = low(s).replace(/[^а-яa-z\- .]/g, " ").split(/[ .]+/).filter(Boolean);
  return { last: w[0] || "", ini: w.slice(1).map((x) => x[0]).join("") };
};
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// ищем студента по «Фамилия И.О.»: точное совпадение или 1–2 ошибки распознавания, но только однозначное
function findStudent(students, name) {
  const q = nameParts(name);
  if (!q.last) return null;
  const sameIni = (p) => !q.ini || !p.ini || q.ini.startsWith(p.ini) || p.ini.startsWith(q.ini);
  const list = students.map((s) => ({ s, p: nameParts(s.name) })).filter((x) => sameIni(x.p));
  for (const max of [0, 1, 2]) {
    if (max === 2 && q.last.length < 7) break;
    const hit = list.filter((x) => distance(x.p.last, q.last) <= max);
    if (hit.length === 1) return hit[0].s;
    if (hit.length > 1) return null;
  }
  return null;
}
function addStudent(meta, name) {
  const n = clean(name, 60);
  if (n.length < 2) return null;
  const same = meta.students.find((s) => low(s.name).replace(/[ .]/g, "") === low(n).replace(/[ .]/g, ""));
  if (same) { delete same.off; return same; }
  if (meta.students.filter((s) => !s.off).length >= MAX_STUDENTS) return null;
  const s = { id: newId(), name: n };
  meta.students.push(s);
  return s;
}
const sortStudents = (meta) => meta.students.sort((a, b) => a.name.localeCompare(b.name, "ru"));

function putMark(sheet, sid, col, value) {
  const row = sheet.marks[sid] || {};
  if (value) row[col] = value; else delete row[col];
  if (Object.keys(row).length) sheet.marks[sid] = row; else delete sheet.marks[sid];
}

/* ---------- действия кабинета ---------- */
async function handle(st, body, { suggest }) {
  const meta = await loadMeta(st);
  const bad = (error, status = 400) => ({ status, error });
  const view = async (id) => {
    const subject = meta.subjects.find((s) => s.id === id) || meta.subjects[0] || null;
    const sheet = subject ? await loadSheet(st, subject.id) : { cols: [], marks: {} };
    return {
      students: meta.students.filter((s) => !s.off),
      subjects: meta.subjects,
      suggest: (await suggest()).filter((t) => !meta.subjects.some((s) => low(s.title) === low(t))),
      subject: subject ? subject.id : "",
      cols: sheet.cols,
      marks: sheet.marks,
    };
  };
  const subject = meta.subjects.find((s) => s.id === body.subject);

  if (body.action === "jr_get") return view(body.subject);

  if (body.action === "jr_subject_add") {
    const title = clean(body.title, 120);
    if (title.length < 2) return bad("Напиши название предмета");
    let s = meta.subjects.find((x) => low(x.title) === low(title));
    if (!s) {
      if (meta.subjects.length >= MAX_SUBJECTS) return bad("Слишком много предметов");
      s = { id: newId(), title };
      meta.subjects.push(s);
      await st.setJSON(META, meta);
    }
    return view(s.id);
  }

  if (body.action === "jr_students_add") {
    const names = String(body.names || "").split(/\n/).map((x) => x.replace(/^\s*\d+[.)]?\s*/, "")).filter((x) => x.trim());
    if (!names.length) return bad("Напиши фамилии, по одной в строке");
    if (names.map((n) => addStudent(meta, n)).includes(null)) return bad(`Проверь список: не больше ${MAX_STUDENTS} человек`);
    sortStudents(meta);
    await st.setJSON(META, meta);
    return view(body.subject);
  }

  // убираем из списка, оценки не стираем: если добавить снова, они вернутся
  if (body.action === "jr_student_del") {
    const s = meta.students.find((x) => x.id === body.id);
    if (!s) return bad("Студент не найден", 404);
    s.off = true;
    await st.setJSON(META, meta);
    return view(body.subject);
  }

  if (body.action === "jr_set") {
    if (!subject) return bad("Предмет не найден", 404);
    const col = String(body.col || "");
    if (!colOk(col)) return bad("Плохая дата");
    if (!meta.students.some((s) => s.id === body.student && !s.off)) return bad("Студент не найден", 404);
    const value = normMark(body.value);
    if (value === null) return bad("Можно: 2–5, нб, н/а, зач, нз");
    const sheet = await loadSheet(st, subject.id);
    if (value && !sheet.cols.includes(col)) {
      if (sheet.cols.length >= MAX_COLS) return bad("Слишком много дат");
      sheet.cols.push(col);
      sheet.cols.sort(colSort);
    }
    putMark(sheet, body.student, col, value);
    await st.setJSON("journal-" + subject.id, sheet);
    return { cols: sheet.cols, marks: sheet.marks };
  }

  if (body.action === "jr_col_del") {
    if (!subject) return bad("Предмет не найден", 404);
    const sheet = await loadSheet(st, subject.id);
    sheet.cols = sheet.cols.filter((c) => c !== body.col);
    Object.keys(sheet.marks).forEach((sid) => putMark(sheet, sid, body.col, ""));
    await st.setJSON("journal-" + subject.id, sheet);
    return { cols: sheet.cols, marks: sheet.marks };
  }

  // сохранение проверенного черновика с фото: пустые клетки ничего не стирают
  if (body.action === "jr_import") {
    if (!subject) return bad("Выбери предмет");
    const cols = (Array.isArray(body.cols) ? body.cols : []).map(String);
    if (!cols.length || cols.length > 40 || !cols.every(colOk)) return bad("Проверь даты в колонках");
    if (new Set(cols).size !== cols.length) return bad("Две колонки с одинаковой датой");
    const rows = Array.isArray(body.rows) ? body.rows.slice(0, MAX_STUDENTS) : [];
    const sheet = await loadSheet(st, subject.id);
    const used = new Set();
    let count = 0;
    for (const r of rows) {
      const values = cols.map((_, i) => normMark((r.marks || [])[i]));
      const wrong = values.indexOf(null);
      if (wrong >= 0) return bad(`${clean(r.name, 60)}: непонятная оценка «${clean((r.marks || [])[wrong], 12)}»`);
      let s = r.id ? meta.students.find((x) => x.id === r.id && !x.off) : null;
      if (!s) s = addStudent(meta, r.name);
      if (!s) return bad("Не получилось добавить студента " + clean(r.name, 60));
      if (used.has(s.id)) return bad(`${s.name} встречается дважды`);
      used.add(s.id);
      values.forEach((v, i) => { if (v) { putMark(sheet, s.id, cols[i], v); count++; } });
    }
    // колонки без единой оценки не добавляем
    cols.forEach((c) => { if (!sheet.cols.includes(c) && Object.values(sheet.marks).some((m) => m[c])) sheet.cols.push(c); });
    // отчисленных (зачёркнутых на фото) убираем из списка группы
    const gone = Array.isArray(body.expelled) ? body.expelled.map(String) : [];
    meta.students.forEach((s) => { if (gone.includes(s.id) && !used.has(s.id)) s.off = true; });
    if (sheet.cols.length > MAX_COLS) return bad("Слишком много дат");
    sheet.cols.sort(colSort);
    sortStudents(meta);
    await st.setJSON(META, meta);
    await st.setJSON("journal-" + subject.id, sheet);
    return { ...(await view(subject.id)), count };
  }

  if (body.action === "jr_photo") {
    const m = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.exec(String(body.image || ""));
    if (!m) return bad("Нужно фото в формате JPG или PNG");
    if (body.image.length > 4 * 1024 * 1024) return bad("Фото слишком большое", 413);
    const students = meta.students.filter((s) => !s.off);
    // даты колонок, которые ввёл сам человек: ИИ их не читает, только оценки по номеру колонки
    const fixed = Array.isArray(body.cols) ? body.cols.map(String) : [];
    if (fixed.length > 40 || !fixed.every(colOk) || new Set(fixed).size !== fixed.length) return bad("Проверь даты колонок: 03.09 или «итог 09», без повторов");
    // страницу присылают по частям: вторую читаем, зная колонки первой, и склеиваем с ней
    const prev = body.prev ? cleanDraft(body.prev) : null;
    const raw = await recognize(body.image, students.map((s) => s.name), prev ? prev.cols : [], fixed);
    const draft = toDraft(raw, students, body.today, fixed);
    return prev ? mergeDrafts(prev, draft) : draft;
  }

  return bad("Неизвестное действие");
}

/* ---------- распознавание фото (Groq, модель со зрением) ---------- */
const PROMPT = `Это фото страницы бумажного учебного журнала. Перепиши таблицу в JSON. Ничего не придумывай и не додумывай.
Устройство таблицы: слева номер и «Фамилия И.О.» студента, правее узкие колонки. В шапке написаны месяц и числа занятий. Месяц словом часто подписан только один раз, над первой колонкой, а на странице их несколько. Колонка без числа, над которой написан номер месяца (например 10 или 11), — это итоговая оценка за этот месяц. После неё, а также когда числа после 28–30 снова начинаются с малых (01, 03…), идёт следующий месяц. Перечисли все колонки с числами по порядку, ни одну не пропускай.
Числа колонок бери только из строки «Число» прямо над колонками. Даты в записях про приказы («от 13.11.2026»), номера страниц, годы и любые другие числа датами колонок не считай. Если число над колонкой не разобрать, пиши "day":"?" и не угадывай. Колонку, над которой нет ни числа, ни номера месяца, в columns не добавляй.
Ответ строго такой:
{"columns":[{"month":10,"day":23},{"month":10,"day":null}],"rows":[{"name":"Иванов И.И.","crossed":false,"marks":{"0":"5","1":"4"}}]}
columns — все заполненные колонки слева направо; day=null означает итог за месяц.
marks — только непустые клетки; ключ — номер колонки в columns, считая с 0. Следи, чтобы оценка попала именно в свою колонку: веди по вертикальным линиям таблицы от числа в шапке вниз. Страница может быть сфотографирована с наклоном: строку веди по горизонтальной линии от фамилии.
Всё заполнено русским рукописным почерком, синей или чёрной ручкой:
- «нб» — две слитные буквы, часто похожи на «иб», «пб», «hб» или «нд». Это всегда «нб».
- «н/а» пишут и без черты («на»), оно часто похоже на «4/а», «H/a» или «ч/а». Если есть косая черта и «а», это «н/а», а не четвёрка.
- «4» бывает с открытым верхом и похожа на «ч» или «у». «5» с оторванной верхней чертой не путай с «3». «2» не путай с «3».
- Точка после оценки (4. 5.) ничего не значит.
- Если в клетке оценку зачеркнули и рядом написали другую, бери только новую.
Значения: "2","3","4","5" (можно с + или -), "нб" (не был), "н/а" (не аттестован). Если клетку не разобрать, напиши "?".
Не оценки: пометки карандашом рядом с фамилией (вроде 1в, 2г), точки, прочерки, записи на полях.
crossed=true, если фамилия зачёркнута горизонтальной чертой: этот студент отчислен, поперёк строки обычно написано «приказ» или «пр от <дата> №…». У такой строки marks оставь пустым, даже если там есть «нб».
Фамилии, вписанные внизу от руки, читай по буквам: это тоже студенты. Перепиши все строки.`;

async function recognize(image, names, cols, fixed = []) {
  const key = (process.env.GROQ_API_KEY || "").trim();
  const fail = (message, status) => Object.assign(new Error(message), { status });
  if (!key) throw fail("ИИ пока не настроен: нужно добавить GROQ_API_KEY в настройках Netlify", 503);
  const model = (process.env.GROQ_VISION_MODEL || "qwen/qwen3.8-27b").trim();
  const known = names.length ? "\nИзвестные фамилии группы (используй их написание, если это тот же человек): " + names.join("; ") : "";
  const label = (c) => (c.length === 7 ? `итог за месяц ${+c.slice(5)}` : `${c.slice(8)}.${c.slice(5, 7)}`);
  const part = fixed.length
    ? `\nКолонки уже известны, их ровно ${fixed.length}, слева направо: ` + fixed.map((c, i) => `${i}) ${label(c)}`).join("; ") + `. Даты и месяцы в шапке не читай и не проверяй, поле columns можно не писать. В marks ключ — номер колонки из этого списка. Считай вертикальные линии таблицы слева направо, не пропуская пустые колонки: оценка идёт в ту колонку, в чьих линиях она написана. На картинке может быть только часть страницы: перепиши строки, которые видны целиком.`
    : cols.filter(Boolean).length
    ? "\nЭто другая часть той же страницы: сверху повторена шапка, ниже остальные строки. Колонки уже определены, перечисли в columns те же самые: " + cols.filter(Boolean).map((c) => (c.length === 7 ? `итог за месяц ${+c.slice(5)}` : `${c.slice(8)}.${c.slice(5, 7)}`)).join(", ")
    : "\nНа картинке может быть только часть страницы: перепиши строки, которые видны целиком.";
  const ask = async (effort) => {
    try {
      return await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        // у функции Netlify есть 60 секунд
        signal: AbortSignal.timeout(25000),
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
        body: JSON.stringify({
          model,
          temperature: 0,
          // бесплатный тариф: 8000 токенов в минуту вместе с картинкой
          max_completion_tokens: 4800,
          ...(/qwen/.test(model) ? { reasoning_effort: effort, reasoning_format: "hidden" } : {}),
          response_format: { type: "json_object" },
          messages: [{ role: "user", content: [{ type: "text", text: PROMPT + part + known }, { type: "image_url", image_url: { url: image } }] }],
        }),
      });
    } catch (e) {
      throw fail(e.name === "TimeoutError" || e.name === "AbortError" ? "ИИ читает слишком долго, попробуй ещё раз" : "Не получилось связаться с ИИ", 504);
    }
  };
  // сначала с обдумыванием (почерк читается лучше); если не уложился в ответ, читаем без него
  let reason = "";
  for (const effort of ["low", "none"]) {
    const r = await ask(effort);
    if (r.ok) {
      try {
        return JSON.parse((await r.json()).choices[0].message.content);
      } catch {
        reason = "неразборчивый ответ";
        continue;
      }
    }
    try { reason = String((await r.json())?.error?.message || "").slice(0, 160); } catch {}
    console.log("journal vision:", model, effort, r.status, reason);
    if (r.status === 429) {
      const retry = Math.ceil(Number(r.headers.get("retry-after")) || 60);
      throw Object.assign(fail(retry > 90 ? "Дневной лимит ИИ закончился, попробуй позже" : `Лимит ИИ, подожди ${retry} с`, 429), { retry });
    }
    if (r.status !== 400) throw fail(r.status === 413 ? "Фото слишком большое для ИИ" : `ИИ не принял фото (${r.status}${reason ? ": " + reason : ""})`, r.status === 413 ? 413 : 502);
  }
  throw fail("ИИ не справился с фото. Сфотографируй ровнее и при хорошем свете" + (reason ? ` (${reason})` : ""), 502);
}

// на странице обычно подписан только первый месяц, поэтому остальные считаем сами:
// новый месяц начинается после колонки «итог» или когда числа снова пошли с малых
function months(list) {
  const valid = (m) => (Number(m) >= 1 && Number(m) <= 12 ? Number(m) : 0);
  const next = (m) => (m % 12) + 1;
  let cur = list.map((c) => valid(c?.month)).find(Boolean) || 0, last = 0, closed = false;
  return list.map((c) => {
    if (c?.day == null) {
      const mo = valid(c?.month) || cur;
      if (mo) { cur = mo; closed = true; last = 0; }
      return mo;
    }
    const d = Number(c.day);
    if (!cur || !(d >= 1 && d <= 31)) return 0;
    if (closed || d < last) cur = next(cur);
    // ИИ увидел месяц ещё дальше (между колонками пропуск): верим ему, но не назад
    const said = valid(c.month), ahead = said ? (said - cur + 12) % 12 : 0;
    if (ahead === 1 || ahead === 2) cur = said;
    closed = false;
    last = d;
    return cur;
  });
}

// ответ модели превращаем в черновик для проверки: год считаем сами по учебному году
function toDraft(raw, students, today, fixed) {
  const now = /^(\d{4})-(\d\d)/.exec(today || "") || [0, new Date().getUTCFullYear(), new Date().getUTCMonth() + 1];
  const start = +now[2] >= 9 ? +now[1] : +now[1] - 1;
  const pad = (n) => String(n).padStart(2, "0");
  const list = (Array.isArray(raw?.columns) ? raw.columns : []).slice(0, 40);
  const cols = fixed && fixed.length ? fixed : months(list).map((mo, i) => {
    if (!mo) return "";
    const base = `${mo >= 9 ? start : start + 1}-${pad(mo)}`;
    const col = list[i]?.day == null ? base : `${base}-${pad(Number(list[i].day))}`;
    return colOk(col) ? col : "";
  });
  const used = new Set(), rows = [], expelled = [];
  (Array.isArray(raw?.rows) ? raw.rows : []).slice(0, MAX_STUDENTS).forEach((r) => {
    const name = clean(r?.name, 60);
    if (!name) return;
    let s = findStudent(students, name);
    if (s && used.has(s.id)) s = null;
    if (s) used.add(s.id);
    const who = { id: s ? s.id : "", name: s ? s.name : name };
    // отчислен: фамилия зачёркнута или поперёк строки записан приказ
    if (r.crossed === true || Object.values(r.marks || {}).some((v) => /^\s*(пр\.?$|прик|приказ)/i.test(String(v)))) return expelled.push(who);
    const marks = cols.map((_, i) => {
      const v = r.marks?.[i];
      if (v == null) return "";
      const n = normMark(v);
      return n === null ? "?" : n;
    });
    rows.push({ ...who, marks });
  });
  if (!cols.length || !(rows.length + expelled.length)) throw Object.assign(new Error("Не нашёл на фото таблицу журнала. Сфотографируй страницу целиком и ровно"), { status: 422 });
  return { cols, rows, expelled };
}

// черновик первой части приходит обратно со страницы, поэтому проверяем его заново
function cleanDraft(d) {
  const cols = (Array.isArray(d?.cols) ? d.cols : []).slice(0, 40).map((c) => (colOk(c) ? c : ""));
  const who = (r) => ({ id: clean(r?.id, 30), name: clean(r?.name, 60) });
  const list = (x) => (Array.isArray(x) ? x : []).slice(0, MAX_STUDENTS);
  return {
    cols,
    rows: list(d?.rows).map((r) => ({ ...who(r), marks: cols.map((_, i) => { const n = normMark(r?.marks?.[i]); return n === null ? "?" : n; }) })),
    expelled: list(d?.expelled).map(who),
  };
}

// склейка частей по фамилиям и датам; где части прочитали клетку по-разному, ставим «?»
function mergeDrafts(a, b) {
  const cols = [...a.cols];
  const at = b.cols.map((c) => {
    const i = c ? cols.indexOf(c) : -1;
    return i >= 0 ? i : cols.push(c) - 1;
  });
  const rows = a.rows.map((r) => ({ ...r, marks: cols.map((_, i) => r.marks[i] || "") }));
  const expelled = [...a.expelled];
  const find = (list, x) => {
    const people = list.map((r, i) => ({ id: String(i), name: r.name }));
    const hit = (x.id && list.find((r) => r.id === x.id)) || null;
    if (hit) return hit;
    const s = findStudent(people, x.name);
    return s ? list[+s.id] : null;
  };
  b.expelled.forEach((x) => { if (!find(expelled, x)) expelled.push(x); });
  b.rows.forEach((r) => {
    let row = find(rows, r);
    if (!row) rows.push((row = { id: r.id, name: r.name, marks: cols.map(() => "") }));
    r.marks.forEach((v, j) => {
      const i = at[j], old = row.marks[i];
      if (!v || v === old) return;
      row.marks[i] = !old || old === "?" ? v : "?";
    });
  });
  // колонки по порядку дат; нераспознанные остаются в конце
  const order = cols.map((_, i) => i).sort((x, y) => (!cols[x] || !cols[y] ? !cols[x] - !cols[y] : colSort(cols[x], cols[y])));
  return {
    cols: order.map((i) => cols[i]),
    rows: rows.filter((r) => !find(expelled, r)).map((r) => ({ ...r, marks: order.map((i) => r.marks[i] || "") })),
    expelled,
  };
}

module.exports = { canJournal, handle, normMark, colOk, colSort, findStudent, toDraft, mergeDrafts };

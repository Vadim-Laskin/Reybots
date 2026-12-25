const https = require("https");
const { getStore, connectLambda } = require("@netlify/blobs");

const EXAM_DEFAULTS = require("./examdefaults");
const SCHEDULE_URL = "https://natk.ru/stud-grad/schedule/187?gid=386";
const MONTHS = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];
const ROOM =
  "(?:Кабинет №\\d+|Лаборатория №\\d+|Спортивный комплекс|Дистанционные технологии)";
// пометка после аудитории: «Экзамен», «Консультация», «Зачёт» и т.п.
const NOTE_RE = /^(экзамен|консультаци|зач[её]т|дифференцированный зач[её]т|защита|пересдача)[а-яё]*(?: [а-яё]+){0,2}/i;

function getPage(url, redirects = 3) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      { rejectUnauthorized: false, headers: { "User-Agent": "Mozilla/5.0" } },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
          res.resume();
          return resolve(getPage(new URL(res.headers.location, url).href, redirects - 1));
        }
        if (res.statusCode >= 400) {
          res.resume();
          return reject(new Error("HTTP " + res.statusCode));
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          const head = buf.toString("latin1", 0, 2000);
          const cs = (
            /charset=([\w-]+)/i.exec(res.headers["content-type"] || "")?.[1] ||
            /charset=["']?([\w-]+)/i.exec(head)?.[1] ||
            "utf-8"
          ).toLowerCase();
          try {
            resolve(new TextDecoder(cs).decode(buf));
          } catch {
            resolve(buf.toString("utf8"));
          }
        });
      }
    );
    req.setTimeout(7000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

/* ---------- разбор ---------- */
function mk(before, room) {
  before = before.trim();
  const t = /([А-ЯЁ][а-яё-]+ [А-ЯЁ][а-яё]+ [А-ЯЁ][а-яё]+)$/.exec(before);
  const teacher = t ? t[1] : "";
  const subject = (t ? before.slice(0, t.index) : before).trim();
  return { subject, teacher, room, cancelled: /^отмена/i.test(subject) };
}

function parseEntries(body) {
  const clean = (s) =>
    s
      .replace(/\s*по адресу проспект Дзержинского 26/g, "")
      .replace(/‖/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const split = (b) => {
    const re = new RegExp(`(.+?)\\s*(${ROOM})`, "g");
    const out = [];
    let m, last = 0;
    while ((m = re.exec(b))) {
      out.push(mk(m[1], m[2]));
      last = re.lastIndex;
    }
    if (!out.length) out.push(mk(b, ""));
    else {
      const nm = NOTE_RE.exec(b.slice(last).trim());
      if (nm) out[out.length - 1].note = nm[0].charAt(0).toUpperCase() + nm[0].slice(1).toLowerCase();
    }
    return out;
  };

  const sg = /^[\s‖]*1 подгруппа\s*‖\s*2 подгруппа\s*‖/.exec(body);
  if (sg) {
    const parts = body.slice(sg[0].length).split("‖").map(clean);
    const entries = [];
    [0, 1].forEach((i) => {
      if (parts[i]) split(parts[i]).forEach((e) => entries.push({ ...e, sg: i + 1 }));
    });
    if (entries.length) return { entries, sub: false };
    return { entries: split(clean(body.slice(sg[0].length))), sub: true };
  }
  return { entries: split(clean(body)), sub: false };
}

function parseAll(html) {
  let flat = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/t[dh]>/gi, " ‖ ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
    
     const cut = flat.indexOf("©");
  if (cut !== -1) flat = flat.slice(0, cut);

  const updated =
    /Последнее обновление\s+(\d{2}\.\d{2}\.\d{4}\s+\d{2}:\d{2})/.exec(flat)?.[1] || "";

  const headRe = new RegExp(
    // заголовок дня: допускаем разные пробелы, «г» с точкой и без, любое тире; день недели — только настоящий
    `(\\d{1,2})\\s+(${MONTHS.join("|")})\\s+(\\d{4})\\s*г\\.?\\s*[-–—−]?\\s*(понедельник|вторник|среда|четверг|пятница|суббота|воскресенье)`,
    "gi"
  );
  const heads = [...flat.matchAll(headRe)];

  const days = heads.map((h, i) => {
    const sec = flat
      .slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : undefined)
      .trim();
    const mm = String(MONTHS.indexOf(h[2].toLowerCase()) + 1).padStart(2, "0");
    const day = {
      date: `${h[3]}-${mm}-${h[1].padStart(2, "0")}`,
      label: `${h[1]} ${h[2].toLowerCase()}`,
      weekday: h[4].charAt(0).toUpperCase() + h[4].slice(1).toLowerCase(),
      pairs: [],
      empty: false,
    };
    let marks = [
      ...sec.matchAll(/(\d)\s*‖?\s*(\d{2}:\d{2})\s*[-–—]\s*(\d{2}:\d{2})\s*‖?\s*/g),
    ].map((m) => ({ index: m.index, len: m[0].length, num: m[1], start: m[2], end: m[3] }));
    // в дни экзаменов и консультаций время пары может быть одно («10:20») или пустое: «6 ‖ 10:20 ‖» / «2 ‖ ‖»
    if (!marks.length) {
      marks = [...sec.matchAll(/(?:^|[\s‖])(\d{1,2})\s*‖\s*(?:(\d{2}:\d{2})\s*)?‖\s*/g)].map((m) => {
        const lead = m[0].length - m[0].trimStart().length;
        const start = m[2] || "00:00";
        const end = m[2] ? fmtMin(toMin(m[2]) + 90) : "23:59"; // для логики «пара идёт», на экране не показываем
        return { index: m.index + lead, len: m[0].length - lead, num: m[1], start, end, noEnd: true, noTime: !m[2] };
      });
    }
    if (!marks.length) {
      day.empty = true;
      // «Каникулярное время» на сайте: не путать с обычным днём без пар
      if (/каникул/i.test(sec)) day.holiday = true;
      return day;
    }
    marks.forEach((m, k) => {
      const end = k + 1 < marks.length ? marks[k + 1].index : sec.length;
      const body = sec.slice(m.index + m.len, end).slice(0, 400);
      const { entries, sub } = parseEntries(body);
      const pair = { num: m.num, start: m.start, end: m.end, entries, sub };
      if (m.noEnd) pair.timeShown = m.noTime ? "" : m.start;
      day.pairs.push(pair);
    });
    return day;
  });

  return { updated, days };
}

/* ---------- кэш ---------- */
function store(event) {
  if (process.env.BLOBS_TOKEN && process.env.BLOBS_SITE_ID) {
    return getStore({
      name: "schedule",
      consistency: "strong",
      siteID: process.env.BLOBS_SITE_ID,
      token: process.env.BLOBS_TOKEN,
    });
  }
  if (event) {
    try {
      connectLambda(event);
    } catch (e) {
      console.log("connectLambda:", e.message);
    }
  }
  return getStore("schedule");
}

/* ---------- запасные данные экзаменов ---------- */
const sameKey = (e) => `${(e.subject || "").toLowerCase().replace(/\s+/g, " ").trim()}|${(e.note || "").toLowerCase()}`;

// Сайт главнее. Запасной день берём целиком, только если сайт для него ничего не отдаёт (дня нет или он пустой).
// Если сайт дал пару без времени, а в запасных данных оно есть, подставляем время.
function withExamDefaults(days) {
  const today = nskInfo().date;
  const out = (days || []).map((d) => ({ ...d }));
  for (const def of EXAM_DEFAULTS) {
    if (def.date < today) continue;
    const i = out.findIndex((d) => d.date === def.date);
    if (i === -1 || out[i].empty || !out[i].pairs.length) {
      const copy = JSON.parse(JSON.stringify(def));
      if (i === -1) out.push(copy);
      else out[i] = copy;
      continue;
    }
    out[i].pairs = out[i].pairs.map((p) => {
      if (p.timeShown !== "") return p; // время есть (или это обычная пара)
      const dp = def.pairs.find((x) => sameKey(x.entries[0]) === sameKey(p.entries[0]));
      if (!dp) return p;
      const entries = p.entries.map((e, k) =>
        k === 0 ? { ...e, teacher: e.teacher || dp.entries[0].teacher, room: e.room || dp.entries[0].room } : e
      );
      return { ...p, start: dp.start, end: dp.end, timeShown: dp.timeShown, entries };
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
const withDefaults = (s) => ({ ...s, days: withExamDefaults(s.days) });

// maxAge (мс): если кэш свежее, сайт не трогаем
async function getSchedule(event, opts = {}) {
  const st = store(event);
  let cached = null;
  try {
    cached = await st.get("last", { type: "json" });
  } catch (e) {
    console.log("cache read failed:", e.message);
  }

  if (opts.maxAge && cached && Date.now() - cached.fetchedAt < opts.maxAge) {
    return withDefaults({ ...cached, stale: false });
  }

  let err;
  try {
    const parsed = parseAll(await getPage(SCHEDULE_URL));
    if (!parsed.days.length) throw new Error("на странице нет расписания");
    const fresh = { updated: parsed.updated, fetchedAt: Date.now(), days: parsed.days };
    try {
      await st.setJSON("last", fresh);
    } catch (e) {
      console.log("cache save failed:", e.message);
    }
    return withDefaults({ ...fresh, stale: false });
  } catch (e) {
    err = e.code || e.message;
  }
  if (cached) return withDefaults({ ...cached, stale: true, error: err });
  throw new Error(err);
}

/* ---------- время по Новосибирску ---------- */
const iso = (d) => d.toISOString().slice(0, 10);
const fmtMin = (m) => String(Math.min(Math.floor(m / 60), 23)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
// как показывать время пары: «09:00–10:30», у экзамена — только начало или ничего
const pairTime = (p) => (p.timeShown !== undefined ? p.timeShown : `${p.start}–${p.end}`);
const toMin = (s) => {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
};
function nskInfo() {
  const d = new Date(Date.now() + 7 * 3600e3);
  const t = new Date(d.getTime() + 24 * 3600e3);
  return { date: iso(d), tomorrow: iso(t), min: d.getUTCHours() * 60 + d.getUTCMinutes() };
}
function fmtTime(ms) {
  const d = new Date(ms + 7 * 3600e3);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

// все пары дня проходят дистанционно (отменённые не считаем) — для студентов это фактически выходной
const isAllRemote = (d) => {
  const es = (d.pairs || []).flatMap((p) => p.entries).filter((e) => !e.cancelled);
  return es.length > 0 && es.every((e) => /^Дистанционные технологии/i.test(e.room || ""));
};

// подпись к расписанию; если всё дистанционно — пишем, что выходной
function dayCaption(prefix, day) {
  return isAllRemote(day)
    ? `${prefix} выходной 🎉 (все пары дистанционно), ${day.label}`
    : `${prefix}, ${day.label}`;
}

const sigOf = (d) => JSON.stringify([d.empty, d.pairs]);

// день разобран подозрительно: номера пар повторяются или идут не по порядку
// (так бывает, когда заголовок соседнего дня не распознался и его пары «прилипли» к этому дню)
const isSuspicious = (d) => {
  const nums = d.pairs.map((p) => Number(p.num));
  return nums.some((n, i) => i > 0 && n <= nums[i - 1]);
};

// что бот уже отправил в группу: { "2026-11-12": подпись расписания }
async function getPosted(st) {
  try {
    return (await st.get("posted", { type: "json" })) || {};
  } catch (e) {
    console.log("posted read failed:", e.message);
    return {};
  }
}
async function savePosted(st, posted) {
  const today = nskInfo().date;
  for (const k of Object.keys(posted)) if (k < today) delete posted[k];
  try {
    await st.setJSON("posted", posted);
  } catch (e) {
    console.log("posted save failed:", e.message);
  }
}

module.exports = { withExamDefaults, pairTime, isAllRemote, dayCaption, getSchedule, store, nskInfo, toMin, fmtTime, sigOf, isSuspicious, getPosted, savePosted };
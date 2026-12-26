const crypto = require("crypto");
const { verifySession } = require("../../lib/appauth");
const audit = require("../../lib/audit");
const blocks = require("../../lib/blocks");
const testers = require("../../lib/testers");
const { purge } = require("../../lib/members");
const { store, nskInfo, getSchedule } = require("../../lib/natk");
const { loadHw, saveHw, postHomework, latestPosted, norm, subjectsOf, subgroupSubjects, nextLesson, postIfLessonTomorrow } = require("../../lib/homework");
const nextBd = (bd, today) => {
  // сколько дней до ближайшего дня рождения (29 февраля в невисокосный год — 28-го)
  const [y, m, d] = today.split("-").map(Number);
  const t0 = Date.UTC(y, m - 1, d);
  const [bm, bdd] = bd.split("-").map(Number);
  const at = (yy) => Date.UTC(yy, bm - 1, bm === 2 && bdd === 29 && new Date(yy, 1, 29).getDate() !== 29 ? 28 : bdd);
  let t = at(y);
  if (t < t0) t = at(y + 1);
  return Math.round((t - t0) / 864e5);
};
const { isAdmin, isMember, load, save } = require("../../lib/sounds");
const murStickers = require("../../lib/stickers");
const murMood = require("../../lib/mood");
const { sendUpdate } = require("../../lib/update");
const { loadTest, saveTest, applyTestMode, realChat } = require("../../lib/testmode");
const { sendDayTo } = require("../../lib/render");
const HOLIDAYS = require("../../lib/holidays");
const ai = require("../../lib/ai");
const toyart = require("../../lib/toyart");
const murMemory = require("../../lib/memory");
const lehi = require("../../lib/lehi");
const registry = require("../../lib/registry");
const journal = require("../../lib/journal");
// ИИ открыт всем участникам группы; оставить только админу — переменная окружения AI_FOR_ALL=0
const AI_FOR_ALL = process.env.AI_FOR_ALL !== "0";
const VOICE_NOTE = "\n\nРЕЖИМ ГОЛОСА: тебя озвучивают вслух. Отвечай по-русски, живо, 1–3 короткими предложениями. Без markdown, списков, эмодзи, ссылок и кода. Числа и время пиши словами так, как их говорят. Самым первым в ответе поставь ровно один тег эмоции в квадратных скобках: [радость], [грусть], [удивление], [злость], [мысль], [любовь], [сон] или [спокойно]. Пример: [радость] Привет! Рад тебя слышать.\n\nУПРАВЛЕНИЕ МОРДОЙ: ты кот, у тебя есть морда, и пользователь может просить мимику. Если он просит что-то сделать с мордой, поставь после тега эмоции тег действия из списка: [закрыть глаза], [открыть глаза], [подмигнуть], [высунуть язык], [убрать язык], [открыть рот], [закрыть рот], [смотреть влево], [смотреть вправо], [смотреть вверх], [смотреть вниз], [смотреть прямо], [уши назад], [уши вверх], [уши обычные], [наклонить голову], [выпрямить голову], [уснуть], [проснуться], [сбросить]. Делай только то, что попросили. Затем коротко ответь в образе, например: «[спокойно] [закрыть глаза] Закрыл. Скажи, когда открыть.» Если просят изменить настроение (разозлись, улыбнись, погрусти, удивись, влюбись), просто поставь нужный тег эмоции. Если глаза закрыты, а человек заговорил о другом, можно спросить, можно ли открыть глаза.";
const EMO = { "радость": "happy", "грусть": "sad", "удивление": "surprised", "злость": "angry", "мысль": "think", "любовь": "love", "сон": "sleepy", "спокойно": "calm" };
// достаём тег эмоции и чистим текст для озвучки
const FACE_ACTS = {
  "закрыть глаза": "eyes_close", "открыть глаза": "eyes_open", "подмигнуть": "wink",
  "высунуть язык": "tongue_out", "убрать язык": "tongue_in", "открыть рот": "mouth_open", "закрыть рот": "mouth_close",
  "смотреть влево": "look_left", "смотреть вправо": "look_right", "смотреть вверх": "look_up", "смотреть вниз": "look_down", "смотреть прямо": "look_center",
  "уши назад": "ears_back", "уши вверх": "ears_up", "уши обычные": "ears_normal", "наклонить голову": "tilt", "выпрямить голову": "untilt",
  "уснуть": "sleep", "проснуться": "wake", "сбросить": "reset",
};
const FACE_STATE_TXT = { eyes_close: "глаза закрыты", tongue_out: "язык высунут", mouth_open: "рот открыт", look_left: "смотришь влево", look_right: "смотришь вправо", look_up: "смотришь вверх", look_down: "смотришь вниз", ears_back: "уши прижаты назад", ears_up: "уши подняты", tilt: "голова наклонена", sleep: "ты спишь" };
function faceNote(face) {
  const list = (Array.isArray(face) ? face : []).filter((x) => FACE_STATE_TXT[x]).slice(0, 8).map((x) => FACE_STATE_TXT[x]);
  return list.length ? "\n\nСЕЙЧАС У ТЕБЯ НА МОРДЕ: " + list.join(", ") + "." : "";
}
// достаём теги эмоции и действий, чистим текст для озвучки
function voiceReply(raw) {
  let t = String(raw || "").trim(), emo = "calm";
  const acts = [];
  t = t.replace(/\[([^\]\n]{2,30})\]/g, (m, tag) => {
    const k = tag.toLowerCase().replace(/ё/g, "е").replace(/^(действие|настроение):\s*/, "").trim();
    const kk = Object.keys(FACE_ACTS).find((x) => x.replace(/ё/g, "е") === k);
    if (kk) { if (!acts.includes(FACE_ACTS[kk])) acts.push(FACE_ACTS[kk]); return " "; }
    const e = EMO[tag.toLowerCase().replace(/^настроение:\s*/, "")];
    if (e) { emo = e; return " "; }
    return " ";
  });
  t = t.replace(/[*_`#>~]/g, "").replace(/\p{Extended_Pictographic}/gu, "").replace(/\s+/g, " ").trim();
  return { text: t, emotion: emo, acts };
}
async function groqStt(buf, mime) {
  const key = (process.env.GROQ_API_KEY || "").trim();
  if (!key) { const e = new Error("ИИ пока не настроен"); e.status = 503; throw e; }
  const ext = /mp4|m4a|aac/.test(mime) ? "m4a" : /ogg/.test(mime) ? "ogg" : "webm";
  // сначала точная модель, при лимите или недоступности — быстрая
  const models = [...new Set([process.env.GROQ_STT_MODEL || "whisper-large-v3", "whisper-large-v3-turbo"])];
  let lastStatus = 0;
  for (const model of models) {
    const fd = new FormData();
    fd.append("file", new Blob([buf], { type: mime || "audio/webm" }), "voice." + ext);
    fd.append("model", model);
    fd.append("language", "ru");
    fd.append("temperature", "0");
    fd.append("response_format", "verbose_json");
    fd.append("prompt", "Привет, Мурзик.");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + key }, body: fd, signal: ctl.signal });
      if (!r.ok) { lastStatus = r.status; if ([404, 429, 400].includes(r.status)) continue; break; }
      const j = await r.json();
      // шум и тишина у Whisper превращаются в «Редактор субтитров…»: выбрасываем неуверенные куски и известные «галлюцинации»
      const segs = Array.isArray(j.segments) ? j.segments : null;
      let text = segs ? segs.filter((s) => !(s.no_speech_prob > 0.5 && s.avg_logprob < -0.5) && !(s.avg_logprob < -1.2)).map((s) => s.text).join(" ") : String(j.text || "");
      text = text.replace(/\s+/g, " ").trim();
      if (/редактор субтитров|корректор\s+[а-яё]\.|субтитры\s+(сделал|создал|подготов)|продолжение следует|спасибо за просмотр|подписывайтесь на канал|dimatorzok|amara\.org|thanks for watching/i.test(text)) return "";
      return text;
    } catch (e) {
      lastStatus = 0;
    } finally { clearTimeout(timer); }
  }
  const e = new Error(lastStatus === 429 ? "Мурзик устал слушать, подожди минутку" : "Не получилось распознать речь" + (lastStatus ? " (" + lastStatus + ")" : ""));
  e.status = lastStatus === 429 ? 429 : 502;
  throw e;
}
const { speak } = require("../../lib/tts");

const AI_LIMIT = 15; // сообщений за 5 минут на человека
const UPD_KEY = "updates";
const UPD_MAX = 3500;

const MAX_PER_USER = 15;
const MAX_SECONDS = 30;
const MAX_BYTES = 4 * 1024 * 1024;
const H = { "Content-Type": "application/json" };
const out = (code, obj) => ({ statusCode: code, headers: H, body: JSON.stringify(obj) });
const tgUrl = (m) => `https://api.telegram.org/bot${process.env.BOT_TOKEN}/${m}`;
const personKey = (id) => "person-" + id;

const HW_MAX_FILES = 8;
const HW_MAX_BYTES = 15 * 1024 * 1024;
const HW_MAX_CHUNKS = 6;
// раздел «Имена Лёхи»: начальный список; после первого изменения он живёт в хранилище
const LEHI_NAMES = [
  { name: "Лёха", when: "обычно" },
  { name: "Олег", when: "когда косячит" },
  { name: "Костя", when: "на математике" },
  { name: "Егор Васильев", when: "когда угрожает" },
  { name: "Саня", when: "на электротехнике" },
  { name: "Глеб", when: "на фин. грамотности" },
  { name: "Антон-гондон", when: "когда косячит на фин. грамотности и истории" },
];

const LEHI_MAX = 100;
// ошибку чтения не глушим: иначе следующее сохранение затёрло бы список начальным
const loadLehi = async (st) =>
  (await st.get("lehi-names", { type: "json" })) || LEHI_NAMES.map((x, i) => ({ id: "base" + i, ...x }));

// плитки главной, которые каждый может скрыть у себя («Расписание» и «Админ-панель» скрыть нельзя)
const HIDEABLE = ["news", "bells", "mine", "ideas", "hw", "mat", "bd", "games", "lehi", "cat"];
const cleanHidden = (list) => HIDEABLE.filter((k) => Array.isArray(list) && list.includes(k));

// раздел «Информатика»: файлы по двум предметам, грузит только админ
const MAT_SUBJ = {
  itpd: "Информационные технологии в профессиональной деятельности",
  infvt: "Информатика и вычислительная техника",
};
const MAT_KEY = "materials";
const MAT_MAX = 200;
const loadMat = async (st) => {
  try {
    return (await st.get(MAT_KEY, { type: "json" })) || {};
  } catch {
    return {};
  }
};
const matView = (m, admin) => ({
  id: m.id,
  subj: m.subj,
  title: m.title,
  name: m.name,
  size: m.size || 0,
  ts: m.ts,
});
const addDays = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
const hwView = (h, uid, admin, expected = "") => ({
  id: h.id,
  date: h.date || "",
  expected,
  mode: h.mode || "date",
  subject: h.subject || "",
  sg: h.sg || 0,
  text: h.text,
  // file_id нужен автору и админу, чтобы изменить домашку
  files: h.files.map((f) => ({ kind: f.kind, name: f.name, ...(admin || h.author === uid ? { file_id: f.file_id } : {}) })),
  posted: !!h.posted,
  mine: h.author === uid,
  ts: h.ts,
  sender: admin ? `${h.authorName}${h.authorUsername ? " @" + h.authorUsername : ""}` : "",
});

const STATUS = {
  review: "На проверке",
  planned: "Принято",
  dev: "Разрабатывается",
  done: "Разработано",
  rejected: "Отказано",
};
const adminList = () =>
  (process.env.ADMIN_IDS || "").split(",").map((s) => s.trim()).filter(Boolean);

async function dm(chat, text, extra = {}) {
  try {
    const r = await fetch(tgUrl("sendMessage"), {
      method: "POST",
      headers: H,
      body: JSON.stringify({ chat_id: chat, text, ...extra }),
    });
    return await r.json();
  } catch (e) {
    console.log("dm failed:", e.message);
    return null;
  }
}

/* ---------- может ли бот писать человеку в личку ---------- */
// true — не может (не разрешил или заблокировал), false — может, null — непонятно (сбой сети, лимит Telegram)
const dmBlocked = (j) => {
  if (!j) return null;
  if (j.ok) return false;
  return j.error_code === 403 || /chat not found/i.test(j.description || "") ? true : null;
};
// проверка без сообщения: Telegram лишь на пару секунд покажет «печатает…»
async function probeDm(id) {
  try {
    const r = await fetch(tgUrl("sendChatAction"), { method: "POST", headers: H, body: JSON.stringify({ chat_id: id, action: "typing" }), signal: AbortSignal.timeout(3000) });
    return dmBlocked(await r.json());
  } catch (e) {
    console.log("dm check failed:", e.message);
    return null;
  }
}
// запоминаем результат у человека (виден админу в таблице); если непонятно, оставляем прежний
async function markDm(st, id, blocked) {
  try {
    const p = await st.get(personKey(id), { type: "json" });
    if (blocked === null) return !!p?.dmOff;
    if (p && !!p.dmOff !== blocked) await st.setJSON(personKey(id), { ...p, dmOff: blocked });
  } catch (e) {
    console.log("dm mark failed:", e.message);
  }
  return !!blocked;
}
const checkDm = async (st, id) => markDm(st, id, await probeDm(id));
const botLink = () => `https://t.me/${(process.env.BOT_USERNAME || "Armaturchic_bot").replace(/^@/, "")}?start=notif`;

async function loadIdeas(st) {
  try {
    return (await st.get("ideas", { type: "json" })) || {};
  } catch (e) {
    console.log("ideas read failed:", e.message);
    return {};
  }
}
/* ---------- предложения игр (игровой режим); кто сюда доходит, уже проверен: админ или участник группы ---------- */
const gameIdeaView = (i, uid) => ({
  id: i.id, title: i.title, text: i.text, author: i.authorName, mine: i.author === uid,
  status: i.status, comment: i.comment || "", ts: i.ts,
});
async function gameIdeas({ st, body, user, admin }) {
  // ошибку чтения не глотаем: иначе следующая запись стёрла бы все предложения
  const all = (await st.get("game-ideas", { type: "json" })) || {};
  const save = () => st.setJSON("game-ideas", all);
  if (body.action === "gidea_list") {
    const items = Object.values(all).sort((a, b) => b.ts - a.ts).map((i) => gameIdeaView(i, user.id));
    return out(200, { items, admin });
  }
  if (body.action === "gidea_add") {
    const title = String(body.title || "").replace(/\s+/g, " ").trim();
    const text = String(body.text || "").trim().replace(/\n{3,}/g, "\n\n");
    if (title.length < 2 || title.length > 40) return out(400, { error: "Название: от 2 до 40 символов" });
    if (text.length < 10) return out(400, { error: "Опиши игру подробнее (минимум 10 символов)" });
    if (text.length > 600) return out(400, { error: "Слишком длинно, максимум 600 символов" });
    if (!admin && Object.values(all).filter((i) => i.author === user.id && i.status === "review").length >= 5) {
      return out(400, { error: "У тебя уже 5 игр на проверке. Дождись ответа" });
    }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const item = { id, title, text, author: user.id, authorName: user.first_name || "?", status: "review", comment: "", ts: Date.now() };
    all[id] = item;
    await save();
    for (const a of adminList()) {
      if (a !== String(user.id)) await dm(a, `🎮 Предложили игру (${item.authorName}):\n${title}\n\n${text}`);
    }
    return out(200, { item: gameIdeaView(item, user.id) });
  }
  const i = Object.prototype.hasOwnProperty.call(all, body.id) ? all[body.id] : null;
  if (body.action === "gidea_del") {
    if (!i) return out(404, { error: "Предложение не найдено" });
    if (!admin && !(i.author === user.id && i.status === "review")) {
      return out(403, { error: "Удалить можно только свою игру, пока она на проверке" });
    }
    delete all[i.id];
    await save();
    return out(200, { ok: true });
  }
  if (body.action === "gidea_set") {
    if (!admin) return out(403, { error: "Только для админа" });
    if (!STATUS[body.status]) return out(400, { error: "Неизвестный статус" });
    if (!i) return out(404, { error: "Предложение не найдено" });
    const comment = String(body.comment || "").trim().slice(0, 200);
    const changed = i.status !== body.status || (i.comment || "") !== comment;
    Object.assign(i, { status: body.status, comment });
    await save();
    if (changed && i.author !== user.id) {
      await dm(i.author, `Твоя игра «${i.title}»\nСтатус: ${STATUS[i.status]}` + (comment ? `\nКомментарий: ${comment}` : ""));
    }
    return out(200, { item: gameIdeaView(i, user.id) });
  }
  return out(400, { error: "Неизвестное действие" });
}

const ideaView = (i, uid) => ({
  id: i.id,
  text: i.text,
  author: i.authorName,
  mine: i.author === uid,
  status: i.status,
  comment: i.comment || "",
  ts: i.ts,
});


/* ---------- новости ---------- */
const NEWS_IMG_RE = /^\/\.netlify\/functions\/news-img\?id=([a-f0-9]{16})$/;
const NEWS_OK_TAGS = new Set(["b", "strong", "i", "em", "u", "s", "strike", "br", "p", "div", "h3", "ul", "ol", "li", "span", "blockquote", "img"]);
const NEWS_VOID = new Set(["br", "img"]);
const NEWS_COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*(,\s*[\d.]+\s*){2,3}\)|[a-z]{3,20}|transparent)$/i;
function newsStyle(raw) {
  const keep = [];
  for (const part of String(raw || "").split(";")) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    const k = part.slice(0, i).trim().toLowerCase();
    const v = part.slice(i + 1).trim().toLowerCase();
    if ((k === "color" || k === "background-color") && NEWS_COLOR.test(v)) keep.push(`${k}:${v}`);
    else if (k === "font-weight" && /^(normal|bold|[1-9]00)$/.test(v)) keep.push(`${k}:${v}`);
    else if (k === "font-style" && /^(normal|italic)$/.test(v)) keep.push(`${k}:${v}`);
    else if (k === "text-decoration" && /^(none|underline|line-through)( (underline|line-through))?$/.test(v)) keep.push(`${k}:${v}`);
    else if (k === "font-size" && /^\d{1,2}(\.\d{1,2})?(px|em|rem|%)$/.test(v)) keep.push(`${k}:${v}`);
    else if (k === "text-align" && /^(left|center|right)$/.test(v)) keep.push(`${k}:${v}`);
  }
  return keep.join(";");
}
// чистим HTML из редактора: только безопасные теги и несколько стилей, картинки только свои
function sanNews(html) {
  html = String(html || "").slice(0, 80000);
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|<!--[\s\S]*?-->|([^<]+)|</g;
  const stack = [];
  let o = "", m;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) {
      o += m[4].replace(/&(?!(amp|lt|gt|nbsp|quot|#39);)/g, "&amp;").replace(/>/g, "&gt;");
    } else if (m[2]) {
      const tag = m[2].toLowerCase();
      if (!NEWS_OK_TAGS.has(tag)) continue;
      if (m[1]) {
        const at = stack.lastIndexOf(tag);
        if (at < 0) continue;
        while (stack.length > at) o += `</${stack.pop()}>`;
        continue;
      }
      const attrs = m[3] || "";
      if (tag === "img") {
        const s = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
        const src = s ? s[1] || s[2] || "" : "";
        if (NEWS_IMG_RE.test(src)) o += `<img src="${src}" loading="lazy" alt="">`;
        continue;
      }
      let st = "";
      if (["span", "p", "div", "li", "h3", "blockquote"].includes(tag)) {
        const s = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
        if (s) st = newsStyle(s[1] || s[2]);
      }
      o += `<${tag}${st ? ` style="${st}"` : ""}>`;
      if (!NEWS_VOID.has(tag)) stack.push(tag);
    } else if (m[0] === "<") o += "&lt;";
  }
  while (stack.length) o += `</${stack.pop()}>`;
  return o;
}
const newsPlain = (html) =>
  String(html || "")
    .replace(/<(br|\/p|\/div|\/li|\/h3|\/blockquote)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
const newsImgIds = (html) => [...String(html || "").matchAll(/news-img\?id=([a-f0-9]{16})/g)].map((x) => x[1]);
async function loadNews(st) {
  try {
    return (await st.get("news", { type: "json" })) || {};
  } catch (e) {
    console.log("news read failed:", e.message);
    return {};
  }
}
const newsCard = (n) => ({
  id: n.id,
  title: n.title,
  summary: n.summary || newsPlain(n.body).slice(0, 160),
  cover: newsImgIds(n.body)[0] || "",
  ts: n.ts,
  upd: n.upd || 0,
});

async function getPerson(st, id) {
  try {
    return await st.get(personKey(id), { type: "json" });
  } catch (e) {
    console.log("person read failed:", e.message);
    return null;
  }
}

function verify(initData) {
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash) return null;
  p.delete("hash");
  const str = [...p.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(process.env.BOT_TOKEN).digest();
  const calc = crypto.createHmac("sha256", secret).update(str).digest("hex");
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (Date.now() / 1000 - Number(p.get("auth_date")) > 86400) return null;
  try {
    return JSON.parse(p.get("user"));
  } catch {
    return null;
  }
}

// отправляем файл пользователю, чтобы получить file_id
async function sendFile(chat, buf, filename) {
  for (const [method, field, kind] of [
    ["sendVoice", "voice", "voice"],
    ["sendAudio", "audio", "audio"],
  ]) {
    const fd = new FormData();
    fd.append("chat_id", String(chat));
    fd.append(field, new Blob([buf]), filename);
    const r = await fetch(tgUrl(method), { method: "POST", body: fd });
    const j = await r.json();
    console.log(method, JSON.stringify(j).slice(0, 300));
    if (j.ok) {
      const f = j.result[field];
      if ((f.duration || 0) > MAX_SECONDS) {
        await fetch(tgUrl("deleteMessage"), {
          method: "POST",
          headers: H,
          body: JSON.stringify({ chat_id: chat, message_id: j.result.message_id }),
        });
        return { error: `Слишком длинно, максимум ${MAX_SECONDS} секунд` };
      }
      return { file_id: f.file_id, kind };
    }
  }
  return {
    error: "Не удалось отправить файл в Telegram. Напиши боту /start в личку и попробуй другой файл",
  };
}

/* ---------- логи: что записывать ---------- */
// только то, что что-то меняет; просмотры и списки не пишем, чтобы не засорять. Тексты переписки с ИИ и личных рассылок тоже не пишем
const LOG_ACTIONS = {
  upload: "Добавил звук на стикер", delete: "Удалил звук",
  hw_add: "Загрузил домашку", hw_edit: "Изменил домашку", hw_del: "Удалил домашку", hw_now: "Отправил домашку в группу",
  mat_add: "Добавил материал", mat_del: "Удалил материал",
  toy_gen: "Нарисовал игрушку нейросетью", toy_set: "Повесил игрушку", toy_del: "Снял игрушку",
  registry_set: "Изменил реестр", lehi_add: "Добавил имя Лёхи", lehi_del: "Удалил имя Лёхи", lehi_send: "Отправил сообщение Лёхе",
  bd_set: "Указал день рождения", bd_clear: "Убрал день рождения",
  sg_self: "Выбрал подгруппу", setsg: "Изменил подгруппу участнику", notif_set: "Изменил уведомления",
  sch_set: "Изменил расписание", upd_send: "Отправил обновление в группу", dm_send: "Сделал личную рассылку",
  news_save: "Сохранил новость", news_del: "Удалил новость", test_set: "Изменил режим тестирования", test_run: "Запустил тестовую отправку",
  ad_save: "Добавил рекламу", ad_del: "Удалил рекламу", ad_toggle: "Включил/выключил рекламу", ad_move: "Изменил приоритет рекламы", user_block: "Изменил блокировку участника", closed_set: "Закрыл разделы", closed_open: "Открыл раздел", tester_link: "Сделал ссылку для тестового аккаунта", tester_remove: "Удалил тестовый аккаунт", user_toys_clear: "Снял все игрушки участника",
  idea_add: "Отправил идею", idea_del: "Удалил идею", idea_set: "Изменил статус идеи",
  gidea_add: "Предложил игру", gidea_del: "Удалил предложение игры", gidea_set: "Изменил статус игры",
  jr_subject_add: "Журнал: добавил предмет", jr_students_add: "Журнал: добавил студентов", jr_student_del: "Журнал: удалил студента",
  jr_set: "Журнал: изменил оценку", jr_col_del: "Журнал: удалил колонку", jr_import: "Журнал: импортировал оценки",
  player_up_done: "Плеер: добавил трек", player_del: "Плеер: удалил трек",
  ai_chat: "Написал ИИ", ai_skin: "Сделал скин нейросетью", ai_mem_del: "Очистил память ИИ",
};
const ADMIN_ACTIONS = /^(setsg|sch_set|upd_send|dm_send|news_|test_|mat_|idea_set|gidea_set|hw_now|jr_|ad_(save|del|toggle|move)|user_(block|toys_clear)|tester_|closed_(set|open))/;
// из запроса берём только то, что помогает понять, о чём речь
const logInfo = (b) => [b.title, b.name, b.subject, b.date, b.status, b.action === "upd_send" ? b.text : "", b.action === "idea_add" ? b.text : "", b.wish]
  .filter((v) => typeof v === "string" && v.trim()).join(" · ");

async function writeLog(ctx, res) {
  const { st, user, body } = ctx;
  if (!st || !user) return;
  const action = String(body.action || "");
  if (res.statusCode === 403) {
    // не участник группы открывает кабинет: об этом пишется отдельно
    if (action !== "info") await audit.add(st, "deny", user, "Отказано в доступе", action);
    return;
  }
  if (res.statusCode >= 500) {
    let error = "";
    try { error = JSON.parse(res.body).error; } catch {}
    return audit.add(st, "error", user, "Ошибка в кабинете", `${action}: ${error}`);
  }
  const text = LOG_ACTIONS[action];
  if (res.statusCode !== 200 || !Object.prototype.hasOwnProperty.call(LOG_ACTIONS, action)) return;
  await audit.add(st, ADMIN_ACTIONS.test(action) ? "admin" : "act", user, text, logInfo(body));
}

async function main(event, ctx) {
  if (event.httpMethod !== "POST") return out(405, { error: "Только POST" });
  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return out(400, { error: "Плохой запрос" });
  }

  // вход: Telegram initData (мини-приложение) или сессия мобильного приложения (вход через бота)
  let user = verify(body.initData || "");
  if (!user && body.session) {
    user = verifySession(body.session);
    if (!user) return out(401, { error: "Сессия истекла, войдите заново", relogin: true });
  }
  if (!user) return out(401, { error: "Открой кабинет из Telegram" });

  const st = store(event);
  const admin = isAdmin(user.id);
  Object.assign(ctx, { st, user, body });
  const TM = await applyTestMode(st);
  // кабинет только для участников группы (положительную проверку помним час, чтобы не дёргать Telegram на каждый запрос)
  if (!admin) {
    const pp = await getPerson(st, user.id);
    let ok = !!pp && Date.now() - (pp.mok || 0) < 3600e3;
    if (!ok) {
      try { ok = await isMember(user.id); } catch (e) { console.log("member check failed:", e.message); ok = !!pp; }
      if (ok && pp) { try { await st.setJSON(personKey(user.id), { ...pp, mok: Date.now() }); } catch {} }
    }
    if (!ok && body.action === "info") await audit.add(st, "deny", user, "Чужой пытался открыть кабинет");
    if (!ok) return body.action === "info" ? out(200, { blocked: true }) : out(403, { error: "Кабинет доступен только в специальной группе", blocked: true });
  }
  const owner = adminList()[0] === String(user.id);

  // блокировки от админа
  const block = await blocks.getBlock(st, user.id);
  if (block.all) {
    return body.action === "info" ? out(200, { blocked: true, banned: true, blockTo: block.to }) : out(403, { error: "Доступ заблокирован админом", blocked: true, banned: true });
  }
  const section = blocks.sectionOf(String(body.action || ""));
  if (block.sections.includes(section)) return out(403, { error: "Этот раздел тебе закрыл админ" });
  const closed = admin ? {} : await blocks.getClosed(st);
  if (section in closed) return out(403, { error: blocks.closedText(closed[section]) });

  /* ---------- ёлочные игрушки: у каждого участника одна, отдельным ключом, чтобы никто не перетёр чужую ---------- */
  // ёлка открыта всем участникам группы; закрыть (оставить только админу) — переменная окружения TOYS_FOR_ALL=0
  if (/^toy(s$|_)/.test(String(body.action)) && !admin && process.env.TOYS_FOR_ALL === "0") return out(403, { error: "Ёлка пока закрыта" });

  // картинки нейросетью открыты всем; оставить только админу — переменная окружения TOY_AI_FOR_ALL=0
  // если нейросеть сломалась, на 15 минут закрываем её всем, кроме админа (потом пробуем снова)
  const AI_DOWN = "toy-ai-down", AI_DOWN_MS = 15 * 60 * 1000, AI_OFF = "Нейросеть временно не работает. Пока игрушку можно собрать самому.";
  const aiDown = async () => {
    const d = await st.get(AI_DOWN, { type: "json" }).catch(() => null);
    return d && d.error && Date.now() - d.ts < AI_DOWN_MS ? d : null;
  };
  const toyAiOpen = admin || process.env.TOY_AI_FOR_ALL !== "0";
  // не больше пяти картинок за 10 минут на человека; ключ не начинается с toy-<цифры>, в список игрушек не попадает
  const AI_MAX = 5, AI_WINDOW = 10 * 60 * 1000, rk = "toy-rate-" + user.id;
  const aiHits = async () => {
    try { return ((await st.get(rk, { type: "json" })) || []).filter((t) => Date.now() - t < AI_WINDOW); } catch { return []; }
  };
  if (body.action === "toy_gen") {
    if (!toyAiOpen || (!admin && (await aiDown()))) return out(503, { error: AI_OFF });
    const wish = String(body.wish || "").replace(/\s+/g, " ").trim().slice(0, 100);
    if (wish.length < 2) return out(400, { error: "Напиши, какую игрушку нарисовать" });
    const hits = await aiHits();
    if (hits.length >= AI_MAX) return out(429, { error: "Пять картинок за 10 минут — подожди немного" });
    hits.push(Date.now());
    try { await st.setJSON(rk, hits); } catch {}
    try {
      const image = await toyart.draw(wish, String(body.style || ""));
      await st.delete(AI_DOWN).catch(() => {}); // заработала: открываем всем
      return out(200, { image });
    } catch (e) {
      // картинки нет (отказ или сбой) — попытку возвращаем
      hits.pop();
      await st.setJSON(rk, hits).catch(() => {});
      // 400 и 504 — дело в описании или разовая задержка, из-за них раздел не закрываем
      if (![429, 502, 503].includes(e.status)) return out(e.status || 502, { error: e.message });
      await st.setJSON(AI_DOWN, { error: e.message, ts: Date.now() }).catch(() => {});
      if (admin) return out(e.status, { error: e.message });
      await audit.add(st, "error", user, "Нейросеть для игрушек не работает", e.message);
      return out(503, { error: AI_OFF });
    }
  }

  if (body.action === "toys" || body.action === "toy_set" || body.action === "toy_del") {
    const SLOTS = 84, MAX_TOYS = 4; // столько же задано в toys.js
    // у человека не больше четырёх ключей: toy-<id>, toy-<id>-2 … -4
    const keyOf = (n) => "toy-" + user.id + (n > 1 ? "-" + n : "");
    const load = async () => {
      const { blobs } = await st.list({ prefix: "toy-" });
      const all = await Promise.all(blobs.filter((b) => /^toy-\d+(-[2-4])?$/.test(b.key)).map(async (b) => {
        const t = await st.get(b.key, { type: "json" }).catch(() => null);
        const [, uid, n] = b.key.split("-");
        return t && { ...t, id: b.key.slice(4), uid, n: Number(n || 1) };
      }));
      // игрушкам без места (повешенным раньше) раздаём свободные по очереди
      const list = all.filter(Boolean).sort((a, b) => a.ts - b.ts);
      const taken = new Set(list.map((t) => t.slot).filter(Number.isInteger));
      let next = 0;
      for (const t of list) {
        if (Number.isInteger(t.slot)) continue;
        while (taken.has(next)) next++;
        t.slot = next;
        taken.add(next);
      }
      return list;
    };
    if (body.action === "toy_set") {
      const pick = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
      const list = await load();
      const own = list.filter((t) => t.uid === String(user.id));
      // key — номер своей игрушки, которую меняют или перевешивают; без него вешается новая
      const prev = body.key ? own.find((t) => t.n === body.key) : undefined;
      if (body.key && !prev) return out(404, { error: "Этой игрушки уже нет на ёлке" });
      let n = prev && prev.n;
      if (!n) for (let k = 1; k <= MAX_TOYS && !n; k++) if (!own.some((t) => t.n === k)) n = k;
      if (!n) return out(400, { error: "Больше четырёх игрушек повесить нельзя" });
      const slot = pick(body.slot, SLOTS);
      const hide = await testers.testerIds(st);
      if (list.some((t) => t.slot === slot && !hide.has(t.uid) && !(t.uid === String(user.id) && t.n === n))) return out(409, { error: "Это место уже заняли, выбери другое" });
      const wish = String(body.wish || "").replace(/\s+/g, " ").trim().slice(0, 60);
      // картинка нейросети приходит уже уменьшенной и без фона
      const sent = String(body.img || "");
      const img = sent.length < 90000 && /^data:image\/(webp|png);base64,[A-Za-z0-9+\/=]+$/.test(sent) ? sent : body.keep && prev ? prev.img : undefined;
      await st.setJSON(keyOf(n), { slot, shape: pick(body.shape, 7), color: pick(body.color, 8), deco: pick(body.deco, 5), img, wish, name: user.first_name || "?", ts: prev ? prev.ts : Date.now() });
    }
    // свои снимает каждый, чужие — только админ (на случай неподходящей игрушки)
    let removed = "";
    if (body.action === "toy_del") {
      if (admin && /^\d+(-[2-4])?$/.test(String(body.id || ""))) removed = String(body.id);
      else if ([1, 2, 3, 4].includes(body.key)) removed = keyOf(body.key).slice(4);
      else return out(403, { error: "Эту игрушку снять нельзя" });
      await st.delete("toy-" + removed);
    }
    // хранилище может ещё с минуту отдавать удалённое, поэтому убираем снятую из ответа сами
    const hide = admin ? new Set() : await testers.testerIds(st);
    const toys = (await load()).filter((t) => t.id !== removed && (t.uid === String(user.id) || !hide.has(t.uid))).map((t) => {
      const mine = t.uid === String(user.id);
      return { slot: t.slot, shape: t.shape, color: t.color, deco: t.deco, img: t.img, wish: t.wish, name: t.name, mine, key: mine ? t.n : undefined, id: admin ? t.id : undefined };
    });
    const down = await aiDown();
    const hits = await aiHits();
    // сколько попыток осталось и через сколько секунд освободится следующая
    const aiLeft = Math.max(0, AI_MAX - hits.length);
    const aiWait = aiLeft ? 0 : Math.ceil((Math.min(...hits) + AI_WINDOW - Date.now()) / 1000);
    // ошибку нейросети видит только админ
    return out(200, { toys, admin, ai: toyAiOpen && (admin || !down), aiError: admin && down ? down.error : undefined, aiLeft, aiWait });
  }

  /* ---------- профиль и подгруппы ---------- */
  if (body.action === "info") {
    const name = user.first_name || "";
    const username = user.username || "";
    let p = await getPerson(st, user.id);
    // вход пишем не чаще раза в 10 минут на человека
    if (!p || Date.now() - (p.seen || 0) > 600000) await audit.add(st, "login", user, "Открыл кабинет", body.session ? "из приложения" : "из Telegram");
    if (!p || p.name !== name || p.username !== username || Date.now() - (p.seen || 0) > 600000) {
      p = { ...(p || { sg: 0 }), id: user.id, name, username, ts: Date.now(), seen: Date.now() };
      try {
        await st.setJSON(personKey(user.id), p);
      } catch (e) {
        console.log("person save failed:", e.message);
      }
    }
    // подписан на уведомления: проверяем, дойдут ли они
    const dmOff = p.notif === 1 ? await checkDm(st, user.id) : false;
    return out(200, { blocks: block.sections, blockTo: block.to, closed,
      id: user.id,
      dmOff,
      botLink: botLink(),
      name,
      isAdmin: admin,
      player: admin || process.env.PLAYER_FOR_ALL === "1", // показывать ли плитку «Плеер»
      journal: journal.canJournal(user.id),
      appLink: process.env.APP_LINK || "",
      gamesLink: process.env.GAMES_LINK || "https://t.me/Armaturchic_bot/games?mode=fullscreen",
      testing: !!TM.on,
      news: Object.values(await loadNews(st)).reduce((m, n) => Math.max(m, n.ts || 0, n.upd || 0), 0),
      sg: p.sg || 0,
      hidden: cleanHidden(p.hidden),
      bd: p.bd || "",
      notif: p.notif === 1 || p.notif === -1 ? p.notif : 0,
      ai: admin || AI_FOR_ALL,
      voice: true,
      aiName: ai.NAME,
    });
  }

  /* ---------- Имена Лёхи: смотрят и добавляют все участники, удаляют все, кроме самого Лёхи ---------- */
  // пока включено тестирование, админ здесь считается Лёхой: так можно проверить запрет и кота
  const asLehi = async () => (admin && !!TM.on) || (await lehi.isTarget(st, user));
  // реестр «Рыцари и оруженосцы»: актуальные юзернеймы по закреплённым ID; сюда доходят только участники группы
  if (body.action === "registry") {
    return out(200, await registry.view(st, user.id));
  }
  if (body.action === "registry_set") {
    const r = await registry.setSquire(st, user.id, String(body.squire || ""));
    return r.error ? out(r.status, { error: r.error }) : out(200, r);
  }

  if (body.action === "lehi_names") {
    await lehi.remember(st, user).catch((e) => console.log("lehi remember failed:", e.message));
    return out(200, { items: await loadLehi(st), profile: await lehi.profile(st), locked: await asLehi(), test: admin && !!TM.on });
  }

  if (body.action === "lehi_add") {
    const name = String(body.name || "").trim().slice(0, 40);
    const when = String(body.when || "").trim().slice(0, 100);
    if (!name) return out(400, { error: "Напиши имя" });
    const items = await loadLehi(st);
    if (items.length >= LEHI_MAX) return out(400, { error: "Список заполнен" });
    const item = { id: crypto.randomUUID(), name, when };
    await st.setJSON("lehi-names", [...items, item]);
    return out(200, { item });
  }

  if (body.action === "lehi_del") {
    if (await asLehi()) return out(200, { locked: true });
    const items = await loadLehi(st);
    await st.setJSON("lehi-names", items.filter((x) => x.id !== body.id));
    return out(200, { ok: true });
  }

  // у Лёхи нет юзернейма: бот присылает нажавшему ссылку на профиль по ID
  if (body.action === "lehi_send") {
    const p = await lehi.profile(st);
    if (!p.id) return out(400, { error: "Профиль ещё не закреплён" });
    const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: user.id, text: `Профиль: <a href="tg://user?id=${p.id}">Лёха</a>`, parse_mode: "HTML" }),
    });
    if (!(await r.json()).ok) return out(502, { error: "Не получилось отправить. Напиши боту в личку и попробуй ещё раз" });
    return out(200, { ok: true });
  }

  /* ---------- день рождения (только свой) ---------- */
  if (body.action === "bd_set") {
    if (!(await isMember(user.id))) {
      return out(403, { error: "Указать день рождения могут только участники группы" });
    }
    const day = Number(body.day), month = Number(body.month);
    const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > maxDay) {
      return out(400, { error: "Некорректная дата" });
    }
    const name = user.first_name || "";
    const username = user.username || "";
    const p = (await getPerson(st, user.id)) || { sg: 0 };
    const bd = String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
    if (p.bd !== bd) delete p.bdDone;
    await st.setJSON(personKey(user.id), { ...p, id: user.id, name, username, bd, ts: Date.now() });
    return out(200, { bd });
  }

  // список дней рождений (имя и дата), ближайшие сверху
  if (body.action === "bd_list") {
    if (!(await isMember(user.id))) return out(403, { error: "Только для участников группы" });
    let list = [];
    try {
      const { blobs } = await st.list({ prefix: "person-" });
      list = (await Promise.all(blobs.map((b) => st.get(b.key, { type: "json" }).catch(() => null)))).filter((p) => p && p.bd);
    } catch (e) {
      console.log("bd list failed:", e.message);
    }
    const today = nskInfo().date;
    const hide = admin ? new Set() : await testers.testerIds(st);
    const items = list
      .filter((p) => p.id === user.id || !hide.has(String(p.id)))
      .map((p) => ({ name: p.name || "?", bd: p.bd, days: nextBd(p.bd, today), mine: p.id === user.id }))
      .sort((a, b) => a.days - b.days || a.name.localeCompare(b.name, "ru"));
    return out(200, { items });
  }

  if (body.action === "bd_clear") {
    const p = await getPerson(st, user.id);
    if (p) {
      delete p.bd;
      delete p.bdDone;
      await st.setJSON(personKey(user.id), p);
    }
    return out(200, { ok: true });
  }

  // плеер: общая библиотека mp3 (lib/music/library.js): загружают и слушают все, кому открыт плеер, удаляет только админ.
  // Сейчас плеер открыт только админу; открыть всем участникам — переменная окружения PLAYER_FOR_ALL=1
  if (/^player_/.test(String(body.action))) {
    if (!admin && process.env.PLAYER_FOR_ALL !== "1") return out(403, { error: "Плеер пока только для админа" });
    // подсказка жанра: ИИ ищет песню в интернете (lib/music/genre.js); не чаще 15 раз за 10 минут на человека
    if (body.action === "player_genre_guess") {
      const title = typeof body.title === "string" ? body.title.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      const artist = typeof body.artist === "string" ? body.artist.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      if (!title) return out(400, { error: "Укажи название" });
      const rk = "pgenre-rate-" + user.id;
      let hits = [];
      try { hits = ((await st.get(rk, { type: "json" })) || []).filter((t) => Date.now() - t < 10 * 60 * 1000); } catch {}
      if (hits.length >= 15) return out(429, { error: "Слишком часто. Подожди несколько минут или выбери жанр сам" });
      hits.push(Date.now());
      try { await st.setJSON(rk, hits); } catch {}
      return out(200, await require("../../lib/music/genre").guess(title, artist));
    }
    const r = await require("../../lib/music/library").handle(st, { id: user.id, name: user.first_name || user.name || user.username || "", admin }, body);
    return out(r.status, r.obj);
  }

  if (body.action === "people") {
    if (!admin) return out(403, { error: "Только для админа" });
    let list = [];
    try {
      const { blobs } = await st.list({ prefix: "person-" });
      list = (
        await Promise.all(blobs.map((b) => st.get(b.key, { type: "json" }).catch(() => null)))
      ).filter(Boolean);
    } catch (e) {
      console.log("people list failed:", e.message);
    }
    list.sort((a, b) => String(a.name).localeCompare(String(b.name), "ru"));
    const tset = await testers.testerIds(st);
    return out(200, {
      people: (await Promise.all(list.map(async (p) => ({ ...p, block: await blocks.getBlockRaw(st, p.id) })))).map((p) => ({ tester: tset.has(String(p.id)), blocked: p.block.all ? "all" : p.block.sections.length ? "part" : "", id: p.id, name: p.name, username: p.username, sg: p.sg || 0, bd: p.bd || "", notif: p.notif === 1 || p.notif === -1 ? p.notif : 0, dmOff: !!p.dmOff, ts: p.seen || p.ts || 0 })),
    });
  }

  /* ---------- закрытие разделов для всех: только админ ---------- */
  if (/^closed_(list|set|open)$/.test(String(body.action))) {
    if (!admin) return out(403, { error: "Только для админа" });
    const next = await blocks.getPlanned(st);
    if (body.action === "closed_set") {
      const list = blocks.SECTIONS.filter((s) => Array.isArray(body.sections) && body.sections.includes(s));
      if (!list.length) return out(400, { error: "Отметь хотя бы один раздел" });
      const reason = String(body.reason || "").replace(/\s+/g, " ").trim().slice(0, 200);
      const bad = blocks.periodError(body.from, body.to);
      if (bad) return out(400, { error: bad });
      list.forEach((s) => (next[s] = { reason, from: Number(body.from) || undefined, to: Number(body.to) || undefined }));
      await st.setJSON("closed", next);
    } else if (body.action === "closed_open") {
      delete next[String(body.section)];
      await st.setJSON("closed", next);
    }
    return out(200, { closed: next }); // не перечитываем: хранилище может отдать старое
  }

  /* ---------- тестовые аккаунты: только админ ---------- */
  if (body.action === "tester_link") {
    if (!admin) return out(403, { error: "Только для админа" });
    const code = require("crypto").randomBytes(12).toString("hex");
    await st.setJSON("testcode-" + code, { exp: Date.now() + 15 * 60 * 1000 });
    return out(200, { link: botLink().replace(/start=.*$/, "start=test_" + code) });
  }
  if (body.action === "tester_remove") {
    if (!admin) return out(403, { error: "Только для админа" });
    const id = String(body.id || "");
    // удаляем данные только у тестового: обычного участника так стереть нельзя
    if (!/^\d{1,20}$/.test(id) || !(await testers.isTester(id, st))) return out(404, { error: "Это не тестовый аккаунт" });
    await purge(st, id);
    await st.delete("block-" + id);
    await testers.removeTester(st, id);
    return out(200, { ok: true });
  }

  /* ---------- профиль участника: только админ ---------- */
  if (/^user_(get|block|toys_clear)$/.test(String(body.action))) {
    if (!admin) return out(403, { error: "Только для админа" });
    const id = String(body.id || "");
    if (!/^\d{1,20}$/.test(id)) return out(400, { error: "Плохой id" });
    const toyKeys = async () => (await st.list({ prefix: "toy-" + id })).blobs.map((b) => b.key).filter((k) => k === "toy-" + id || new RegExp("^toy-" + id + "-[2-4]$").test(k));
    if (body.action === "user_block") {
      if (isAdmin(id)) return out(400, { error: "Админа заблокировать нельзя" });
      const some = body.all || (Array.isArray(body.sections) && body.sections.length);
      const bad = some ? blocks.periodError(body.from, body.to) : "";
      if (bad) return out(400, { error: bad });
      return out(200, { block: await blocks.setBlock(st, id, body.all, body.sections, body.from, body.to) });
    }
    if (body.action === "user_toys_clear") {
      await Promise.all((await toyKeys()).map((k) => st.delete(k)));
      return out(200, { toys: 0 });
    }
    const p = await getPerson(st, id);
    if (!p) return out(404, { error: "Человек не найден" });
    return out(200, {
      user: { id: p.id, name: p.name || "", username: p.username || "", sg: p.sg || 0, bd: p.bd || "", notif: p.notif || 0, dmOff: !!p.dmOff, ts: p.seen || p.ts || 0, admin: isAdmin(id) },
      block: await blocks.getBlockRaw(st, id),
      tester: await testers.isTester(id, st),
      toys: (await toyKeys()).length,
    });
  }

  if (body.action === "setsg") {
    if (!admin) return out(403, { error: "Только для админа" });
    const sg = Number(body.sg);
    if (![0, 1, 2].includes(sg)) return out(400, { error: "Подгруппа 1, 2 или без подгруппы" });
    const id = String(body.id || "");
    if (!/^\d{1,20}$/.test(id)) return out(400, { error: "Плохой id" });
    const p = await getPerson(st, id);
    if (!p) return out(404, { error: "Человек не найден" });
    p.sg = sg;
    await st.setJSON(personKey(id), p);
    return out(200, { ok: true });
  }

  // участник ставит себе подгруппу (через ИИ-помощника, после подтверждения)
  if (body.action === "sg_self") {
    if (!(await isMember(user.id))) return out(403, { error: "Только для участников группы" });
    const sg = Number(body.sg);
    if (![0, 1, 2].includes(sg)) return out(400, { error: "Подгруппа 1, 2 или без подгруппы" });
    const p = (await getPerson(st, user.id)) || { sg: 0 };
    await st.setJSON(personKey(user.id), { ...p, id: user.id, name: user.first_name || p.name || "", username: user.username || p.username || "", sg, ts: Date.now() });
    return out(200, { sg });
  }

  /* ---------- уведомления об изменениях пар: 1 — да, -1 — выключены, 0 — ещё не отвечал ---------- */
  if (body.action === "notif_set") {
    const v = Number(body.value);
    if (![1, -1, 0].includes(v)) return out(400, { error: "Плохое значение" });
    const p = (await getPerson(st, user.id)) || { sg: 0 };
    await st.setJSON(personKey(user.id), { ...p, id: user.id, name: user.first_name || p.name || "", username: user.username || p.username || "", notif: v, ts: Date.now() });
    return out(200, { notif: v, dmOff: v === 1 ? await checkDm(st, user.id) : false });
  }

  // повторная проверка после того, как человек разрешил боту писать
  if (body.action === "dm_check") {
    return out(200, { dmOff: await checkDm(st, user.id) });
  }

  if (body.action === "tiles_set") {
    if (!Array.isArray(body.hidden)) return out(400, { error: "Плохое значение" });
    const hidden = cleanHidden(body.hidden);
    const p = (await getPerson(st, user.id)) || { sg: 0 };
    await st.setJSON(personKey(user.id), { ...p, id: user.id, name: user.first_name || p.name || "", username: user.username || p.username || "", hidden, ts: Date.now() });
    return out(200, { hidden });
  }

  /* ---------- отмена пар для блока «Идёт / следующая пара» ---------- */
  // правки только для виджета в Кабинете: расписание на сайте и посты бота они не меняют
  if (body.action === "sch_over" || body.action === "sch_set") {
    const nw = nskInfo();
    let over = {};
    try { over = (await st.get("schover", { type: "json" })) || {}; } catch {}
    // старые даты выбрасываем
    Object.keys(over).forEach((d) => { if (d < nw.date) delete over[d]; });
    if (body.action === "sch_over") return out(200, { over });
    if (!admin) return out(403, { error: "Только для админа" });
    const date = String(body.date || "");
    const num = String(body.num || "");
    const sg = Number(body.sg || 0);
    if (![nw.date, nw.tomorrow].includes(date)) return out(400, { error: "Можно менять только сегодня и завтра" });
    if (!/^\d{1,2}$/.test(num)) return out(400, { error: "Плохой номер пары" });
    if (![0, 1, 2].includes(sg)) return out(400, { error: "Плохая подгруппа" });
    const t = String(body.type || "");
    const list = ((over[date] || {})[num] || []).filter((o) => o.sg !== sg);
    if (t === "cancel") list.push({ sg, t: "cancel" });
    else if (t === "early") {
      const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(body.end || ""));
      if (!m) return out(400, { error: "Укажи время в виде 10:15" });
      list.push({ sg, t: "early", end: m[1].padStart(2, "0") + ":" + m[2] });
    } else if (t !== "clear") return out(400, { error: "Неизвестное действие" });
    over[date] = over[date] || {};
    if (list.length) over[date][num] = list; else delete over[date][num];
    if (!Object.keys(over[date]).length) delete over[date];
    await st.setJSON("schover", over);
    if (t !== "clear") {
      // сообщаем подписавшимся (бот может писать только тем, кто его запускал)
      try {
        const [yy, mm, dd] = date.split("-");
        const when = date === nw.date ? "сегодня" : "завтра";
        const who = sg ? `${sg} подгруппа: ` : "";
        const what = t === "cancel" ? "пару отменили" : `отпускают раньше, до ${list[list.length - 1].end}`;
        const text = `<b>📢 Изменение в расписании (${when}, ${dd}.${mm})</b>\n\n${who}${num} пара — ${what}.`;
        const { blobs } = await st.list({ prefix: "person-" });
        const people = (await Promise.all(blobs.map((b) => st.get(b.key, { type: "json" }).catch(() => null)))).filter(Boolean);
        const to = people.filter((x) => x.notif === 1 && x.id !== user.id && (!sg || !x.sg || x.sg === sg));
        // не держим ответ админу дольше 4 с, даже если Telegram тормозит
        await Promise.race([Promise.all(to.map(async (x) => markDm(st, x.id, dmBlocked(await dm(x.id, text, { parse_mode: "HTML" }))))), new Promise((r) => setTimeout(r, 4000))]);
      } catch (e) {
        console.log("notify failed:", e.message);
      }
    }
    return out(200, { over });
  }

  /* ---------- журнал оценок: пока только админ ---------- */
  if (String(body.action || "").startsWith("jr_")) {
    if (!journal.canJournal(user.id)) return out(403, { error: "Журнал пока доступен только админу" });
    const suggest = async () => {
      try { return [...subjectsOf(await getSchedule(event, { maxAge: 10 * 60 * 1000 })).values()].sort((a, b) => a.localeCompare(b, "ru")); } catch { return []; }
    };
    try {
      const r = await journal.handle(st, { ...body, today: nskInfo().date }, { suggest });
      return r.error ? out(r.status, { error: r.error }) : out(200, r);
    } catch (e) {
      if (!e.status) throw e;
      return out(e.status, { error: e.message, retry: e.retry });
    }
  }

  /* ---------- улучшения ---------- */
  if (body.action === "ideas") {
    const ideas = await loadIdeas(st);
    const items = Object.values(ideas)
      .sort((a, b) => b.ts - a.ts)
      .map((i) => ideaView(i, user.id));
    return out(200, { items });
  }

  if (body.action === "idea_add") {
    if (!(await isMember(user.id))) {
      return out(403, { error: "Предлагать идеи могут только участники группы" });
    }
    const text = String(body.text || "").replace(/\s+/g, " ").trim();
    if (text.length < 5) return out(400, { error: "Опиши идею подробнее (минимум 5 символов)" });
    if (text.length > 300) return out(400, { error: "Слишком длинно, максимум 300 символов" });
    const ideas = await loadIdeas(st);
    const waiting = Object.values(ideas).filter((i) => i.author === user.id && i.status === "review").length;
    if (!admin && waiting >= 5) {
      return out(400, { error: "У тебя уже 5 идей на проверке. Дождись ответа" });
    }
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const idea = {
      id, text, author: user.id, authorName: user.first_name || "?",
      status: "review", comment: "", ts: Date.now(),
    };
    ideas[id] = idea;
    await st.setJSON("ideas", ideas);
    for (const a of adminList()) {
      if (a !== String(user.id)) await dm(a, `Новая идея от ${idea.authorName}:\n${text}`);
    }
    return out(200, { item: ideaView(idea, user.id) });
  }

  if (body.action === "idea_del") {
    const ideas = await loadIdeas(st);
    const i = ideas[body.id];
    if (!i) return out(404, { error: "Идея не найдена" });
    if (!admin && !(i.author === user.id && i.status === "review")) {
      return out(403, { error: "Удалить можно только свою идею, пока она на проверке" });
    }
    delete ideas[body.id];
    await st.setJSON("ideas", ideas);
    return out(200, { ok: true });
  }

  if (body.action === "idea_set") {
    if (!admin) return out(403, { error: "Только для админа" });
    if (!STATUS[body.status]) return out(400, { error: "Неизвестный статус" });
    const ideas = await loadIdeas(st);
    const i = ideas[body.id];
    if (!i) return out(404, { error: "Идея не найдена" });
    const comment = String(body.comment || "").trim().slice(0, 200);
    const changed = i.status !== body.status || (i.comment || "") !== comment;
    i.status = body.status;
    i.comment = comment;
    await st.setJSON("ideas", ideas);
    if (changed && i.author !== user.id) {
      await dm(
        i.author,
        `Твоя идея «${i.text.slice(0, 80)}»\nСтатус: ${STATUS[i.status]}` +
          (comment ? `\nКомментарий: ${comment}` : "")
      );
    }
    return out(200, { item: ideaView(i, user.id) });
  }
  
  /* ---------- таблица лидеров игр: у каждого участника хранится лучший результат в каждой игре ---------- */
  if (body.action === "lb_submit" || body.action === "lb_get") {
    const LB_MAX = { blocks: 180, runner: 2000000, racer: 200000 }; // потолок правдоподобного результата
    const game = String(body.game || "");
    if (!LB_MAX[game]) return out(400, { error: "Нет такой игры" });
    const key = game === "runner" ? "lb-runner-pts" : "lb-" + game; // у раннера таблица по очкам: старую (метры) не смешиваем
    let table = {};
    try { table = (await st.get(key, { type: "json" })) || {}; } catch (e) { console.log("lb read failed:", e.message); }
    if (body.action === "lb_submit") {
      const score = Math.floor(Number(body.score));
      if (!Number.isFinite(score) || score < 1 || score > LB_MAX[game]) return out(400, { error: "Плохой результат" });
      const me = table[user.id];
      const name = (user.first_name || user.username || "Игрок").slice(0, 30);
      if (!me || score > me.s || me.n !== name) {
        table[user.id] = { n: name, s: Math.max(score, me ? me.s : 0), t: me && score <= me.s ? me.t : Date.now() };
        try { await st.setJSON(key, table); } catch (e) { console.log("lb save failed:", e.message); }
      }
    }
    const rows = Object.entries(table)
      .map(([id, r]) => ({ id, name: r.n, score: r.s, ts: r.t }))
      .sort((x, y) => y.score - x.score || x.ts - y.ts);
    const mine = rows.findIndex((r) => r.id === String(user.id));
    return out(200, {
      top: rows.slice(0, 20).map((r, i) => ({ place: i + 1, name: r.name, score: r.score, me: r.id === String(user.id) })),
      mine: mine < 0 ? null : { place: mine + 1, score: rows[mine].score },
      total: rows.length,
    });
  }

  /* ---------- облачное сохранение игр: прогресс, монеты, скины переживают очистку кеша и смену телефона ---------- */
  if (body.action === "save_get" || body.action === "save_put") {
    const key = "sv-" + user.id, GAMES_OK = ["blocks", "racer", "runner"];
    let all = {};
    try { all = (await st.get(key, { type: "json" })) || {}; } catch (e) { console.log("save read failed:", e.message); if (body.action === "save_put") return out(500, { error: "Не удалось прочитать сохранение" }); }
    if (body.action === "save_put") {
      const game = String(body.game || "");
      if (!GAMES_OK.includes(game) || !body.data || typeof body.data !== "object" || Array.isArray(body.data)) return out(400, { error: "Плохое сохранение" });
      const raw = JSON.stringify(body.data);
      if (raw.length > 30000) return out(400, { error: "Сохранение слишком большое" });
      all[game] = { d: body.data, t: Date.now() };
      try { await st.setJSON(key, all); } catch (e) { console.log("save write failed:", e.message); return out(500, { error: "Не удалось сохранить" }); }
      return out(200, { ok: true });
    }
    const saves = {};
    for (const g of GAMES_OK) if (all[g]) saves[g] = all[g].d;
    return out(200, { saves });
  }

  if (String(body.action || "").startsWith("gidea_")) return gameIdeas({ st, body, user, admin });

    /* ---------- домашка ---------- */
  if (body.action === "hw_file") {
    const uid = String(body.uid || "");
    const i = Number(body.i), n = Number(body.n);
    if (!/^[\w-]{6,40}$/.test(uid) || !Number.isInteger(i) || !Number.isInteger(n) || i < 0 || n < 1 || n > HW_MAX_CHUNKS || i >= n) {
      return out(400, { error: "Плохой запрос загрузки" });
    }
    const mat = body.purpose === "mat";
    if (mat && !admin) return out(403, { error: "Материалы загружает только админ" });
    if (i === 0 && !mat && !(await isMember(user.id))) {
      return out(403, { error: "Загружать домашку могут только участники группы" });
    }
    const key = (k) => `hwc-${user.id}-${uid}-${k}`;
    await st.set(key(i), String(body.data || ""));
    if (i < n - 1) return out(200, { ok: true });

    // последний кусок: собираем файл
    const parts = [];
    for (let k = 0; k < n; k++) {
      let part = k === n - 1 ? String(body.data || "") : null;
      for (let t = 0; t < 4 && !part; t++) {
        try {
          part = await st.get(key(k));
        } catch (e) {
          console.log("chunk read failed:", e.message);
        }
        if (!part) await new Promise((r) => setTimeout(r, 600));
      }
      if (!part) return out(500, { error: "Не удалось собрать файл, попробуй ещё раз" });
      parts.push(Buffer.from(part, "base64"));
    }
    for (let k = 0; k < n; k++) {
      try {
        await st.delete(key(k));
      } catch {}
    }
    const buf = Buffer.concat(parts);
    if (!buf.length || buf.length > HW_MAX_BYTES) {
      return out(400, { error: "Файл пустой или больше 15 МБ" });
    }

    const kind = mat ? "document" : ["photo", "video", "document"].includes(body.kind) ? body.kind : "document";
    const name = String(body.name || "file").slice(0, 80);
    const sendOne = async (method, field) => {
      const fd = new FormData();
      fd.append("chat_id", String(user.id));
      fd.append("caption", mat ? "Файл для раздела «Информатика»." : "Файл для домашки. В группу уйдёт в назначенный день.");
      fd.append(field, new Blob([buf]), name);
      const j = await (await fetch(tgUrl(method), { method: "POST", body: fd })).json();
      console.log(method, JSON.stringify(j).slice(0, 200));
      if (!j.ok) return null;
      const r = j.result;
      if (r.photo) return { file_id: r.photo[r.photo.length - 1].file_id, kind: "photo", name };
      if (r.video) return { file_id: r.video.file_id, kind: "video", name };
      if (r.document) return { file_id: r.document.file_id, kind: "document", name };
      return null;
    };
    let res = null;
    if (kind === "photo") res = await sendOne("sendPhoto", "photo");
    else if (kind === "video") res = await sendOne("sendVideo", "video");
    if (!res) res = await sendOne("sendDocument", "document");
    if (!res) {
      return out(502, { error: "Telegram не принял файл. Напиши боту /start в личку и попробуй другой файл" });
    }
    return out(200, { ...res, size: buf.length });
  }

  /* ---------- обновления: админ шлёт сообщение в группу ---------- */
  if (body.action === "upd_list") {
    if (!admin) return out(403, { error: "Только для админа" });
    let items = [];
    try { items = (await st.get(UPD_KEY, { type: "json" })) || []; } catch {}
    return out(200, { items });
  }
  if (body.action === "upd_send") {
    if (!admin) return out(403, { error: "Только для админа" });
    const text = String(body.text || "").trim();
    if (!text) return out(400, { error: "Напиши текст обновления" });
    if (text.length > UPD_MAX) return out(400, { error: `Слишком длинно, максимум ${UPD_MAX} символов` });
    try {
      await sendUpdate(text);
    } catch (e) {
      return out(502, { error: e.message });
    }
    let items = [];
    try { items = (await st.get(UPD_KEY, { type: "json" })) || []; } catch {}
    items.unshift({ ts: Date.now(), text, author: user.id });
    await st.setJSON(UPD_KEY, items.slice(0, 10));
    return out(200, { ok: true, items: items.slice(0, 10) });
  }

  /* ---------- новости ---------- */
  if (body.action === "news_list") {
    const all = await loadNews(st);
    return out(200, { items: Object.values(all).sort((a, b) => b.ts - a.ts).map(newsCard) });
  }
  if (body.action === "news_get") {
    const n = (await loadNews(st))[String(body.id || "")];
    if (!n) return out(404, { error: "Новость не найдена" });
    return out(200, { id: n.id, title: n.title, summary: n.summary || "", body: n.body, ts: n.ts, upd: n.upd || 0 });
  }
  if (body.action === "news_save") {
    if (!admin) return out(403, { error: "Только для админа" });
    const title = String(body.title || "").replace(/\s+/g, " ").trim();
    if (!title) return out(400, { error: "Напиши заголовок" });
    if (title.length > 100) return out(400, { error: "Заголовок слишком длинный, максимум 100 символов" });
    const summary = String(body.summary || "").replace(/\s+/g, " ").trim().slice(0, 200);
    const html = sanNews(body.body);
    if (!newsPlain(html) && !newsImgIds(html).length) return out(400, { error: "Напиши текст новости" });
    const all = await loadNews(st);
    const old = all[String(body.id || "")];
    const id = old ? old.id : Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    all[id] = { id, title, summary, body: html, ts: old ? old.ts : Date.now(), upd: old ? Date.now() : 0, author: user.id };
    await st.setJSON("news", all);
    // картинки, которые убрали из текста, удаляем
    if (old) {
      const keep = new Set(newsImgIds(html));
      for (const x of newsImgIds(old.body)) if (!keep.has(x)) await st.delete("newsimg-" + x).catch(() => {});
    }
    return out(200, { id });
  }
  if (body.action === "news_del") {
    if (!admin) return out(403, { error: "Только для админа" });
    const all = await loadNews(st);
    const n = all[String(body.id || "")];
    if (!n) return out(404, { error: "Новость не найдена" });
    delete all[n.id];
    await st.setJSON("news", all);
    for (const x of newsImgIds(n.body)) await st.delete("newsimg-" + x).catch(() => {});
    return out(200, { ok: true });
  }
  if (body.action === "news_img") {
    if (!admin) return out(403, { error: "Только для админа" });
    let buf;
    try {
      buf = Buffer.from(String(body.data || ""), "base64");
    } catch {
      return out(400, { error: "Плохая картинка" });
    }
    if (buf.length < 100 || buf.length > 3.5 * 1024 * 1024) return out(400, { error: "Картинка слишком большая (до 3 МБ)" });
    if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return out(400, { error: "Нужен JPEG" });
    const id = require("crypto").randomBytes(8).toString("hex");
    await st.set("newsimg-" + id, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    return out(200, { url: `/.netlify/functions/news-img?id=${id}` });
  }

  /* ---------- мини-реклама ---------- */
  if (/^ad_(get|off|list|save|del|toggle|move)$/.test(String(body.action))) {
    const ads = (await st.get("ads", { type: "json" })) || []; // порядок = приоритет: верхняя показывается первой, новая встаёт наверх
    const offKey = "adoff-" + user.id; // что человек попросил больше не показывать
    if (body.action === "ad_get") {
      const off = (await st.get(offKey, { type: "json" })) || [];
      const skip = Array.isArray(body.skip) ? body.skip : [];
      return out(200, { ads: ads.filter((a) => a.on && !off.includes(a.id) && !skip.includes(a.id)) });
    }
    if (body.action === "ad_off") {
      // приходят все отмеченные за заход: если прошлая запись ещё не видна, она не потеряется
      const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
      const off = (await st.get(offKey, { type: "json" })) || [];
      // храним только существующие, чтобы список не рос бесконечно
      await st.setJSON(offKey, [...new Set([...off, ...ids])].filter((x) => ads.some((a) => a.id === x)));
      return out(200, { ok: true });
    }
    if (!admin) return out(403, { error: "Только для админа" });
    if (body.action === "ad_list") return out(200, { items: ads });
    let next = ads;
    if (body.action === "ad_save") {
      const img = String(body.img || "");
      if (!/^[a-f0-9]{16}$/.test(img)) return out(400, { error: "Выбери картинку" });
      const button = String(body.button || "").replace(/\s+/g, " ").trim().slice(0, 30);
      let url = "", section = "";
      if (button) {
        const SECTIONS = ["schedule", "news", "bells", "mine", "ideas", "hw", "mat", "bd", "knights", "games", "tree"];
        if (SECTIONS.includes(body.section)) section = body.section;
        else {
          url = String(body.url || "").trim();
          if (!/^https:\/\/[^\s]{3,290}$/i.test(url)) return out(400, { error: "Ссылка должна начинаться с https://" });
        }
      }
      if (ads.length >= 30) return out(400, { error: "Слишком много реклам, удали старые" });
      next = [{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), img, button, url, section, on: true, ts: Date.now() }, ...ads];
    } else {
      const ad = ads.find((a) => a.id === body.id);
      if (!ad) return out(404, { error: "Реклама не найдена" });
      if (body.action === "ad_move") {
        const i = ads.indexOf(ad), k = i + (body.up ? -1 : 1);
        next = [...ads];
        if (k >= 0 && k < ads.length) [next[i], next[k]] = [next[k], next[i]];
      } else if (body.action === "ad_toggle") next = ads.map((a) => (a === ad ? { ...a, on: !a.on } : a));
      else {
        next = ads.filter((a) => a !== ad);
        await st.delete("newsimg-" + ad.img).catch(() => {});
      }
    }
    await st.setJSON("ads", next);
    return out(200, { items: next }); // не перечитываем: хранилище может отдать старое
  }

  /* ---------- логи: только админ ---------- */
  if (body.action === "log_list") {
    if (!admin) return out(403, { error: "Только для админа" });
    if (!body.before) await audit.cleanup(st);
    return out(200, await audit.list(st, { day: body.day, kind: String(body.kind || ""), before: String(body.before || "") }));
  }

  /* ---------- режим тестирования ---------- */
  if (body.action === "test_get") {
    if (!admin) return out(403, { error: "Только для админа" });
    return out(200, { on: !!TM.on, owner, chat: owner ? String(TM.chat || "") : "" });
  }
  if (body.action === "test_set") {
    if (!admin) return out(403, { error: "Только для админа" });
    const t = await loadTest(st);
    if (typeof body.on === "boolean") t.on = body.on;
    if (owner && typeof body.chat === "string") {
      const c = body.chat.trim();
      if (c && !/^-?\d{5,20}$/.test(c)) return out(400, { error: "ID чата — число, обычно с минусом, например -1001234567890" });
      t.chat = c;
    }
    await saveTest(st, t);
    return out(200, { on: !!t.on, owner, chat: owner ? String(t.chat || "") : "" });
  }

  if (body.action === "test_run") {
    if (!admin) return out(403, { error: "Только для админа" });
    const chat = process.env.CHAT_ID;
    if (!TM.on || String(chat) === String(realChat())) return out(400, { error: "Сначала включи тестирование и укажи ID тестового чата" });
    const what = String(body.what || "");
    const tgSend = async (payload) => {
      const j = await (await fetch(tgUrl("sendMessage"), { method: "POST", headers: H, body: JSON.stringify({ chat_id: chat, ...payload }) })).json();
      if (!j.ok) throw new Error("Telegram: " + (j.description || "не отправилось"));
    };
    try {
      if (what === "schedule_today" || what === "schedule_tomorrow") {
        const s = await getSchedule(event);
        const n = nskInfo();
        const day = s.days.find((d) => d.date === (what === "schedule_today" ? n.date : n.tomorrow));
        if (!day) return out(400, { error: "Этого дня нет в расписании на сайте" });
        const prefix = what === "schedule_today" ? "Сегодня" : "Завтра";
        await sendDayTo({ ...day, title: `${prefix}, ${day.label}` }, `${prefix}, ${day.label}`, chat, null, event);
      } else if (what === "birthday") {
        const nm = String(user.first_name || "именинник").replace(/&/g, "&amp;").replace(/</g, "&lt;");
        await tgSend({ text: `🎉 Сегодня день рождения у <a href="tg://user?id=${user.id}">${nm}</a>!\nПоздравляем и желаем всего самого лучшего! 🎂`, parse_mode: "HTML" });
      } else if (what === "holiday") {
        const text = HOLIDAYS[nskInfo().date.slice(5)] || Object.values(HOLIDAYS)[0];
        await tgSend({ text });
      } else if (what === "newyear") {
        const year = new Date(Date.now() + 7.5 * 3600e3).getUTCFullYear();
        await tgSend({ text: `🎄🎆 С Новым ${year} годом, группа!\nПусть этот год будет лёгким на сессии и щедрым на выходные! 🥂` });
      } else if (what === "homework") {
        const all = await loadHw(st);
        const list = Object.values(all).sort((a, b) => (b.ts || 0) - (a.ts || 0));
        const h = latestPosted(all, nskInfo().date)[0] || list[0];
        if (!h) return out(400, { error: "Домашки пока нет" });
        if (!(await postHomework(h, chat))) return out(502, { error: "Не удалось отправить домашку" });
      } else if (what === "update") {
        const text = String(body.text || "").trim();
        if (!text) return out(400, { error: "Напиши текст обновления" });
        await sendUpdate(text.slice(0, UPD_MAX));
      } else return out(400, { error: "Неизвестное действие" });
    } catch (e) {
      return out(502, { error: e.message });
    }
    return out(200, { ok: true });
  }

  /* ---------- личная рассылка (только в лс) ---------- */
  if (body.action === "dm_send") {
    if (!admin) return out(403, { error: "Только для админа" });
    const text = String(body.text || "").trim();
    if (!text) return out(400, { error: "Напиши текст" });
    if (text.length > 3500) return out(400, { error: "Слишком длинно, максимум 3500 символов" });
    const f = body.filter || {};
    const ids = Array.isArray(body.ids) ? body.ids.map(String).filter((x) => /^\d{1,20}$/.test(x)) : [];
    let list = [];
    try {
      const { blobs } = await st.list({ prefix: "person-" });
      list = (await Promise.all(blobs.map((x) => st.get(x.key, { type: "json" }).catch(() => null)))).filter(Boolean);
    } catch (e) {
      return out(502, { error: "Не получилось прочитать список: " + e.message });
    }
    const hasBd = (p) => /^\d{2}-\d{2}$/.test(p.bd || "");
    let to;
    if (ids.length) to = list.filter((p) => ids.includes(String(p.id)));
    else {
      to = list.filter((p) => {
        const n = p.notif === 1 || p.notif === -1 ? p.notif : 0;
        if (f.notif === "on" && n !== 1) return false;
        if (f.notif === "off" && n !== -1) return false;
        if (f.notif === "none" && n !== 0) return false;
        if (f.bd === "set" && !hasBd(p)) return false;
        if (f.bd === "unset" && hasBd(p)) return false;
        if ([1, 2].includes(Number(f.sg)) && (p.sg || 0) !== Number(f.sg)) return false;
        return true;
      });
    }
    if (!to.length) return out(400, { error: "Под такой фильтр никто не попал" });
    let sent = 0, failed = 0;
    const t0 = Date.now();
    for (let i = 0; i < to.length; i += 15) {
      if (Date.now() - t0 > 8000) { failed += to.length - i; break; }
      const res = await Promise.all(to.slice(i, i + 15).map(async (p) => {
        try {
          const r = await fetch(tgUrl("sendMessage"), { method: "POST", headers: H, body: JSON.stringify({ chat_id: p.id, text }) });
          return r.ok;
        } catch { return false; }
      }));
      res.forEach((ok) => (ok ? sent++ : failed++));
    }
    return out(200, { ok: true, sent, failed, total: to.length });
  }

  /* ---------- Информатика: материалы ---------- */
  if (body.action === "mat_list") {
    if (!(await isMember(user.id))) return out(403, { error: "Только для участников группы" });
    const items = Object.values(await loadMat(st))
      .sort((a, b) => b.ts - a.ts)
      .map((m) => matView(m, admin));
    return out(200, { items, subjects: MAT_SUBJ });
  }

  if (body.action === "mat_add") {
    if (!admin) return out(403, { error: "Материалы добавляет только админ" });
    const subj = String(body.subj || "");
    if (!MAT_SUBJ[subj]) return out(400, { error: "Выбери предмет" });
    const f = body.file || {};
    if (typeof f.file_id !== "string" || !f.file_id) return out(400, { error: "Сначала загрузи файл" });
    const name = String(f.name || "файл").slice(0, 80);
    const title = String(body.title || "").replace(/\s+/g, " ").trim().slice(0, 120) || name;
    const all = await loadMat(st);
    if (Object.keys(all).length >= MAT_MAX) return out(400, { error: "Слишком много материалов, удали ненужные" });
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    all[id] = { id, subj, title, name, size: Number(f.size) || 0, file_id: f.file_id.slice(0, 250), ts: Date.now(), author: user.id };
    await st.setJSON(MAT_KEY, all);
    return out(200, { item: matView(all[id], admin) });
  }

  if (body.action === "mat_del") {
    if (!admin) return out(403, { error: "Удалять материалы может только админ" });
    const all = await loadMat(st);
    if (!all[body.id]) return out(404, { error: "Материал не найден" });
    delete all[body.id];
    await st.setJSON(MAT_KEY, all);
    return out(200, { ok: true });
  }

  // получить файл: бот присылает его в личку
  if (body.action === "mat_get") {
    if (!(await isMember(user.id))) return out(403, { error: "Только для участников группы" });
    const m = (await loadMat(st))[body.id];
    if (!m) return out(404, { error: "Материал не найден" });
    const j = await (
      await fetch(tgUrl("sendDocument"), {
        method: "POST",
        headers: H,
        body: JSON.stringify({ chat_id: user.id, document: m.file_id, caption: `${m.title}\n${MAT_SUBJ[m.subj] || ""}` }),
      })
    ).json();
    console.log("mat_get", JSON.stringify(j).slice(0, 200));
    if (!j.ok) return out(502, { error: "Не получилось отправить. Напиши боту /start в личку и попробуй снова" });
    return out(200, { ok: true });
  }

  // расписание для привязки домашки к паре (из кэша; если сайт недоступен — null)
  const schedule = async () => {
    try {
      return await getSchedule(event, { maxAge: 10 * 60 * 1000 });
    } catch (e) {
      console.log("hw: расписание недоступно:", e.message);
      return null;
    }
  };

  // общая проверка полей домашки для hw_add и hw_edit
  const hwClean = async () => {
    let subject = String(body.subject || "").replace(/\s+/g, " ").trim();
    if (!subject) return { error: "Выбери предмет" };
    if (subject.length > 120) return { error: "Слишком длинное название предмета" };
    let sg = Number(body.sg) === 1 || Number(body.sg) === 2 ? Number(body.sg) : 0;
    const sch = await schedule();
    if (sch) {
      const known = subjectsOf(sch).get(norm(subject));
      if (!known) return { error: "Такого предмета нет в расписании. Выбери из списка" };
      subject = known;
      // у предметов по подгруппам (иностранный язык, компьютерная графика) подгруппа обязательна
      if (subgroupSubjects(sch).has(norm(subject))) {
        if (!sg) return { error: "Выбери подгруппу" };
      } else sg = 0;
    }
    const text = String(body.text || "").trim();
    if (text.length > 900) return { error: "Текст слишком длинный, максимум 900 символов" };
    const files = (Array.isArray(body.files) ? body.files : [])
      .slice(0, HW_MAX_FILES)
      .filter((f) => f && typeof f.file_id === "string" && ["photo", "video", "document"].includes(f.kind))
      .map((f) => ({ file_id: f.file_id.slice(0, 250), kind: f.kind, name: String(f.name || "").slice(0, 80) }));
    // если часть вложений отсеялась (битый file_id, лишние), не отправляем молча без них
    if (body.nfiles !== undefined && Number(body.nfiles) !== files.length) {
      return { error: "Не все вложения загрузились. Загрузи их заново и повтори" };
    }
    if (!text && !files.length) return { error: "Добавь текст, фото, видео или файл" };
    return { subject, sg, text, files, sch };
  };

  // ближайшая пара по предмету (для подписи «ждёт пару»)
  const expectedOf = (h, sch) =>
    !h.posted && h.mode === "lesson" && sch ? nextLesson(sch, h.subject, nskInfo().tomorrow, h.sg || 0) : "";

  // картинка вложения для просмотра при редактировании (только автору и админу)
  if (body.action === "hw_img") {
    const fid = String(body.file_id || "");
    const all = await loadHw(st);
    const ok = Object.values(all).some((h) => (admin || h.author === user.id) && h.files.some((f) => f.file_id === fid && f.kind === "photo"));
    if (!fid || !ok) return out(404, { error: "Фото не найдено" });
    try {
      const g = await (await fetch(tgUrl("getFile"), { method: "POST", headers: H, body: JSON.stringify({ file_id: fid }) })).json();
      if (!g.ok) return out(502, { error: "Telegram не отдал фото" });
      const r = await fetch(`https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${g.result.file_path}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (!r.ok || !buf.length) return out(502, { error: "Не удалось загрузить фото" });
      if (buf.length > 4.2 * 1024 * 1024) return out(413, { error: "Фото слишком большое для просмотра" });
      const mime = /\.png$/i.test(g.result.file_path) ? "image/png" : /\.webp$/i.test(g.result.file_path) ? "image/webp" : "image/jpeg";
      return out(200, { mime, data: buf.toString("base64") });
    } catch (e) {
      return out(502, { error: "Не удалось загрузить фото" });
    }
  }

  if (body.action === "hw_edit") {
    const all = await loadHw(st);
    const h = all[body.id];
    if (!h) return out(404, { error: "Домашка не найдена" });
    if (!admin && h.author !== user.id) return out(403, { error: "Менять можно только свою домашку" });
    if (h.posted) return out(400, { error: "Эта домашка уже отправлена, изменить нельзя" });
    const c = await hwClean();
    if (c.error) return out(400, { error: c.error });
    Object.assign(h, { subject: c.subject, sg: c.sg, text: c.text, files: c.files });
    if (!h.mode) { h.mode = "lesson"; h.date = ""; } // старая запись с датой становится «по паре»
    await saveHw(st, all);
    return out(200, { item: hwView(h, user.id, admin, expectedOf(h, c.sch)) });
  }

  if (body.action === "hw_add") {
    if (!(await isMember(user.id))) {
      return out(403, { error: "Загружать домашку могут только участники группы" });
    }
    const c = await hwClean();
    if (c.error) return out(400, { error: c.error });

    const all = await loadHw(st);
    const pending = Object.values(all).filter((h) => h.author === user.id && !h.posted).length;
    if (!admin && pending >= 10) return out(400, { error: "У тебя уже 10 неотправленных домашек" });

    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const hw = {
      id, mode: "lesson", date: "", subject: c.subject, sg: c.sg, text: c.text, files: c.files,
      author: user.id,
      authorName: user.first_name || "?",
      authorUsername: user.username || "",
      ts: Date.now(),
      posted: false,
    };
    all[id] = hw;
    // 18:01 уже прошло, а завтра есть эта пара: ждать до завтрашнего вечера поздно, отправляем сразу
    const nw = nskInfo();
    if (c.sch && nw.min >= 18 * 60 + 1) {
      try {
        await postIfLessonTomorrow(hw, c.sch, nw.tomorrow);
      } catch (e) {
        console.log("hw immediate post failed:", e.message);
      }
    }
    await saveHw(st, all);
    return out(200, { item: hwView(hw, user.id, admin, expectedOf(hw, c.sch)) });
  }

  // вся домашка видна всем участникам группы (без отправителя; его видит только админ)
  if (body.action === "hw_list") {
    if (!(await isMember(user.id))) return out(403, { error: "Только для участников группы" });
    const all = Object.values(await loadHw(st));
    const sch = all.some((h) => !h.posted && h.mode === "lesson") ? await schedule() : null;
    const items = all
      .sort((a, b) =>
        (a.posted ? 1 : 0) - (b.posted ? 1 : 0) ||
        (a.posted ? (b.date || "").localeCompare(a.date || "") || b.ts - a.ts : b.ts - a.ts)
      )
      .map((h) => hwView(h, user.id, admin, expectedOf(h, sch)));
    return out(200, { items });
  }

  if (body.action === "hw_del") {
    const all = await loadHw(st);
    const h = all[body.id];
    if (!h) return out(404, { error: "Домашка не найдена" });
    if (!admin && !(h.author === user.id && !h.posted)) {
      return out(403, { error: "Удалить можно только свою неотправленную домашку" });
    }
    delete all[body.id];
    await saveHw(st, all);
    return out(200, { ok: true });
  }

  if (body.action === "hw_now") {
    if (!admin) return out(403, { error: "Только для админа" });
    const all = await loadHw(st);
    const h = all[body.id];
    if (!h) return out(404, { error: "Домашка не найдена" });
    if (h.posted) return out(400, { error: "Уже отправлено" });
    if (h.mode === "lesson" && !h.date) {
      const sch = await schedule();
      h.date = (sch && nextLesson(sch, h.subject, nskInfo().tomorrow, h.sg || 0)) || "";
    }
    if (!(await postHomework(h))) return out(502, { error: "Не удалось отправить в группу" });
    h.posted = true;
    h.postedAt = Date.now();
    await saveHw(st, all);
    return out(200, { item: hwView(h, user.id, true) });
  }

  /* ---------- ИИ-помощник ---------- */
  if (body.action === "voice_wake") {
    // будим бесплатный хостинг Silero, пока человек начинает говорить
    const base = (process.env.SILERO_URL || "").trim();
    if (base && (admin || (AI_FOR_ALL && (await isMember(user.id))))) fetch(base, { signal: AbortSignal.timeout(7000) }).catch(() => {});
    return out(200, { ok: true });
  }

  if (body.action === "voice_stt" || body.action === "voice_tts") {
    if (!(admin || (AI_FOR_ALL && (await isMember(user.id))))) return out(403, { error: "Мурзик доступен только участникам группы" });
    const rk = "voice-rate-" + user.id;
    let hits = [];
    try { hits = ((await st.get(rk, { type: "json" })) || []).filter((t) => Date.now() - t < 5 * 60 * 1000); } catch {}
    if (hits.length >= 60) return out(429, { error: "Мурзик устал, подожди пару минут" });
    hits.push(Date.now());
    try { await st.setJSON(rk, hits); } catch {}
    try {
      if (body.action === "voice_stt") {
        const raw = String(body.audio || "");
        if (!raw || raw.length > 2.4e6) return out(400, { error: "Запись слишком длинная" });
        const text = await groqStt(Buffer.from(raw, "base64"), String(body.mime || "audio/webm").slice(0, 40));
        return out(200, { text });
      }
      const text = String(body.text || "").replace(/\s+/g, " ").trim().slice(0, 350);
      if (!text) return out(400, { error: "Нечего озвучивать" });
      const a = await speak(text);
      return out(200, { audio: a.buf.toString("base64"), mime: a.mime });
    } catch (e) {
      return out(e.status || 502, { error: e.message });
    }
  }

  // скины для игр: ИИ подбирает только цвета; доступно всем участникам группы (проверка выше), с лимитом по частоте
  if (body.action === "ai_skin") {
    const kind = body.kind === "bg" ? "bg" : "ship";
    const wish = String(body.wish || "").replace(/\s+/g, " ").trim().slice(0, 80);
    if (wish.length < 2) return out(400, { error: "Опиши, что нарисовать" });
    const rk = "skin-rate-" + user.id;
    let hits = [];
    try { hits = ((await st.get(rk, { type: "json" })) || []).filter((t) => Date.now() - t < 5 * 60 * 1000); } catch {}
    if (hits.length >= AI_LIMIT) return out(429, { error: "Мурзик устал рисовать, подожди пару минут" });
    hits.push(Date.now());
    try { await st.setJSON(rk, hits); } catch {}
    try {
      return out(200, { skin: await ai.skin(kind, wish) });
    } catch (e) {
      if (e.diag) console.log(e.diag);
      return out(e.status || 502, { error: e.message });
    }
  }

  // память Мурзика: каждый видит и стирает только свою
  if (body.action === "ai_mem" || body.action === "ai_mem_del") {
    if (!(admin || (AI_FOR_ALL && (await isMember(user.id))))) return out(403, { error: "Мурзик доступен только участникам группы" });
    const items = body.action === "ai_mem" ? await murMemory.load(st, user.id) : await murMemory.remove(st, user.id, String(body.id || ""), body.all === true);
    return out(200, { items });
  }

  if (body.action === "ai_chat") {
    if (!(admin || (AI_FOR_ALL && (await isMember(user.id))))) return out(403, { error: "Мурзик доступен только участникам группы" });
    const messages = ai.cleanMessages(body.messages);
    if (!messages.length || messages[messages.length - 1].role !== "user") return out(400, { error: "Напиши сообщение" });
    // не больше AI_LIMIT сообщений за 5 минут
    const rk = "ai-rate-" + user.id;
    let hits = [];
    try { hits = ((await st.get(rk, { type: "json" })) || []).filter((t) => Date.now() - t < 5 * 60 * 1000); } catch {}
    if (hits.length >= AI_LIMIT) return out(429, { error: "Мурзик устал, подожди пару минут", fatigue: 1 });
    hits.push(Date.now());
    try { await st.setJSON(rk, hits); } catch {}

    // собираем только то, что видит обычный участник; админские данные (отправители, участники, чужие заявки, рассылки) не берём
    const nw = nskInfo();
    const p = (await getPerson(st, user.id)) || {};
    const sch = await schedule();
    const hwAll = Object.values(await loadHw(st));
    const weekAgo = Date.now() - 14 * 864e5;
    const homework = hwAll
      .filter((h) => !h.posted || (h.postedAt || h.ts) > weekAgo)
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 25)
      .map((h) => ({ subject: h.subject, sg: h.sg || 0, text: h.text, files: h.files.length, posted: !!h.posted, date: h.date, expected: expectedOf(h, sch) }));
    const materials = Object.values(await loadMat(st)).sort((a, b) => b.ts - a.ts).slice(0, 40).map((m) => ({ subj: MAT_SUBJ[m.subj] || m.subj, title: m.title }));
    const ideas = Object.values(await loadIdeas(st)).filter((i) => i.author === user.id).slice(0, 10).map((i) => ({ text: i.text, status: STATUS[i.status] || i.status, comment: i.comment || "" }));
    let birthdays = [];
    try {
      const { blobs } = await st.list({ prefix: "person-" });
      const ppl = (await Promise.all(blobs.map((b) => st.get(b.key, { type: "json" }).catch(() => null)))).filter((x) => x && x.bd);
      birthdays = ppl.map((x) => ({ name: x.name || "?", bd: x.bd, days: nextBd(x.bd, nw.date) })).sort((a, b) => a.days - b.days).slice(0, 8);
    } catch {}
    const context = ai.buildContext({
      now: { ...nw, dateMs: Date.parse(nw.date + "T00:00:00Z") },
      person: { name: user.first_name || "", sg: p.sg || 0, bd: p.bd || "" },
      schedule: sch, homework, materials, ideas, birthdays,
    });
    try {
      const catalog = body.voice ? [] : await murStickers.catalog(st);
      const recent = body.voice ? [] : await murStickers.loadRecent(st, user.id);
      let memory = null; // не прочиталась: отвечаем без памяти и ничего в неё не пишем
      try { memory = await murMemory.load(st, user.id); } catch (e) { console.log("memory read failed:", e.message); }
      const r = await ai.chat(messages, context + (body.voice ? VOICE_NOTE + faceNote(body.face) : murMood.NOTE + murStickers.note(catalog, recent)), memory ? murMemory.note(memory) : "");
      // метки памяти убираем из ответа раньше всех остальных
      const mem = murMemory.extract(r.text);
      r.text = mem.text;
      let learned = [];
      if (memory) {
        // явные просьбы («запомни…», «зови меня…») записываем сами, даже если модель забыла про метку
        const asked = murMemory.direct(messages[messages.length - 1].content);
        try { learned = (await murMemory.add(st, user.id, [...asked, ...mem.found.filter((f) => !asked.some((a) => a.k === f.k))])).map((x) => ({ k: x.k, t: x.t })); }
        catch (e) { console.log("memory save failed:", e.message); }
      }
      // ИИ ничего не меняет сам: он только предлагает действия, человек подтверждает кнопкой
      const actions = [];
      let skipped = false; // идея без просьбы человека
      for (const c of r.calls) {
        const a = c.args || {};
        if (c.name === "set_subgroup" && [0, 1, 2].includes(Number(a.subgroup))) actions.push({ type: "sg", sg: Number(a.subgroup) });
        else if (c.name === "send_idea") {
          if (!ai.wantsIdea(messages)) { skipped = true; continue; }
          const text = String(a.text || "").replace(/\s+/g, " ").trim();
          if (text.length >= 5 && text.length <= 300) actions.push({ type: "idea", text });
        } else if (c.name === "set_birthday") {
          const day = Number(a.day), month = Number(a.month);
          const maxDay = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
          if (Number.isInteger(day) && Number.isInteger(month) && month >= 1 && month <= 12 && day >= 1 && day <= maxDay) actions.push({ type: "bd", day, month });
        } else if (c.name === "clear_birthday") actions.push({ type: "bd_clear" });
      }
      // метки [стикер: …] превращаем в стикеры; в голосовом режиме их чистит voiceReply
      const feel = body.voice ? { text: r.text } : murMood.extract(r.text);
      const did = body.voice ? { chosen: [], text: "" } : murMood.extractActs(feel.text);
      if (!body.voice) feel.text = did.text;
      const found = body.voice ? { stickers: [], text: r.text } : murStickers.extract(feel.text, catalog, recent);
      // в ответе была только метка настроения: показываем мордочку
      if (!body.voice && feel.tagged && !found.text && !found.stickers.length && !actions.length) found.text = murMood.FACE[feel.mood];
      await murStickers.saveRecent(st, user.id, recent, found.stickers);
      const reply = found.text || (actions.length ? "Подтверди действие кнопкой ниже." : found.stickers.length ? "" : learned.length ? "Мур, запомнил!" : skipped ? "Мяу? Если хочешь предложить улучшение, напиши «идея: …»." : "Не совсем понял, что нужно сделать. Уточни, пожалуйста: для идеи нужен текст (от 5 символов), для даты рождения число и месяц.");
      const fat = Math.max(r.fatigue || 0, hits.length / AI_LIMIT);
      if (body.voice) {
        const v = voiceReply(reply);
        return out(200, { reply: v.text || reply || (learned.length ? "Мур, запомнил!" : "Мяу?"), learned, emotion: v.emotion, acts: v.acts, actions: actions.slice(0, 3), fatigue: fat });
      }
      return out(200, { reply, learned, mood: feel.mood, tricks: murMood.tricks(feel.mood, did.chosen, messages, actions.length > 0), stickers: found.stickers, actions: actions.slice(0, 3), fatigue: fat });
    } catch (e) {
      return out(e.status || 502, { fatigue: e.status === 429 ? 1 : undefined, error: e.message + (e.diag && admin ? " " + e.diag + ` [адрес сайта: ${event.headers?.host || "?"}]` : "") });
    }
  }

  /* ---------- звуки ---------- */
  const sounds = await load(st);

  if (body.action === "list") {
    const items = Object.entries(sounds)
      .filter(([, s]) => admin || s.owner === user.id)
      .map(([id, s]) => ({
        id,
        emoji: s.emoji,
        set: s.set,
        thumb: s.thumb || "",
        kind: s.kind,
        ownerName: s.ownerName,
        mine: s.owner === user.id,
        ts: s.ts,
      }))
      .sort((a, b) => b.ts - a.ts);
    return out(200, { items });
  }

  if (body.action === "pack") {
    const name = String(body.name || "")
      .trim()
      .replace(/^.*addstickers\//, "")
      .replace(/[?#].*$/, "");
    if (!/^\w{1,64}$/.test(name)) return out(400, { error: "Не похоже на название набора" });
    const j = await (await fetch(tgUrl("getStickerSet") + `?name=${encodeURIComponent(name)}`)).json();
    if (!j.ok) return out(404, { error: "Набор не найден" });
    return out(200, {
      stickers: j.result.stickers.slice(0, 120).map((s) => ({
        uid: s.file_unique_id,
        thumb: s.thumbnail?.file_id || s.file_id,
        emoji: s.emoji || "",
        set: j.result.name,
      })),
    });
  }

  if (body.action === "upload") {
    if (!(await isMember(user.id))) {
      return out(403, { error: "Добавлять звуки могут только участники группы" });
    }
    const id = String(body.id || "");
    if (!/^[\w-]{1,100}$/.test(id)) return out(400, { error: "Не выбран стикер" });

    const cur = sounds[id];
    if (cur && cur.owner !== user.id && !admin) {
      return out(403, { error: `Звук уже добавил ${cur.ownerName}. Менять может автор или админ` });
    }
    const mine = Object.values(sounds).filter((x) => x.owner === user.id).length;
    if (!cur && !admin && mine >= MAX_PER_USER) {
      return out(400, { error: `Можно не больше ${MAX_PER_USER} звуков. Удали лишний` });
    }

    const buf = Buffer.from(String(body.audio || ""), "base64");
    if (!buf.length || buf.length > MAX_BYTES) {
      return out(400, { error: "Файл пустой или больше 4 МБ" });
    }

    const sent = await sendFile(user.id, buf, String(body.filename || "sound.mp3").slice(0, 80));
    if (sent.error) return out(400, { error: sent.error });

    const entry = {
      file_id: sent.file_id,
      kind: sent.kind,
      owner: user.id,
      ownerName: user.first_name || "?",
      emoji: String(body.emoji || "").slice(0, 8),
      set: String(body.set || "").slice(0, 64),
      thumb: String(body.thumb || "").slice(0, 200),
      ts: Date.now(),
    };
    sounds[id] = entry;
    await save(st, sounds);

    // копия исходного файла для проигрывания в приложении
    try {
      await st.setJSON("audio-" + id, {
        mime: String(body.mime || "audio/mpeg").slice(0, 40),
        data: String(body.audio),
      });
    } catch (e) {
      console.log("audio copy failed:", e.message);
    }

    return out(200, {
      ok: true,
      item: {
        id, emoji: entry.emoji, set: entry.set, thumb: entry.thumb, kind: entry.kind,
        ownerName: entry.ownerName, mine: true, ts: entry.ts,
      },
    });
  }

  const s = sounds[body.id];
  if (!s) return out(404, { error: "Звук не найден" });
  if (!admin && s.owner !== user.id) return out(403, { error: "Это не твой звук" });

  if (body.action === "sticker") {
    let thumb = s.thumb || "";
    if (!thumb && s.set) {
      try {
        const j = await (await fetch(tgUrl("getStickerSet") + `?name=${encodeURIComponent(s.set)}`)).json();
        const found = j.ok && j.result.stickers.find((x) => x.file_unique_id === body.id);
        if (found) {
          thumb = found.thumbnail?.file_id || found.file_id;
          s.thumb = thumb;
          sounds[body.id] = s;
          await save(st, sounds);
        }
      } catch (e) {
        console.log("sticker lookup failed:", e.message);
      }
    }
    return out(200, { thumb });
  }

  if (body.action === "audio") {
    let copy = null;
    try {
      copy = await st.get("audio-" + body.id, { type: "json" });
    } catch (e) {
      console.log("audio read failed:", e.message);
    }
    if (copy?.data) return out(200, { mime: copy.mime, data: copy.data });

    // запасной вариант: файл из Telegram
    const g = await (await fetch(tgUrl("getFile") + `?file_id=${encodeURIComponent(s.file_id)}`)).json();
    if (!g.ok) return out(502, { error: g.description || "Файл недоступен" });
    const r = await fetch(`https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${g.result.file_path}`);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > MAX_BYTES) return out(400, { error: "Файл слишком большой" });
    const ext = g.result.file_path.split(".").pop().toLowerCase();
    const mime =
      { mp3: "audio/mpeg", m4a: "audio/mp4", oga: "audio/ogg", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav" }[ext] ||
      "audio/ogg";
    return out(200, { mime, data: buf.toString("base64") });
  }

  if (body.action === "play") {
    const method = s.kind === "audio" ? "sendAudio" : "sendVoice";
    const r = await fetch(tgUrl(method), {
      method: "POST",
      headers: H,
      body: JSON.stringify({
        chat_id: user.id,
        [s.kind === "audio" ? "audio" : "voice"]: s.file_id,
      }),
    });
    const j = await r.json();
    if (!j.ok) return out(502, { error: j.description });
    return out(200, { ok: true });
  }

  if (body.action === "delete") {
    delete sounds[body.id];
    await save(st, sounds);
    try {
      await st.delete("audio-" + body.id);
    } catch {}
    return out(200, { ok: true });
  }

  return out(400, { error: "Неизвестное действие" });
}

exports.handler = async (event) => {
  const ctx = {};
  let res;
  try {
    res = await main(event, ctx);
  } catch (e) {
    console.log("cabinet error:", e.stack);
    res = out(500, { error: "Ошибка сервера: " + e.message });
  }
  await writeLog(ctx, res);
  return res;
};

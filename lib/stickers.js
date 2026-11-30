// Стикеры Мурзика. ИИ не видит картинки, поэтому выбирает стикер по эмодзи: пишет метку [стикер: 😹],
// а сервер подбирает случайный стикер с этим эмодзи из известных наборов Telegram.
// Наборы: переменная AI_STICKER_SETS (названия или ссылки t.me/addstickers/… через запятую),
// затем наборы стикеров, замеченных в группе, и стикеров со звуками.
const MAX_SETS = 8;
const MAX_EMOJI = 80;
const MAX_PER_REPLY = 3;
const TTL = 6 * 3600e3;
const KEY = "mur-stickers";

const norm = (e) => String(e || "").replace(/[️\u{1F3FB}-\u{1F3FF}\s]/gu, "");
const idOf = (s) => s.video || s.img;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// недавно отправленные стикеры каждого человека, чтобы не повторяться (самые свежие в конце)
const RECENT = 20;
const recentKey = (uid) => "mur-recent-" + uid;
async function loadRecent(st, uid) {
  try { return (await st.get(recentKey(uid), { type: "json" })) || []; } catch { return []; }
}
async function saveRecent(st, uid, recent, sent) {
  if (!sent.length) return;
  const ids = sent.map(idOf);
  const next = [...recent.filter((x) => !ids.includes(x.id)), ...sent.map((s) => ({ id: idOf(s), e: norm(s.emoji) }))].slice(-RECENT);
  try { await st.setJSON(recentKey(uid), next); } catch (e) { console.log("recent stickers save failed:", e.message); }
}

async function setNames(st) {
  const read = async (key) => {
    try { return await st.get(key, { type: "json" }); } catch { return null; }
  };
  const env = (process.env.AI_STICKER_SETS || "").split(",").map((s) => s.trim().replace(/^.*addstickers\//, "").replace(/[?#].*$/, ""));
  const [seen, sounds] = await Promise.all([read("seen"), read("sounds")]);
  const names = [...env, ...(seen || []).map((s) => s.set), ...Object.values(sounds || {}).map((s) => s.set)];
  return [...new Set(names.filter((n) => /^\w{1,64}$/.test(n || "")))].slice(0, MAX_SETS);
}

async function fetchSet(name) {
  try {
    const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/getStickerSet?name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(2500) });
    const j = await r.json();
    if (!j.ok || (j.result.sticker_type && j.result.sticker_type !== "regular")) return [];
    return j.result.stickers.map((s) => {
      const thumb = s.thumbnail?.file_id || "";
      // анимированные (.tgs) показываем картинкой-превью; видео — само видео и превью про запас
      if (s.is_animated) return { e: s.emoji || "", img: thumb };
      if (s.is_video) return { e: s.emoji || "", img: thumb, video: s.file_id };
      return { e: s.emoji || "", img: s.file_id };
    }).filter((s) => s.e && (s.img || s.video));
  } catch (e) {
    console.log("sticker set failed:", name, e.message);
    return [];
  }
}

// список всех доступных стикеров; обращаемся к Telegram не чаще раза в несколько часов
async function catalog(st) {
  try {
    const names = await setNames(st);
    if (!names.length) return [];
    const id = names.join(",");
    let cache = null;
    try { cache = await st.get(KEY, { type: "json" }); } catch {}
    if (cache?.id === id && Date.now() - cache.ts < TTL) return cache.items;
    const items = (await Promise.all(names.map(fetchSet))).flat();
    if (!items.length) return cache?.items || [];
    try { await st.setJSON(KEY, { id, ts: Date.now(), items }); } catch {}
    return items;
  } catch (e) {
    console.log("stickers failed:", e.message);
    return [];
  }
}

// что сообщаем модели
function note(items, recent = []) {
  const all = [...new Set(items.map((s) => norm(s.e)))];
  // эмодзи последних стикеров не предлагаем, иначе модель выбирает их снова и снова
  const last = new Set(recent.slice(-8).map((x) => x.e));
  const fresh = all.filter((e) => !last.has(e));
  const emoji = (fresh.length ? fresh : all).sort(() => Math.random() - 0.5).slice(0, MAX_EMOJI);
  if (!emoji.length) return "\n\nСТИКЕРЫ. Сейчас стикеров у тебя нет: метки стикеров не пиши.";
  return `\n\nСТИКЕРЫ. Ты можешь отправлять стикеры, когда сам захочешь: под настроение, в шутку или по просьбе. Для этого напиши в начале ответа метку [стикер: ЭМОДЗИ], например [стикер: ${emoji[0]}]. Доступные эмодзи: ${emoji.join(" ")}. Бери только их, не больше ${MAX_PER_REPLY} меток за ответ. После стикера можешь добавить обычный текст, если нужно что-то сказать или ответить на вопрос; если стикера достаточно, напиши только метку. Не вставляй стикер в каждый ответ. Каждый раз выбирай разные эмодзи и не повторяй метки из прошлых ответов.`;
}

// вынимаем метки из ответа: возвращаем стикеры и оставшийся текст
function extract(raw, items, recent = []) {
  const stickers = [], missed = [];
  const used = new Set(recent.map((x) => x.id));
  const last = recent[recent.length - 1]?.id;
  let count = 0;
  const text = String(raw || "").replace(/\[\s*стикер\s*:?\s*([^\]\n]{0,24})\]/giu, (m, tag) => {
    if (++count > MAX_PER_REPLY) return "";
    const want = norm(tag);
    const found = items.filter((s) => want && norm(s.e) === want);
    if (found.length) {
      // по порядку: свежий с этим эмодзи → любой свежий → хотя бы не тот, что был только что
      const fresh = (list) => list.filter((s) => !used.has(idOf(s)));
      const notLast = items.filter((s) => idOf(s) !== last);
      const pool = [fresh(found), fresh(items), found.filter((s) => idOf(s) !== last), notLast, found].find((l) => l.length);
      const s = pick(pool);
      used.add(idOf(s));
      stickers.push({ emoji: s.e, img: s.img || "", video: s.video || "" });
    } else if (want) missed.push(tag.trim());
    return "";
  }).replace(/\n{3,}/g, "\n\n").trim();
  // нет ни подходящего стикера, ни текста: отвечаем хотя бы самим эмодзи
  return { stickers, text: text || (stickers.length ? "" : missed.join(" ")) };
}

module.exports = { catalog, note, extract, loadRecent, saveRecent };

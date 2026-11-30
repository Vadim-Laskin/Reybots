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
function note(items) {
  const emoji = [...new Set(items.map((s) => norm(s.e)))].sort(() => Math.random() - 0.5).slice(0, MAX_EMOJI);
  if (!emoji.length) return "\n\nСТИКЕРЫ. Сейчас стикеров у тебя нет: метки стикеров не пиши.";
  return `\n\nСТИКЕРЫ. Ты можешь отправлять стикеры, когда сам захочешь: под настроение, в шутку или по просьбе. Для этого напиши в начале ответа метку [стикер: ЭМОДЗИ], например [стикер: ${emoji[0]}]. Доступные эмодзи: ${emoji.join(" ")}. Бери только их, не больше ${MAX_PER_REPLY} меток за ответ. После стикера можешь добавить обычный текст, если нужно что-то сказать или ответить на вопрос; если стикера достаточно, напиши только метку. Не вставляй стикер в каждый ответ.`;
}

// вынимаем метки из ответа: возвращаем стикеры и оставшийся текст
function extract(raw, items) {
  const stickers = [], missed = [];
  let count = 0;
  const text = String(raw || "").replace(/\[\s*стикер\s*:?\s*([^\]\n]{0,24})\]/giu, (m, tag) => {
    if (++count > MAX_PER_REPLY) return "";
    const want = norm(tag);
    const found = items.filter((s) => want && norm(s.e) === want);
    if (found.length) {
      const s = found[Math.floor(Math.random() * found.length)];
      stickers.push({ emoji: s.e, img: s.img || "", video: s.video || "" });
    } else if (want) missed.push(tag.trim());
    return "";
  }).replace(/\n{3,}/g, "\n\n").trim();
  // нет ни подходящего стикера, ни текста: отвечаем хотя бы самим эмодзи
  return { stickers, text: text || (stickers.length ? "" : missed.join(" ")) };
}

module.exports = { catalog, note, extract };

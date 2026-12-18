// Общая музыкальная библиотека плеера: mp3 загружают все участники, слушают тоже все, удалять может только админ.
// Хранилище: Netlify Blobs. Функции Netlify принимают и отдают не больше ~6 МБ за запрос, поэтому файл режется на куски
// по 2,5 МБ: браузер шлёт их по очереди (base64 внутри JSON), а при проигрывании так же собирает обратно.
//
// Ключи:  lib-m-<id>      — описание трека (JSON)
//         lib-f-<id>-<n>  — n-й кусок файла
const crypto = require("crypto");
const { GENRES } = require("./genre");

const CHUNK = 2.5 * 1024 * 1024; // размер куска; браузер режет файл ровно так же
const MAX_SIZE = 15 * 1024 * 1024; // один файл
const MAX_CHUNKS = Math.ceil(MAX_SIZE / CHUNK);
const MAX_COVER = 24000; // символов в картинке-обложке (браузер сжимает её до 160x160)
const num = (name, def) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : def;
};
const MAX_TRACKS = () => num("PLAYER_MAX_TRACKS", 150); // треков во всей библиотеке
const MAX_PER_USER = () => num("PLAYER_MAX_PER_USER", 15); // треков от одного человека (у админа без ограничения)
const MAX_TOTAL = () => num("PLAYER_MAX_MB", 1500) * 1024 * 1024; // всего байт
const PENDING_TTL = 3600e3; // недогруженный трек через час удаляется

const mk = (id) => `lib-m-${id}`;
const fk = (id, n) => `lib-f-${id}-${n}`;
const isId = (s) => typeof s === "string" && /^[0-9a-f]{16}$/.test(s);
const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const okGenre = (g) => g === "" || GENRES.includes(g);
const okCover = (c) => c === "" || (typeof c === "string" && c.length <= MAX_COVER && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(c));
const reply = (status, obj) => ({ status, obj });
const okHash = (h) => typeof h === "string" && /^[0-9a-f]{64}$/.test(h);
// «одинаковое название»: без регистра, ё=е, без скобок «(feat …)», пунктуации и пробелов
const norm = (v) => String(v || "").toLowerCase().replace(/ё/g, "е").replace(/[\(\[][^\)\]]*[\)\]]/g, " ").replace(/[^a-z0-9а-я]+/g, "");
// ищем уже добавленную песню: тот же файл (хеш) или то же название + тот же исполнитель
const findDup = (all, { hash, title, artist }, exceptId) =>
  all.find((m) => m.id !== exceptId && ((hash && m.hash === hash) || (norm(title) && norm(m.title) === norm(title) && norm(m.artist) === norm(artist)))) || null;
const dupReply = (m) => reply(409, { error: `Такая песня уже есть: «${m.title}»${m.artist ? " — " + m.artist : ""}`, dup: { id: m.id, title: m.title, artist: m.artist, cover: m.cover || "", ready: !!m.ready } });

async function readMeta(st, id) {
  try {
    return (await st.get(mk(id), { type: "json", consistency: "strong" })) || null;
  } catch {
    return null;
  }
}

async function removeFiles(st, meta) {
  for (let n = 0; n < (meta.chunks || 0); n++) {
    try {
      await st.delete(fk(meta.id, n));
    } catch {}
  }
}

// все готовые треки; заодно убираем недогруженные старше часа
async function metas(st) {
  let blobs = [];
  try {
    blobs = (await st.list({ prefix: "lib-m-" })).blobs || [];
  } catch (e) {
    console.log("library list failed:", e.message);
  }
  const all = (await Promise.all(blobs.map((b) => st.get(b.key, { type: "json" }).catch(() => null)))).filter(Boolean);
  const out = [];
  for (const m of all) {
    if (!m.ready && Date.now() - m.ts > PENDING_TTL) {
      await removeFiles(st, m);
      await st.delete(mk(m.id)).catch(() => {});
    } else out.push(m);
  }
  out.sort((a, b) => a.ts - b.ts);
  return out;
}

// who = {id, name, admin}
const view = (m, who) => ({
  id: m.id, title: m.title, artist: m.artist, genre: m.genre || "", cover: m.cover || "", durationMs: m.durationMs || 0, size: m.size, chunks: m.chunks, own: true,
  mine: String(m.author) === String(who.id),
  ...(who.admin ? { by: m.authorName || "" } : {}), // кто загрузил — видит только админ
});

async function handle(st, who, body) {
  who = { id: String(who.id), name: str(who.name, 60), admin: !!who.admin };
  if (!/^\d{1,20}$/.test(who.id)) return reply(400, { error: "Плохой id" });
  const action = String(body.action);

  if (action === "player_lib") {
    const list = (await metas(st)).filter((m) => m.ready);
    return reply(200, { tracks: list.map((m) => view(m, who)), genres: GENRES, limits: { tracks: MAX_TRACKS(), perUser: who.admin ? 1e9 : MAX_PER_USER(), sizeMb: MAX_SIZE / 1048576, chunk: CHUNK } });
  }

  // проверка до загрузки: есть ли уже такая песня
  if (action === "player_dup") {
    const hash = okHash(body.hash) ? body.hash : "";
    const d = findDup((await metas(st)).filter((m) => m.ready), { hash, title: str(body.title, 120), artist: str(body.artist, 120) });
    return d ? dupReply(d) : reply(200, { dup: null });
  }

  if (action === "player_up_start") {
    const title = str(body.title, 120), artist = str(body.artist, 120);
    if (!title) return reply(400, { error: "Укажи название" });
    const cover = body.cover == null ? "" : body.cover;
    if (!okCover(cover)) return reply(400, { error: "Обложка не подошла" });
    const genre = body.genre == null ? "" : body.genre;
    if (!okGenre(genre)) return reply(400, { error: "Неизвестный жанр" });
    const size = Number(body.size), chunks = Number(body.chunks);
    if (!Number.isInteger(size) || size < 1024) return reply(400, { error: "Файл пустой" });
    if (size > MAX_SIZE) return reply(413, { error: `Файл больше ${MAX_SIZE / 1048576} МБ` });
    if (!Number.isInteger(chunks) || chunks !== Math.ceil(size / CHUNK) || chunks > MAX_CHUNKS) return reply(400, { error: "Плохая нарезка файла" });
    const durationMs = Math.max(0, Math.min(3 * 3600e3, Math.round(Number(body.durationMs) || 0)));
    const all = await metas(st);
    if (all.length >= MAX_TRACKS()) return reply(400, { error: "Библиотека заполнена. Пусть админ удалит ненужные треки" });
    if (!who.admin && all.filter((m) => String(m.author) === who.id).length >= MAX_PER_USER()) return reply(400, { error: `Ты уже добавил ${MAX_PER_USER()} треков, это максимум` });
    if (all.reduce((s, m) => s + (m.size || 0), 0) + size > MAX_TOTAL()) return reply(400, { error: "В библиотеке закончилось место. Пусть админ удалит ненужные треки" });
    const hash = okHash(body.hash) ? body.hash : "";
    const d = findDup(all, { hash, title, artist });
    if (d) return dupReply(d);
    const id = crypto.randomBytes(8).toString("hex");
    await st.setJSON(mk(id), { id, author: who.id, authorName: who.name, hash, title, artist, genre, cover, durationMs, size, chunks, got: [], ready: false, ts: Date.now() });
    return reply(200, { id });
  }

  if (action === "player_up_chunk") {
    const n = Number(body.n);
    if (!isId(body.id) || !Number.isInteger(n) || typeof body.data !== "string") return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, body.id);
    if (!m || m.ready || String(m.author) !== who.id) return reply(404, { error: "Загрузка не найдена" });
    if (n < 0 || n >= m.chunks) return reply(400, { error: "Плохой номер куска" });
    const buf = Buffer.from(body.data, "base64");
    const want = n === m.chunks - 1 ? m.size - CHUNK * (m.chunks - 1) : CHUNK;
    if (buf.length !== want) return reply(400, { error: "Кусок файла повреждён, попробуй ещё раз" });
    // принимаем только mp3: тег ID3 или кадр MPEG в начале файла
    if (n === 0 && !(buf.slice(0, 3).toString("latin1") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0))) {
      await removeFiles(st, m);
      await st.delete(mk(m.id)).catch(() => {});
      return reply(400, { error: "Это не mp3-файл" });
    }
    await st.set(fk(m.id, n), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    if (!m.got.includes(n)) m.got.push(n);
    await st.setJSON(mk(m.id), m);
    return reply(200, { ok: true });
  }

  if (action === "player_up_done") {
    if (!isId(body.id)) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, body.id);
    if (!m || String(m.author) !== who.id) return reply(404, { error: "Загрузка не найдена" });
    if (!m.ready) {
      for (let n = 0; n < m.chunks; n++) if (!m.got.includes(n)) return reply(400, { error: "Файл загрузился не целиком" });
      m.ready = true;
      delete m.got;
      await st.setJSON(mk(m.id), m);
    }
    return reply(200, { track: view(m, who) });
  }

  if (action === "player_get") {
    const n = Number(body.n);
    if (!isId(body.id) || !Number.isInteger(n) || n < 0) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, body.id);
    if (!m || !m.ready) return reply(404, { error: "Трек не найден" });
    if (n >= m.chunks) return reply(400, { error: "Плохой номер куска" });
    const ab = await st.get(fk(m.id, n), { type: "arrayBuffer" });
    if (!ab) return reply(404, { error: "Кусок файла не найден" });
    return reply(200, { n, data: Buffer.from(ab).toString("base64") });
  }

  // править название, исполнителя и обложку может админ и тот, кто загрузил
  if (action === "player_edit") {
    if (!isId(body.id)) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, body.id);
    if (!m || !m.ready) return reply(404, { error: "Трек не найден" });
    if (!who.admin && String(m.author) !== who.id) return reply(403, { error: "Менять можно только свои треки" });
    const title = str(body.title, 120);
    if (!title) return reply(400, { error: "Укажи название" });
    const artist = str(body.artist, 120);
    const d = findDup((await metas(st)).filter((x) => x.ready), { title, artist }, m.id);
    if (d) return dupReply(d);
    m.title = title;
    m.artist = artist;
    if (body.genre !== undefined) {
      if (!okGenre(body.genre)) return reply(400, { error: "Неизвестный жанр" });
      m.genre = body.genre;
    }
    if (body.cover !== undefined) {
      if (!okCover(body.cover)) return reply(400, { error: "Обложка не подошла" });
      m.cover = body.cover;
    }
    await st.setJSON(mk(m.id), m);
    return reply(200, { track: view(m, who) });
  }

  // удалять трек может только админ; недогруженный свой черновик может убрать и сам автор (при ошибке загрузки)
  if (action === "player_del") {
    if (!isId(body.id)) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, body.id);
    if (!m) return reply(200, { ok: true });
    if (!who.admin && !(!m.ready && String(m.author) === who.id)) return reply(403, { error: "Удалять треки может только админ" });
    await removeFiles(st, m);
    await st.delete(mk(m.id)).catch(() => {});
    return reply(200, { ok: true });
  }

  return reply(400, { error: "Неизвестное действие плеера" });
}

module.exports = { handle, CHUNK, MAX_SIZE };

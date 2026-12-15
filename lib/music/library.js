// Личная музыкальная библиотека: человек сам загружает свои mp3, у каждого она отдельная (чужие файлы никому не раздаются).
// Хранилище: Netlify Blobs. Функции Netlify принимают и отдают не больше ~6 МБ за запрос, поэтому файл режется на куски
// по 2,5 МБ: браузер шлёт их по очереди (base64 внутри JSON), а при проигрывании так же собирает обратно.
//
// Ключи:  musm-<uid>-<id>      — описание трека (JSON)
//         musf-<uid>-<id>-<n>  — n-й кусок файла
const crypto = require("crypto");

const CHUNK = 2.5 * 1024 * 1024; // размер куска; браузер режет файл ровно так же
const MAX_SIZE = 15 * 1024 * 1024; // один файл
const MAX_CHUNKS = Math.ceil(MAX_SIZE / CHUNK);
const MAX_COVER = 60000; // символов в картинке-обложке (браузер сжимает её до 256x256)
const num = (name, def) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : def;
};
const MAX_TRACKS = () => num("PLAYER_MAX_TRACKS", 40); // треков на человека
const MAX_TOTAL = () => num("PLAYER_MAX_MB", 300) * 1024 * 1024; // всего на человека
const PENDING_TTL = 3600e3; // недогруженный трек через час удаляется

const mk = (uid, id) => `musm-${uid}-${id}`;
const fk = (uid, id, n) => `musf-${uid}-${id}-${n}`;
const isId = (s) => typeof s === "string" && /^[0-9a-f]{16}$/.test(s);
const str = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const okCover = (c) => c === "" || (typeof c === "string" && c.length <= MAX_COVER && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(c));
const reply = (status, obj) => ({ status, obj });

async function readMeta(st, uid, id) {
  try {
    return (await st.get(mk(uid, id), { type: "json", consistency: "strong" })) || null;
  } catch {
    return null;
  }
}

async function removeFiles(st, meta) {
  for (let n = 0; n < (meta.chunks || 0); n++) {
    try {
      await st.delete(fk(meta.uid, meta.id, n));
    } catch {}
  }
}

async function metas(st, uid) {
  let blobs = [];
  try {
    blobs = (await st.list({ prefix: `musm-${uid}-` })).blobs || [];
  } catch (e) {
    console.log("library list failed:", e.message);
  }
  const all = (await Promise.all(blobs.map((b) => st.get(b.key, { type: "json" }).catch(() => null)))).filter(Boolean);
  const ready = [], stale = [];
  for (const m of all) {
    if (m.ready) ready.push(m);
    else if (Date.now() - m.ts > PENDING_TTL) stale.push(m);
    else ready.push({ ...m, pending: true });
  }
  for (const m of stale) {
    await removeFiles(st, m);
    try {
      await st.delete(mk(uid, m.id));
    } catch {}
  }
  ready.sort((a, b) => a.ts - b.ts);
  return ready;
}

const view = (m) => ({ id: m.id, title: m.title, artist: m.artist, cover: m.cover || "", durationMs: m.durationMs || 0, size: m.size, chunks: m.chunks, own: true });

// uid — строка из цифр (id в Телеграме). Возвращает {status, obj}
async function handle(st, uid, body) {
  uid = String(uid);
  if (!/^\d{1,20}$/.test(uid)) return reply(400, { error: "Плохой id" });
  const action = String(body.action);

  if (action === "player_lib") {
    const list = (await metas(st, uid)).filter((m) => !m.pending);
    return reply(200, { tracks: list.map(view), limits: { tracks: MAX_TRACKS(), sizeMb: MAX_SIZE / 1048576, chunk: CHUNK } });
  }

  if (action === "player_up_start") {
    const title = str(body.title, 120), artist = str(body.artist, 120);
    if (!title) return reply(400, { error: "Укажи название" });
    const cover = body.cover == null ? "" : body.cover;
    if (!okCover(cover)) return reply(400, { error: "Обложка не подошла" });
    const size = Number(body.size), chunks = Number(body.chunks);
    if (!Number.isInteger(size) || size < 1024) return reply(400, { error: "Файл пустой" });
    if (size > MAX_SIZE) return reply(413, { error: `Файл больше ${MAX_SIZE / 1048576} МБ` });
    if (!Number.isInteger(chunks) || chunks !== Math.ceil(size / CHUNK) || chunks > MAX_CHUNKS) return reply(400, { error: "Плохая нарезка файла" });
    const durationMs = Math.max(0, Math.min(3 * 3600e3, Math.round(Number(body.durationMs) || 0)));
    const mine = await metas(st, uid);
    if (mine.length >= MAX_TRACKS()) return reply(400, { error: `В библиотеке уже ${MAX_TRACKS()} треков. Удали ненужные` });
    if (mine.reduce((s, m) => s + (m.size || 0), 0) + size > MAX_TOTAL()) return reply(400, { error: "Место в библиотеке закончилось. Удали ненужные треки" });
    const id = crypto.randomBytes(8).toString("hex");
    await st.setJSON(mk(uid, id), { id, uid, title, artist, cover, durationMs, size, chunks, got: [], ready: false, ts: Date.now() });
    return reply(200, { id });
  }

  if (action === "player_up_chunk") {
    const n = Number(body.n);
    if (!isId(body.id) || !Number.isInteger(n) || typeof body.data !== "string") return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, uid, body.id);
    if (!m || m.ready) return reply(404, { error: "Загрузка не найдена" });
    if (n < 0 || n >= m.chunks) return reply(400, { error: "Плохой номер куска" });
    const buf = Buffer.from(body.data, "base64");
    const want = n === m.chunks - 1 ? m.size - CHUNK * (m.chunks - 1) : CHUNK;
    if (buf.length !== want) return reply(400, { error: "Кусок файла повреждён, попробуй ещё раз" });
    // принимаем только mp3: тег ID3 или кадр MPEG в начале файла
    if (n === 0 && !(buf.slice(0, 3).toString("latin1") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0))) {
      await removeFiles(st, m);
      await st.delete(mk(uid, m.id)).catch(() => {});
      return reply(400, { error: "Это не mp3-файл" });
    }
    await st.set(fk(uid, m.id, n), buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    if (!m.got.includes(n)) m.got.push(n);
    await st.setJSON(mk(uid, m.id), m);
    return reply(200, { ok: true });
  }

  if (action === "player_up_done") {
    if (!isId(body.id)) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, uid, body.id);
    if (!m) return reply(404, { error: "Загрузка не найдена" });
    if (!m.ready) {
      for (let n = 0; n < m.chunks; n++) if (!m.got.includes(n)) return reply(400, { error: "Файл загрузился не целиком" });
      m.ready = true;
      delete m.got;
      await st.setJSON(mk(uid, m.id), m);
    }
    return reply(200, { track: view(m) });
  }

  if (action === "player_get") {
    const n = Number(body.n);
    if (!isId(body.id) || !Number.isInteger(n) || n < 0) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, uid, body.id);
    if (!m || !m.ready) return reply(404, { error: "Трек не найден" });
    if (n >= m.chunks) return reply(400, { error: "Плохой номер куска" });
    const ab = await st.get(fk(uid, m.id, n), { type: "arrayBuffer" });
    if (!ab) return reply(404, { error: "Кусок файла не найден" });
    return reply(200, { n, data: Buffer.from(ab).toString("base64") });
  }

  if (action === "player_edit") {
    if (!isId(body.id)) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, uid, body.id);
    if (!m || !m.ready) return reply(404, { error: "Трек не найден" });
    const title = str(body.title, 120);
    if (!title) return reply(400, { error: "Укажи название" });
    m.title = title;
    m.artist = str(body.artist, 120);
    if (body.cover !== undefined) {
      if (!okCover(body.cover)) return reply(400, { error: "Обложка не подошла" });
      m.cover = body.cover;
    }
    await st.setJSON(mk(uid, m.id), m);
    return reply(200, { track: view(m) });
  }

  if (action === "player_del") {
    if (!isId(body.id)) return reply(400, { error: "Плохой запрос" });
    const m = await readMeta(st, uid, body.id);
    if (m) {
      await removeFiles(st, m);
      await st.delete(mk(uid, m.id)).catch(() => {});
    }
    return reply(200, { ok: true });
  }

  return reply(400, { error: "Неизвестное действие плеера" });
}

module.exports = { handle, CHUNK, MAX_SIZE };

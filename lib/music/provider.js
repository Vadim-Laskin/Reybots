// Источник музыки. Неофициальный API Яндекс Музыки (не поддерживается Яндексом, может сломаться).
// Нужна переменная YANDEX_MUSIC_TOKEN (OAuth-токен аккаунта; для полных треков нужна подписка Плюс).
// Если токена нет, работает демо-режим: список тестовых треков без звука.
//
// Приложение получает от сервера только ссылку на файл и качает музыку напрямую: функции Netlify
// не подходят для передачи аудио (лимит ответа ~6 МБ и короткий таймаут).
const crypto = require("crypto");

const API = "https://api.music.yandex.net";
const SIGN_KEY = "kzqU4XhfCaY6B6JTHODeq5"; // ключ подписи get-file-info из открытых неофициальных библиотек
const OLD_SIGN = "XGRlBW9FXlekgbPrRHuSiA"; // ключ старого способа download-info
const TIMEOUT = 8000;

const token = () => process.env.YANDEX_MUSIC_TOKEN || "";
const enabled = () => !!token();

async function call(path, params = {}) {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await fetch(url, {
    headers: {
      Authorization: "OAuth " + token(),
      "X-Yandex-Music-Client": "YandexMusicAndroid/24023621",
      "Accept-Language": "ru",
    },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!r.ok) throw new Error(`Яндекс Музыка ${path}: HTTP ${r.status}`);
  const j = await r.json();
  return j.result;
}

const cover = (uri, size = 400) => (uri ? "https://" + String(uri).replace("%%", `${size}x${size}`) : "");

function norm(t) {
  return {
    id: String(t.id),
    title: t.title + (t.version ? ` (${t.version})` : ""),
    artist: (t.artists || []).map((a) => a.name).join(", "),
    album: t.albums?.[0]?.title || "",
    genre: t.albums?.[0]?.genre || "",
    cover: cover(t.coverUri || t.ogImage),
    durationMs: t.durationMs || 0,
    available: t.available !== false,
  };
}

/* ---------- демо-режим (нет токена) ---------- */
const DEMO = [
  ["1", "Ночной город", "Артист 1", "pop"],
  ["2", "Холодный свет", "Артист 2", "electronic"],
  ["3", "Первый снег", "Артист 3", "indie"],
  ["4", "Скорость", "Артист 4", "rap"],
  ["5", "Эхо", "Артист 5", "rock"],
].map(([id, title, artist, genre]) => ({ id, title, artist, album: "", genre, cover: "", durationMs: 180000, available: false }));

/* ---------- публичный интерфейс ---------- */
async function search(text) {
  if (!enabled()) return DEMO.filter((t) => (t.title + " " + t.artist).toLowerCase().includes(text.toLowerCase()));
  const res = await call("/search", { text, nocorrect: "false", type: "track", page: 0, "playlist-in-best": "true" });
  return (res.tracks?.results || []).map(norm).filter((t) => t.available);
}

async function chart() {
  if (!enabled()) return DEMO;
  const res = await call("/landing3/chart");
  const items = res.chart?.tracks || [];
  return items
    .map((x) => x.track || x)
    .filter((t) => t && t.id)
    .map(norm)
    .filter((t) => t.available)
    .slice(0, 50);
}

// ссылка на mp3 для приложения (живёт недолго, поэтому запрашивается в момент воспроизведения)
async function streamUrl(id) {
  if (!enabled()) throw new Error("Источник музыки не подключён");

  // способ 1 (новый): get-file-info с подписью
  try {
    const params = { ts: Math.floor(Date.now() / 1000), trackId: id, quality: "nq", codecs: "mp3", transports: "raw" };
    const msg = Object.values(params).join("").replace(/,/g, "");
    const sign = crypto.createHmac("sha256", SIGN_KEY).update(msg).digest("base64").slice(0, -1);
    const res = await call("/get-file-info", { ...params, sign });
    const info = res.downloadInfo;
    if (info?.url && !info.key) return { url: info.url, codec: info.codec || "mp3", bitrate: info.bitrate || 0 };
  } catch (e) {
    console.log("get-file-info не сработал, пробую download-info:", e.message);
  }

  // способ 2 (старый): download-info
  const list = await call(`/tracks/${id}/download-info`);
  const best = (list || []).filter((x) => x.codec === "mp3").sort((a, b) => b.bitrateInKbps - a.bitrateInKbps)[0];
  if (!best) throw new Error("Нет mp3 для этого трека");
  const r = await fetch(best.downloadInfoUrl + "&format=json", {
    headers: { Authorization: "OAuth " + token() },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!r.ok) throw new Error("download-info: HTTP " + r.status);
  const d = await r.json();
  const sign = crypto.createHash("md5").update(OLD_SIGN + d.path.slice(1) + d.s).digest("hex");
  return { url: `https://${d.host}/get-mp3/${sign}/${d.ts}${d.path}`, codec: "mp3", bitrate: best.bitrateInKbps };
}

module.exports = { enabled, search, chart, streamUrl };

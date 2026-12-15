// Полные песни через YouTube: данные берём из YouTube Data API v3 (бесплатный ключ из Google Cloud),
// а звук играет встроенный плеер YouTube прямо на странице (ссылки на файлы не нужны).
// Нужна переменная окружения YOUTUBE_API_KEY. Квота бесплатного ключа — 10 000 единиц в сутки:
// поиск стоит 100 единиц (около 100 поисков в сутки), чарт и подробности треков — по 1 единице.
// Поэтому ответы кэшируются в памяти функции.
const API = "https://www.googleapis.com/youtube/v3";
const TIMEOUT = 8000;
const REGION = "RU";
const MUSIC = "10"; // категория YouTube «Музыка»
const MAX_MS = 9 * 60e3; // длиннее — это сборники и миксы, а не песни
const MIN_MS = 45e3;

const key = () => (process.env.YOUTUBE_API_KEY || "").trim();
const enabled = () => !!key();

const cache = new Map(); // ключ -> {ts, tracks}
const CHART_TTL = 30 * 60e3;
const SEARCH_TTL = 6 * 3600e3;
function cached(k, ttl) {
  const c = cache.get(k);
  return c && Date.now() - c.ts < ttl ? c.tracks : null;
}
function remember(k, tracks) {
  if (cache.size >= 60) cache.delete(cache.keys().next().value);
  cache.set(k, { ts: Date.now(), tracks });
}

async function call(path, params) {
  const url = new URL(API + path);
  for (const [k, v] of Object.entries({ ...params, key: key() })) url.searchParams.set(k, String(v));
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT) });
  if (!r.ok) {
    let reason = "";
    try {
      reason = (await r.json()).error?.errors?.[0]?.reason || "";
    } catch {}
    const e = new Error(`YouTube ${path}: HTTP ${r.status} ${reason}`.trim());
    e.quota = reason === "quotaExceeded" || reason === "rateLimitExceeded" || reason === "dailyLimitExceeded";
    e.badKey = reason === "keyInvalid" || reason === "accessNotConfigured" || r.status === 400;
    throw e;
  }
  return r.json();
}

// PT3M25S -> миллисекунды
function isoMs(s) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || "");
  if (!m) return 0;
  return (((+m[1] || 0) * 24 + (+m[2] || 0)) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0)) * 1000;
}

// «Название (Official Video)», «[Премьера клипа]» и подобное — убираем лишнее в скобках
const clean = (s) =>
  String(s || "")
    .replace(/\s*[\[(（][^\])）]*(official|video|audio|clip|клип|премьер|lyric|live|hd|4k|mood|visualizer)[^\])）]*[\])）]/gi, "")
    .replace(/\s+/g, " ")
    .trim();

function norm(v) {
  const sn = v.snippet || {};
  let title = clean(sn.title);
  let artist = String(sn.channelTitle || "").replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim();
  // «Исполнитель - Песня»: делим, если так оформлено
  const m = /^(.{2,60}?)\s+[-–—]\s+(.{1,120})$/.exec(title);
  if (m) {
    artist = m[1];
    title = m[2];
  }
  const th = sn.thumbnails || {};
  return {
    id: String(v.id),
    yt: String(v.id),
    title,
    artist,
    album: "",
    genre: "",
    cover: (th.high || th.medium || th.default || {}).url || "",
    durationMs: isoMs(v.contentDetails?.duration),
    url: "",
  };
}

const ok = (v) => {
  if (!v.status?.embeddable || v.status?.privacyStatus === "private") return false;
  if (v.contentDetails?.regionRestriction?.blocked?.includes(REGION)) return false;
  const ms = isoMs(v.contentDetails?.duration);
  return ms >= MIN_MS && ms <= MAX_MS;
};

async function details(ids) {
  if (!ids.length) return [];
  const j = await call("/videos", { part: "snippet,contentDetails,status", id: ids.join(","), maxResults: 50, hl: "ru" });
  const by = new Map((j.items || []).map((v) => [v.id, v]));
  return ids.map((id) => by.get(id)).filter((v) => v && ok(v)).map(norm); // порядок выдачи сохраняем
}

async function chart() {
  const hit = cached("chart", CHART_TTL);
  if (hit) return hit;
  const j = await call("/videos", {
    part: "snippet,contentDetails,status",
    chart: "mostPopular",
    videoCategoryId: MUSIC,
    regionCode: REGION,
    maxResults: 50,
    hl: "ru",
  });
  const tracks = (j.items || []).filter(ok).map(norm);
  if (tracks.length) remember("chart", tracks);
  return tracks;
}

async function search(text) {
  const k = "s:" + text.toLowerCase();
  const hit = cached(k, SEARCH_TTL);
  if (hit) return hit;
  const j = await call("/search", {
    part: "id",
    type: "video",
    q: text,
    videoCategoryId: MUSIC,
    videoEmbeddable: "true",
    regionCode: REGION,
    relevanceLanguage: "ru",
    maxResults: 30,
    safeSearch: "none",
  });
  const ids = (j.items || []).map((x) => x.id?.videoId).filter(Boolean);
  const tracks = await details(ids);
  if (tracks.length) remember(k, tracks);
  return tracks;
}

module.exports = { enabled, chart, search, isoMs, clean };

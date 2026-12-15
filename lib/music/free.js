// Бесплатный источник музыки для плеера в кабинете: открытые API Apple (iTunes Search и чарт Apple Music).
// Ключ не нужен вообще. Ограничение: Apple отдаёт только 30-секундные фрагменты (previewUrl), полных треков нет.
// Чтобы получить полные треки, нужен другой провайдер (например, lib/music/provider.js с токеном Яндекс Музыки).
const TIMEOUT = 8000;
const COUNTRY = "ru";
const CHART_TTL = 30 * 60e3;
let chartCache = { ts: 0, tracks: [] };

async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT), headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${new URL(url).host}`);
  return r.json();
}

const bigCover = (u) => (u ? String(u).replace(/\/\d+x\d+(bb)?\.(jpg|png|webp)$/, "/400x400bb.$2") : "");

function norm(t) {
  return {
    id: String(t.trackId),
    title: t.trackName || "",
    artist: t.artistName || "",
    album: t.collectionName || "",
    genre: t.primaryGenreName || "",
    cover: bigCover(t.artworkUrl100),
    durationMs: t.trackTimeMillis || 0,
    url: t.previewUrl || "",
  };
}

// треки без звука в плеере не нужны
const playable = (list) => list.map(norm).filter((t) => t.id && t.title && /^https:\/\//.test(t.url));

async function search(text, limit = 40) {
  const q = new URLSearchParams({ term: text, country: COUNTRY, media: "music", entity: "song", limit: String(limit), lang: "ru_ru" });
  const j = await getJSON("https://itunes.apple.com/search?" + q);
  return playable(j.results || []);
}

// чарт «самое популярное» в России: Apple отдаёт только список id, звук берём отдельным запросом lookup
async function chart() {
  if (Date.now() - chartCache.ts < CHART_TTL && chartCache.tracks.length) return chartCache.tracks;
  const feed = await getJSON(`https://rss.applemarketingtools.com/api/v2/${COUNTRY}/music/most-played/50/songs.json`);
  const ids = (feed.feed?.results || []).map((x) => String(x.id)).filter((x) => /^\d{1,12}$/.test(x));
  if (!ids.length) throw new Error("Чарт пустой");
  const j = await getJSON(`https://itunes.apple.com/lookup?id=${ids.join(",")}&country=${COUNTRY}&entity=song`);
  const byId = new Map(playable(j.results || []).map((t) => [t.id, t]));
  const tracks = ids.map((id) => byId.get(id)).filter(Boolean); // порядок чарта сохраняем
  if (tracks.length) chartCache = { ts: Date.now(), tracks };
  return tracks;
}

module.exports = { search, chart };

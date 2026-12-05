// Озвучка текста: общая для кабинета и игры «Бункер»
const crypto = require("crypto");

/* ---------- озвучка через Сбер SaluteSpeech (сертификаты НУЦ Минцифры подключаем только для запросов к Сберу) ---------- */
const https = require("https");
const tlsMod = require("tls");
const SBER_CA_URLS = ["https://gu-st.ru/content/Other/doc/russian_trusted_root_ca_pem.crt", "https://gu-st.ru/content/Other/doc/russian_trusted_root_ca.cer"];
let sberCa = null, sberTok = { v: "", exp: 0 };
function toPem(buf) {
  const s = buf.toString("utf8");
  if (/BEGIN CERTIFICATE/.test(s)) return s;
  return "-----BEGIN CERTIFICATE-----\n" + buf.toString("base64").match(/.{1,64}/g).join("\n") + "\n-----END CERTIFICATE-----\n"; // DER -> PEM
}
async function sberCaList() {
  if (sberCa) return sberCa;
  let pem = (process.env.SBER_CA_PEM || "").replace(/\\n/g, "\n").trim();
  if (!pem) {
    for (const u of SBER_CA_URLS) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(5000) });
        if (!r.ok) continue;
        pem = toPem(Buffer.from(await r.arrayBuffer()));
        break;
      } catch {}
    }
  }
  if (!pem) { const e = new Error("Не удалось получить сертификат Минцифры для Сбера. Добавь его текстом в SBER_CA_PEM"); e.status = 502; throw e; }
  sberCa = [...tlsMod.rootCertificates, pem];
  return sberCa;
}
async function sberReq(url, { method = "POST", headers = {}, body = "" } = {}) {
  const ca = await sberCaList();
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    const req = https.request({ method, host: u.hostname, port: u.port || 443, path: u.pathname + u.search, headers: { ...headers, "Content-Length": Buffer.byteLength(body) }, ca, timeout: 9000 }, (res) => {
      const parts = [];
      res.on("data", (c) => parts.push(c));
      res.on("end", () => resolve({ status: res.statusCode, buf: Buffer.concat(parts) }));
    });
    req.on("timeout", () => req.destroy(new Error("Сбер не ответил вовремя")));
    req.on("error", reject);
    req.end(body);
  });
}
async function sberToken() {
  if (sberTok.v && sberTok.exp - Date.now() > 60000) return sberTok.v;
  const key = (process.env.SBER_SALUTE_KEY || "").trim();
  const r = await sberReq("https://ngw.devices.sberbank.ru:9443/api/v2/oauth", {
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", RqUID: crypto.randomUUID(), Authorization: "Basic " + key },
    body: "scope=" + encodeURIComponent((process.env.SBER_SCOPE || "SALUTE_SPEECH_PERS").trim()),
  });
  if (r.status !== 200) {
    const e = new Error(r.status === 401 || r.status === 400 ? "Ключ Сбера не подходит (проверь SBER_SALUTE_KEY и SBER_SCOPE)" : "Сбер не выдал доступ (" + r.status + ")");
    e.status = 502;
    throw e;
  }
  const j = JSON.parse(r.buf.toString("utf8"));
  sberTok = { v: j.access_token, exp: Number(j.expires_at) || Date.now() + 25 * 60000 };
  return sberTok.v;
}
async function sberTts(text) {
  const voice = (process.env.SBER_VOICE || "May_24000").trim();
  const go = async () => sberReq(`https://smartspeech.sber.ru/rest/v1/text:synthesize?format=wav16&voice=${encodeURIComponent(voice)}`, {
    headers: { Authorization: "Bearer " + (await sberToken()), "Content-Type": "application/text" },
    body: text,
  });
  let r = await go();
  if (r.status === 401) { sberTok = { v: "", exp: 0 }; r = await go(); }
  if (r.status !== 200) {
    const e = new Error(r.status === 429 ? "Голос устал, подожди немного" : "Озвучка Сбера не получилась (" + r.status + ")");
    e.status = r.status === 429 ? 429 : 502;
    throw e;
  }
  return { buf: r.buf, mime: "audio/wav" };
}
async function elevenTts(text) {
  const key = (process.env.ELEVENLABS_API_KEY || "").trim();
  if (!key) { const e = new Error("Голос пока не настроен: нужен YANDEX_API_KEY в Netlify"); e.status = 503; throw e; }
  const voice = (process.env.ELEVENLABS_VOICE_ID || "EXAVITQu4vr4xnSDxMaL").trim();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
      method: "POST",
      headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text,
        model_id: process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2",
        voice_settings: { stability: 0.4, similarity_boost: 0.75, style: 0.35, use_speaker_boost: true },
      }),
      signal: ctl.signal,
    });
    if (!r.ok) {
      const e = new Error(r.status === 401 ? "Ключ ElevenLabs не подходит" : r.status === 429 ? "Голос устал, подожди немного" : "Озвучка не получилась (" + r.status + ")");
      e.status = r.status === 429 ? 429 : 502;
      throw e;
    }
    return { buf: Buffer.from(await r.arrayBuffer()), mime: "audio/mpeg" };
  } finally { clearTimeout(timer); }
}
async function yandexTts(text) {
  const key = (process.env.YANDEX_API_KEY || "").trim();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const form = new URLSearchParams({
      text, lang: "ru-RU", format: "mp3",
      voice: (process.env.YANDEX_VOICE || "alena").trim(),
      emotion: (process.env.YANDEX_EMOTION || "good").trim(),
      speed: "1.0",
    });
    const fid = (process.env.YANDEX_FOLDER_ID || "").trim();
    if (fid) form.set("folderId", fid);
    const r = await fetch("https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize", {
      method: "POST",
      headers: { Authorization: "Api-Key " + key, "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: ctl.signal,
    });
    if (!r.ok) {
      const e = new Error(r.status === 401 || r.status === 403 ? "Ключ Яндекса не подходит или нет прав (нужна роль ai.speechkit-tts.user)" : r.status === 429 ? "Голос устал, подожди немного" : "Озвучка Яндекса не получилась (" + r.status + ")");
      e.status = r.status === 429 ? 429 : 502;
      throw e;
    }
    return { buf: Buffer.from(await r.arrayBuffer()), mime: "audio/mpeg" };
  } finally { clearTimeout(timer); }
}
// Silero на бесплатном Hugging Face Space: SILERO_URL (адрес Space), SILERO_TOKEN (общий секрет), SILERO_VOICE (по умолчанию xenia)
async function sileroTts(text) {
  const base = (process.env.SILERO_URL || "").trim().replace(/\/+$/, "");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8500);
  try {
    const r = await fetch(base + "/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-token": (process.env.SILERO_TOKEN || "").trim() },
      body: JSON.stringify({ text, speaker: (process.env.SILERO_VOICE || "xenia").trim() }),
      signal: ctl.signal,
    });
    if (!r.ok) {
      let body = "";
      try { body = (await r.text()).replace(/\s+/g, " ").slice(0, 90); } catch {}
      const e = new Error(r.status === 401 ? "Silero: неверный SILERO_TOKEN (не совпадает с TTS_TOKEN в Space)" : "Silero ответил " + r.status + (body ? ": " + body : ""));
      e.status = 502;
      throw e;
    }
    return { buf: Buffer.from(await r.arrayBuffer()), mime: "audio/wav" };
  } catch (e) {
    if (e.name === "AbortError") { const x = new Error("Silero не ответил за 8.5 с: Space работает, но озвучка идёт слишком долго (или адрес SILERO_URL неверный)"); x.status = 502; throw x; }
    if (e.status) throw e;
    const x = new Error("Silero недоступен: " + (e.cause?.code || e.message)); x.status = 502; throw x;
  } finally { clearTimeout(timer); }
}
async function speak(text) {
  const tries = [];
  if ((process.env.YANDEX_API_KEY || "").trim()) tries.push(yandexTts);
  if ((process.env.SBER_SALUTE_KEY || "").trim()) tries.push(sberTts);
  if ((process.env.ELEVENLABS_API_KEY || "").trim()) tries.push(elevenTts);
  if ((process.env.SILERO_URL || "").trim()) tries.push(sileroTts);
  // голос Edge Microsoft сейчас закрывает доступ (403), по умолчанию выключен; включается переменной EDGE_TTS=1
  if (process.env.EDGE_TTS === "1") tries.push(async (t) => require("./edgetts").synth(t));
  if (!tries.length) { const e = new Error("Голос пока не настроен: нет ключа озвучки"); e.status = 503; throw e; }
  let err;
  for (const f of tries) {
    try { return await f(text); } catch (e) { err = e; console.log("tts failed:", e.message); }
  }
  throw err;
}

module.exports = { speak };

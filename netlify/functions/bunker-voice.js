// Озвучка катастрофы для «Бункера». Принимает только номер катастрофы, поэтому чужой текст озвучить нельзя.
// Готовый звук сохраняется: каждая катастрофа озвучивается один раз, и бесплатного лимита голоса хватает надолго.
const crypto = require("crypto");
const { store } = require("../../lib/natk");
const { speak } = require("../../lib/tts");
const audit = require("../../lib/audit");
const CATASTROPHES = require("../../lib/bunker/catastrophes");

const json = (statusCode, data, cache = "no-store") => ({ statusCode, headers: { "Content-Type": "application/json", "Cache-Control": cache }, body: JSON.stringify(data) });

// сначала настроенные в Netlify голоса, в крайнем случае бесплатный мужской голос Edge (Microsoft его иногда закрывает)
async function voice(text) {
  try {
    return await speak(text);
  } catch (e) {
    try {
      return await require("../../lib/edgetts").synth(text, { voice: "ru-RU-DmitryNeural", rate: "-5%" });
    } catch (e2) {
      console.log("bunker edge tts failed:", e2.message);
      throw e;
    }
  }
}

exports.handler = async (event) => {
  const i = Number(event.queryStringParameters?.c ?? NaN);
  const text = Number.isInteger(i) ? CATASTROPHES[i] : undefined;
  if (!text) return json(400, { error: "Нет такой катастрофы" });
  const key = "bunker-voice-" + crypto.createHash("sha1").update(text).digest("hex");
  let st = null;
  try {
    st = store(event);
    const saved = await st.get(key, { type: "json" });
    if (saved) return json(200, saved, "public, max-age=86400");
  } catch (e) {
    console.log("bunker voice cache read failed:", e.message);
  }
  try {
    const a = await voice(text);
    const data = { audio: a.buf.toString("base64"), mime: a.mime };
    try { await st?.setJSON(key, data); } catch (e) { console.log("bunker voice cache save failed:", e.message); }
    return json(200, data, "public, max-age=86400");
  } catch (e) {
    console.log("bunker voice failed:", e.message);
    if (st) await audit.add(st, "error", null, "Бункер: озвучка не получилась", e.message);
    return json(502, { error: e.message });
  }
};

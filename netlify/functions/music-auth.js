// Вход в музыкальное приложение: приложение отправляет код из бота и получает токен сессии.
const crypto = require("crypto");
const { store } = require("../../lib/natk");
const codes = require("../../lib/music/codes");
const session = require("../../lib/music/session");
const audit = require("../../lib/audit");

const out = (status, obj) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(obj),
});

const MAX_FAILS = 10; // неудачных попыток с одного адреса
const FAIL_WINDOW = 10 * 60e3; // за 10 минут

const ipOf = (event) =>
  event.headers["x-nf-client-connection-ip"] || (event.headers["x-forwarded-for"] || "").split(",")[0].trim() || "?";
const failKey = (ip) => "mfail-" + crypto.createHash("sha256").update(ip).digest("hex").slice(0, 24);

async function readFails(st, key) {
  try {
    const r = await st.get(key, { type: "json" });
    if (r && Date.now() - r.ts < FAIL_WINDOW) return r;
  } catch {}
  return { n: 0, ts: Date.now() };
}

exports.handler = async (event) => {
  try {
    if (event.httpMethod !== "POST") return out(405, { error: "Только POST" });
    let body;
    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return out(400, { error: "Плохой запрос" });
    }
    if (typeof body.code !== "string" || body.code.length > 40) return out(400, { error: "Плохой запрос" });

    const st = store(event);
    const fk = failKey(ipOf(event));
    const fails = await readFails(st, fk);
    if (fails.n >= MAX_FAILS) await audit.add(st, "deny", null, "Музыка: слишком много неверных кодов", "блокировка на 10 минут");
    if (fails.n >= MAX_FAILS) return out(429, { error: "Слишком много попыток. Подожди несколько минут." });

    const user = await codes.consume(st, body.code);
    if (!user) {
      await audit.add(st, "deny", null, "Музыка: неверный или устаревший код");
      await st.setJSON(fk, { n: fails.n + 1, ts: fails.n ? fails.ts : Date.now() }).catch(() => {});
      return out(401, { error: "Код неверный или устарел. Получи новый в боте." });
    }
    await audit.add(st, "login", { id: user.id, first_name: user.name, username: user.username }, "Вошёл в музыкальное приложение");
    return out(200, { token: session.sign(user), user: { id: user.id, name: user.name } });
  } catch (e) {
    console.log("music-auth error:", e.stack);
    await audit.add(store(event), "error", null, "Ошибка входа в музыку", e.message);
    return out(500, { error: "Ошибка сервера" });
  }
};

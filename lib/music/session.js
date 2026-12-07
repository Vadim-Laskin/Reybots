// Сессия музыкального приложения. Подписывается ОТДЕЛЬНЫМ ключом, поэтому токен музыки
// не подходит к личному кабинету (lib/appauth.js) и наоборот.
const crypto = require("crypto");

const SESSION_TTL = 90 * 864e5; // 90 дней

function key() {
  const base = process.env.SESSION_SECRET || process.env.BOT_TOKEN;
  if (!base) throw new Error("Не задан SESSION_SECRET или BOT_TOKEN");
  return crypto.createHash("sha256").update("musicsession:" + base).digest();
}

function sign(user) {
  const p = Buffer.from(
    JSON.stringify({ id: user.id, n: user.name || "", u: user.username || "", exp: Date.now() + SESSION_TTL })
  ).toString("base64url");
  const s = crypto.createHmac("sha256", key()).update(p).digest("base64url");
  return p + "." + s;
}

// возвращает {id, name, username} или null
function verify(token) {
  if (typeof token !== "string" || token.length > 600) return null;
  const [p, s] = token.split(".");
  if (!p || !s) return null;
  const calc = crypto.createHmac("sha256", key()).update(p).digest("base64url");
  const a = Buffer.from(calc), b = Buffer.from(s);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
    if (!d.id || !(d.exp > Date.now())) return null;
    return { id: d.id, name: d.n || "", username: d.u || "" };
  } catch {
    return null;
  }
}

module.exports = { sign, verify, SESSION_TTL };

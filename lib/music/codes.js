// Коды входа в музыкальное приложение: бот выдаёт код, человек вводит его в приложении.
// Код одноразовый и живёт 5 минут. Алфавит без похожих символов (нет 0/O, 1/I/L).
const crypto = require("crypto");

const CODE_TTL = 5 * 60e3;
const PREFIX = "mcode-";
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LEN = 8;

// приводит ввод человека («k7md 4pq2», «K7MD-4PQ2») к виду K7MD4PQ2, либо null
function normalize(input) {
  if (typeof input !== "string") return null;
  const c = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length !== LEN) return null;
  for (const ch of c) if (!ALPHABET.includes(ch)) return null;
  return c;
}

const pretty = (c) => c.slice(0, 4) + "-" + c.slice(4);

function randomCode() {
  let c = "";
  for (let i = 0; i < LEN; i++) c += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return c;
}

// выдаёт новый код для человека user = {id, name, username}; возвращает красивую запись «XXXX-XXXX»
async function issue(st, user) {
  const code = randomCode();
  await st.setJSON(PREFIX + code, {
    uid: user.id,
    name: user.name || "",
    username: user.username || "",
    exp: Date.now() + CODE_TTL,
  });
  return pretty(code);
}

// проверяет код и сразу «сжигает» его; возвращает данные человека или null
async function consume(st, input) {
  const code = normalize(input);
  if (!code) return null;
  let rec = null;
  try {
    rec = (await st.get(PREFIX + code, { type: "json", consistency: "strong" })) || null;
  } catch (e) {
    console.log("music code read failed:", e.message);
    return null;
  }
  if (!rec) return null;
  try {
    await st.delete(PREFIX + code);
  } catch {}
  if (Date.now() > rec.exp) return null;
  return { id: rec.uid, name: rec.name, username: rec.username };
}

module.exports = { CODE_TTL, normalize, issue, consume };

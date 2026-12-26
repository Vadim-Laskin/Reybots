// Расписание для приложения «Расписание РЭУ»: то же, что отдаёт schedule-data, но только по сессии,
// которую приложение получило при входе через бота (lib/appauth.js).
const { verifySession } = require("../../lib/appauth");
const base = require("./schedule-data");
const { store } = require("../../lib/natk");
const { getBlock } = require("../../lib/blocks");

exports.handler = async (event) => {
  const h = event.headers || {};
  const auth = String(h.authorization || h.Authorization || "");
  const token = auth.replace(/^Bearer\s+/i, "").trim();
  let user = null;
  try {
    user = verifySession(token);
  } catch (e) {
    console.log("app-schedule verify failed:", e.message);
  }
  // заблокированного целиком приложение разлогинивает (401), с закрытым расписанием — не обновляет (403)
  const block = user ? await getBlock(store(event), user.id) : null;
  if (block && !block.all && block.sections.includes("schedule")) {
    return { statusCode: 403, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ error: "Расписание тебе закрыл админ" }) };
  }
  if (!user || block.all) {
    return {
      statusCode: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: JSON.stringify({ error: "Нужно войти через бота" }),
    };
  }
  return base.handler(event);
};

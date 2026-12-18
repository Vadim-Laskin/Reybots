// Расписание для приложения «Расписание РЭУ»: то же, что отдаёт schedule-data, но только по сессии,
// которую приложение получило при входе через бота (lib/appauth.js).
const { verifySession } = require("../../lib/appauth");
const base = require("./schedule-data");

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
  if (!user) {
    return {
      statusCode: 401,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: JSON.stringify({ error: "Нужно войти через бота" }),
    };
  }
  return base.handler(event);
};

// API музыкального приложения. Все запросы: POST с заголовком Authorization: Bearer <токен из music-auth>.
// Тело: {"action": "search" | "chart" | "genre" | "stream" | "me", ...}
const session = require("../../lib/music/session");
const provider = require("../../lib/music/provider");
const audit = require("../../lib/audit");
const { store } = require("../../lib/natk");

const out = (status, obj) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  body: JSON.stringify(obj),
});

// названия жанров для экрана «Поиск»: что показываем -> чем ищем
const GENRES = {
  "Поп": "поп", "Рэп": "русский рэп", "Рок": "рок", "Электроника": "электроника",
  "Инди": "инди", "Классика": "классическая музыка", "Джаз": "джаз", "Фонк": "фонк",
};

exports.handler = async (event) => {
  let who = null, what = "";
  try {
    if (event.httpMethod !== "POST") return out(405, { error: "Только POST" });
    const h = event.headers.authorization || event.headers.Authorization || "";
    const user = session.verify(h.replace(/^Bearer\s+/i, ""));
    if (!user) return out(401, { error: "Нужно войти заново" });
    who = { id: user.id, first_name: user.name, username: user.username };
    if ((await require("../../lib/blocks").getBlock(store(event), user.id)).all) return out(401, { error: "Доступ заблокирован админом" });

    let body;
    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return out(400, { error: "Плохой запрос" });
    }

    what = String(body.action || "");
    switch (body.action) {
      case "me":
        return out(200, { user, demo: !provider.enabled(), genres: Object.keys(GENRES) });

      case "search": {
        const q = typeof body.q === "string" ? body.q.trim() : "";
        if (!q || q.length > 100) return out(400, { error: "Пустой или слишком длинный запрос" });
        return out(200, { tracks: await provider.search(q) });
      }

      case "genre": {
        const q = GENRES[body.name];
        if (!q) return out(400, { error: "Неизвестный жанр" });
        return out(200, { tracks: await provider.search(q) });
      }

      case "chart":
        return out(200, { tracks: await provider.chart() });

      case "stream": {
        if (typeof body.id !== "string" || !/^\d{1,12}$/.test(body.id)) return out(400, { error: "Плохой id трека" });
        return out(200, await provider.streamUrl(body.id));
      }

      default:
        return out(400, { error: "Неизвестное действие" });
    }
  } catch (e) {
    console.log("music error:", e.stack);
    await audit.add(store(event), "error", who, "Музыка: не получилось получить треки", `${what}: ${e.message}`);
    return out(502, { error: "Не получилось получить музыку. Попробуй позже." });
  }
};

// API игры «Бункер». Формат Netlify Functions 2.0: в нём доступны строгое чтение и условная запись Blobs.
// Свежая версия библиотеки подключена под отдельным именем, чтобы не менять остальные функции бота.
import { getStore } from "bunker-blobs";
import { handle } from "../../lib/bunker/api.mjs";
import { moderate } from "../../lib/bunker/moderate.mjs";
import audit from "../../lib/audit.js";
import blocks from "../../lib/blocks.js";
import testers from "../../lib/testers.js";

const tg = async (method, payload = {}) =>
  (await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })).json();

const admins = () => (process.env.ADMIN_IDS || "").split(",").map((s) => s.trim());

async function canCreate(uid) {
  if (process.env.BUNKER_OPEN === "1" || admins().includes(String(uid))) return true;
  if (await testers.isTester(uid, logStore())) return true;
  const r = (await tg("getChatMember", { chat_id: process.env.CHAT_ID, user_id: uid })).result;
  return ["creator", "administrator", "member"].includes(r?.status) || (r?.status === "restricted" && r.is_member === true);
}

let name = "";
async function botName() {
  if (!name) {
    try { name = (await tg("getMe")).result?.username || ""; } catch {}
  }
  return name;
}

// общий журнал лежит в хранилище «schedule», как и у кабинета; та же версия библиотеки, что и у игры
const logStore = () => getStore(process.env.BLOBS_TOKEN && process.env.BLOBS_SITE_ID
  ? { name: "schedule", consistency: "strong", siteID: process.env.BLOBS_SITE_ID, token: process.env.BLOBS_TOKEN }
  : { name: "schedule", consistency: "strong" });
const log = async (kind, user, text, info) => { try { await audit.add(logStore(), kind, user, text, info); } catch {} };

const json = (status, data) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Только POST" });
  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Плохой запрос" }); }
  try {
    const st = getStore({ name: "bunker", consistency: "strong" });
    return json(...(await handle(body, { st, token: process.env.BOT_TOKEN, canCreate, botName, moderate, log, isBlocked: (uid) => blocks.isBlocked(logStore(), uid, "games"), isAdmin: (uid) => admins().includes(String(uid)) })));
  } catch (e) {
    console.log("bunker error:", e.stack);
    await log("error", null, "Ошибка в «Бункере»", e.message);
    return json(500, { error: "Ошибка сервера, попробуйте ещё раз" });
  }
};

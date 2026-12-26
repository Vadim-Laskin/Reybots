// API игры «Морской бой»: играть могут только участники группы.
import { getStore } from "bunker-blobs";
import { handle } from "../../lib/sea/api.mjs";
import audit from "../../lib/audit.js";
import members from "../../lib/members.js";
import blocks from "../../lib/blocks.js";
import testers from "../../lib/testers.js";

const admins = () => (process.env.ADMIN_IDS || "").split(",").map((s) => s.trim());

// ответ Telegram помним 10 минут: игра опрашивает сервер каждые пару секунд
const known = new Map();
async function isMember(uid) {
  if (admins().includes(String(uid))) return true;
  if (Date.now() - (known.get(uid) || 0) < 600000) return true;
  const ok = (await members.inGroup(uid)) === true;
  if (ok) known.set(uid, Date.now());
  return ok;
}

let name = "";
async function botName() {
  if (!name) {
    try { name = (await (await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/getMe`)).json()).result?.username || ""; } catch {}
  }
  return name;
}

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
    const st = getStore({ name: "sea", consistency: "strong" });
    return json(...(await handle(body, { st, token: process.env.BOT_TOKEN, isMember, botName, log, isBlocked: (uid) => blocks.isBlocked(logStore(), uid, "games"), hidden: () => testers.testerIds(logStore()) })));
  } catch (e) {
    console.log("sea error:", e.stack);
    return json(500, { error: "Ошибка сервера, попробуйте ещё раз" });
  }
};

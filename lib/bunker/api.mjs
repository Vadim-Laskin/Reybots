// Запросы мини-приложения «Бункер»: вход, хранение, действия. Хранилище и внешние вызовы передаются снаружи.
import { createHmac, timingSafeEqual, randomInt } from "node:crypto";
import { GameError, newGame, apply, view, spectate, cleanNick, tgNick, cleanCard, CUSTOM_KEYS, ROUNDS } from "./game.mjs";
import { loadLibrary, addCard, deleteCard, publicLibrary, textsOf } from "./library.mjs";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const codeOk = (c) => typeof c === "string" && /^[A-HJ-NP-Z2-9]{6}$/.test(c);
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");

// проверка подписи Telegram initData
export function verify(initData, token) {
  const p = new URLSearchParams(String(initData || ""));
  const hash = p.get("hash");
  if (!hash || !token) return null;
  p.delete("hash");
  const str = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const a = Buffer.from(createHmac("sha256", secret).update(str).digest("hex")), b = Buffer.from(hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (!(Date.now() / 1000 - Number(p.get("auth_date")) <= 86400)) return null;
  try {
    const u = JSON.parse(p.get("user"));
    return Number.isSafeInteger(u?.id) ? u : null;
  } catch {
    return null;
  }
}

const gameKey = (code) => `game/${code}`;
const nickKey = (id) => `nick/${id}`;
const read = (st, key) => st.getWithMetadata(key, { type: "json", consistency: "strong" });

// запись только поверх той версии, которую прочитали: одновременные нажатия не затирают друг друга
async function update(st, code, user, action) {
  for (let i = 0; i < 25; i++) {
    const cur = await read(st, gameKey(code));
    if (!cur || cur.data.deleted) throw new GameError("Игра не найдена. Проверьте код");
    const g = cur.data;
    const before = JSON.stringify(g);
    const keep = apply(g, user, action);
    if (keep && JSON.stringify(g) === before) return g;
    if (keep) g.upd = Date.now();
    const res = await st.setJSON(gameKey(code), keep ? g : { deleted: true }, { onlyIfMatch: cur.etag });
    if (res.modified) return keep ? g : null;
    await new Promise((r) => setTimeout(r, 20 + randomInt(60 + i * 20)));
  }
  throw new GameError("Сервер занят, попробуйте ещё раз");
}

// не больше 40 проверок за 5 минут на человека: каждая стоит запроса к ИИ
async function allowed(st, uid) {
  const k = `rate/${uid}`;
  let hits = [];
  try { hits = ((await st.get(k, { type: "json" })) || []).filter((t) => Date.now() - t < 300000); } catch {}
  if (hits.length >= 40) return false;
  try { await st.setJSON(k, [...hits, Date.now()]); } catch {}
  return true;
}

export async function handle(body, { st, token, canCreate, botName, moderate, isAdmin = () => false, isBlocked = async () => false, log = () => {} }) {
  const user = verify(body?.initData, token);
  if (!user) return [401, { error: "Откройте игру из Telegram" }];
  if (await isBlocked(user.id)) return [403, { error: "Игры тебе закрыл админ" }];
  try {
    const saved = (await st.get(nickKey(user.id), { type: "json", consistency: "strong" }))?.nick;
    const extra = async (g) => ({ game: g && view(g, user.id), bot: await botName(), nick: saved || tgNick(user) });

    const admin = !!isAdmin(user.id);
    if (body.action === "hello") return [200, { ...(await extra(null)), admin, library: publicLibrary((await loadLibrary(st)).data, user.id) }];

    // наблюдение для администратора: только чтение, в игре это никак не отражается
    if (body.action === "admin_list" || body.action === "admin_watch") {
      if (!admin) return [403, { error: "Недоступно" }];
      if (body.action === "admin_watch") {
        const code = String(body.code || "").toUpperCase();
        if (!codeOk(code)) return [400, { error: "Код игры состоит из 6 символов" }];
        const cur = await read(st, gameKey(code));
        if (!cur || cur.data.deleted) return [404, { error: "Игра не найдена или уже закончилась", gone: true }];
        return [200, { spy: spectate(cur.data) }];
      }
      const keys = ((await st.list({ prefix: "game/" })).blobs || []).map((b) => b.key);
      const rows = [];
      for (let i = 0; i < keys.length; i += 20) {
        for (const cur of await Promise.all(keys.slice(i, i + 20).map((k) => read(st, k).catch(() => null)))) {
          const g = cur?.data;
          if (!g || g.deleted || !g.players) continue;
          rows.push({ code: g.code, status: g.status, round: g.round || 0, rounds: ROUNDS, phase: g.phase || "", upd: g.upd || 0,
            host: g.players.find((p) => p.id === g.host)?.nick || "", players: g.players.map((p) => ({ nick: p.nick, out: !!p.out, bot: p.id < 0 })) });
        }
      }
      rows.sort((a, b) => b.upd - a.upd);
      return [200, { games: rows.slice(0, 60), total: rows.length }];
    }

    // общая коллекция карт: не привязана к игре, нужен только вход из Telegram и членство в группе
    if (["cards_get", "cards_add", "cards_del"].includes(body.action)) {
      if (body.action === "cards_get") return [200, { library: publicLibrary((await loadLibrary(st)).data, user.id) }];
      if (!(await canCreate(user.id))) return [403, { error: "Менять коллекцию могут только участники группы" }];
      if (!(await allowed(st, user.id))) throw new GameError("Слишком много действий, подождите пару минут");
      if (body.action === "cards_add") {
        const key = String(body.key || ""), text = cleanCard(body.text, String(body.key || ""));
        if (!CUSTOM_KEYS.includes(key)) throw new GameError("Для этой колоды своих карт нет");
        if (text.length < (key === "catastrophe" ? 15 : 2)) throw new GameError(key === "catastrophe" ? "Опишите катастрофу подробнее: что случилось и на сколько" : "Слишком короткий текст");
        const m = await moderate(key, text);
        if (m.error) throw new GameError(m.error);
        if (!m.ok) throw new GameError(`ИИ отклонил карту: ${m.reason}`);
        const lib = publicLibrary(await addCard(st, key, text, user.id), user.id);
        await log("act", user, "Бункер: добавил карту", `${key}: ${text}`);
        return [200, { library: lib }];
      }
      const lib = publicLibrary(await deleteCard(st, String(body.key || ""), String(body.id || "")), user.id);
      await log("act", user, "Бункер: удалил карту", String(body.key || ""));
      return [200, { library: lib }];
    }

    if (body.action === "create") {
      if (!(await canCreate(user.id))) return [403, { error: "Создавать игры могут только участники группы. Войти по приглашению может любой" }];
      for (let i = 0; i < 5; i++) {
        const g = newGame(newCode(), user, saved);
        if ((await st.setJSON(gameKey(g.code), g, { onlyIfNew: true })).modified) {
          await log("act", user, "Бункер: создал игру", g.code);
          return [200, await extra(g)];
        }
      }
      throw new GameError("Не получилось создать игру, попробуйте ещё раз");
    }

    const code = String(body.code || "").toUpperCase();
    if (!codeOk(code)) return [400, { error: "Код игры состоит из 6 символов" }];

    if (body.action === "get") {
      const cur = await read(st, gameKey(code));
      if (!cur || cur.data.deleted) return [404, { error: "Игра не найдена. Проверьте код", gone: true }];
      if (!cur.data.players.some((p) => p.id === user.id)) return [403, { error: "Вы не участвуете в этой игре", gone: true }];
      return [200, await extra(cur.data)];
    }

    if (body.action === "act") {
      const a = body.do || {};
      // раздача берёт карты из общей коллекции: читаем её здесь, чтобы чужой запрос не мог подсунуть свои
      const lib = a.type === "start" ? textsOf((await loadLibrary(st)).data) : undefined;
      const g = await update(st, code, user, { type: a.type, key: a.key, id: a.id, off: a.off, step: a.step, nick: a.type === "join" ? saved : a.nick, lib });
      if (a.type === "start") await log("act", user, "Бункер: начал игру", code);
      if (a.type === "join") await log("act", user, "Бункер: вошёл в игру", code);
      if (a.type === "nick") await st.setJSON(nickKey(user.id), { nick: cleanNick(a.nick) });
      const res = await extra(a.type === "leave" ? null : g);
      if (a.type === "nick") res.nick = cleanNick(a.nick);
      return [200, res];
    }
    return [400, { error: "Неизвестный запрос" }];
  } catch (e) {
    if (e instanceof GameError) return [409, { error: e.message }];
    await log("error", user, "Ошибка в «Бункере»", `${body?.action || ""}: ${e.message}`);
    throw e;
  }
}

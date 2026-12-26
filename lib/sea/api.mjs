// Запросы мини-приложения «Морской бой»: вход только для участников группы, монеты, магазин, комнаты и ходы.
import { randomInt } from "node:crypto";
import { verify, codeOk } from "../bunker/api.mjs";
import { GameError, ITEMS, REWARD, newGame, join, ready, fire, surrender, claim, aiPlay, leftovers, prize, view } from "./game.mjs";

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => CHARS[randomInt(CHARS.length)]).join("");
const START_COINS = 150;
const OPEN_MS = 30 * 60 * 1000;

const read = (st, key) => st.getWithMetadata(key, { type: "json", consistency: "strong" });
const get = async (st, key) => (await read(st, key))?.data ?? null;

// запись только поверх прочитанной версии: одновременные нажатия не затирают друг друга
async function change(st, key, fn, init) {
  for (let i = 0; i < 25; i++) {
    const cur = await read(st, key);
    if (!cur && !init) throw new GameError("Игра не найдена");
    const data = cur ? cur.data : init();
    const out = fn(data);
    const res = await st.setJSON(key, data, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res.modified) return { data, out };
    await new Promise((r) => setTimeout(r, 20 + randomInt(60 + i * 20)));
  }
  throw new GameError("Сервер занят, попробуйте ещё раз");
}

const freshWallet = () => ({ coins: START_COINS, items: {}, wins: 0, losses: 0, paid: [] });
const wallet = (st, uid, fn) => change(st, `wallet/${uid}`, fn, freshWallet);
const getWallet = async (st, uid) => (await get(st, `wallet/${uid}`)) || freshWallet();

const add = (w, items, sign) => {
  for (const [k, n] of Object.entries(items)) w.items[k] = Math.max(0, (w.items[k] || 0) + sign * n);
};

// после боя: монеты и неистраченное оружие; номер партии в кошельке не даёт начислить дважды
async function settle(st, g) {
  if (g.status !== "over") return;
  for (const [i, p] of g.players.entries()) {
    if (p.id < 0) continue;
    await wallet(st, p.id, (w) => {
      const mark = `${g.code}-${g.born}`;
      if (w.paid.includes(mark)) return;
      w.paid = [...w.paid, mark].slice(-20);
      w.coins += prize(g, i);
      add(w, leftovers(p), 1);
      if (g.winner !== null) w[g.winner === i ? "wins" : "losses"]++;
      w.name = p.name;
    });
  }
  await st.delete(`open/${g.code}`);
}

async function lobby(st, uid, hide = new Set()) {
  const keys = ((await st.list({ prefix: "open/" })).blobs || []).map((b) => b.key).slice(0, 30);
  const open = [];
  for (const k of keys) {
    const o = await get(st, k);
    if (!o || Date.now() - o.ts > OPEN_MS) await st.delete(k);
    else if (o.uid !== uid && !hide.has(String(o.uid))) open.push({ code: k.slice(5), name: o.name });
  }
  const top = [];
  for (const b of ((await st.list({ prefix: "wallet/" })).blobs || []).slice(0, 60)) {
    const w = await get(st, b.key);
    if (w?.wins && !hide.has(b.key.slice("wallet/".length))) top.push({ name: w.name, wins: w.wins, losses: w.losses });
  }
  top.sort((a, b) => b.wins - a.wins || a.losses - b.losses);
  return { open, top: top.slice(0, 10) };
}

export async function handle(body, { st, token, isMember, botName, log = () => {}, isBlocked = async () => false, hidden = async () => new Set() }) {
  const user = verify(body?.initData, token);
  if (!user) return [401, { error: "Откройте игру из Telegram" }];
  try {
    if (await isBlocked(user.id)) return [403, { error: "Игры тебе закрыл админ", closed: true }];
    if (!(await isMember(user.id))) return [403, { error: "Играть в «Морской бой» могут только участники группы", closed: true }];
    const me = { id: user.id, name: String(user.first_name || user.username || "Игрок").slice(0, 24) };

    const answer = async (g, extra = {}) => {
      const w = await getWallet(st, me.id);
      return [200, { coins: w.coins, items: w.items, wins: w.wins, losses: w.losses, shop: ITEMS, reward: REWARD, bot: await botName(), game: g ? view(g, me.id) : null, ...extra }];
    };
    // текущая игра человека: к ней возвращаемся после закрытия приложения
    const current = async () => {
      const code = (await get(st, `active/${me.id}`))?.code;
      const g = code ? await get(st, `game/${code}`) : null;
      return g && g.status !== "over" && g.players.some((p) => p.id === me.id) ? g : null;
    };
    const setActive = (code) => st.setJSON(`active/${me.id}`, { code });

    const a = body.action;
    if (a === "hello") {
      const g = await current();
      return answer(g, g ? {} : await lobby(st, me.id, await hidden()));
    }
    if (a === "buy") {
      const item = Object.hasOwn(ITEMS, body.item) ? ITEMS[body.item] : null;
      if (!item) throw new GameError("Такого товара нет");
      await wallet(st, me.id, (w) => {
        if (w.coins < item.price) throw new GameError("Не хватает монет — выиграйте ещё бой");
        if ((w.items[body.item] || 0) >= 20) throw new GameError("На складе уже достаточно");
        w.coins -= item.price;
        add(w, { [body.item]: 1 }, 1);
      });
      return answer(await current());
    }
    if (a === "create") {
      const busy = await current();
      if (busy) return answer(busy);
      const ai = body.ai === "easy" || body.ai === "hard" ? body.ai : null;
      for (let i = 0; i < 5; i++) {
        const g = newGame(newCode(), me, ai);
        g.born = Date.now();
        if (!(await st.setJSON(`game/${g.code}`, g, { onlyIfNew: true })).modified) continue;
        await setActive(g.code);
        if (!ai) await st.setJSON(`open/${g.code}`, { uid: me.id, name: me.name, ts: Date.now() });
        await log("act", user, "Морской бой: создал игру", ai ? `с ИИ (${ai})` : g.code);
        return answer(g);
      }
      throw new GameError("Не получилось создать игру, попробуйте ещё раз");
    }

    // выход в меню: код игры здесь не нужен
    if (a === "leave") return answer(null, await lobby(st, me.id, await hidden()));

    const code = String(body.code || "").toUpperCase();
    if (!codeOk(code)) throw new GameError("Код игры состоит из 6 символов");
    const key = `game/${code}`;

    if (a === "join") {
      const busy = await current();
      if (busy && busy.code !== code) return answer(busy, { notice: "Сначала закончите этот бой" });
      const { data } = await change(st, key, (g) => join(g, me));
      await setActive(code);
      await st.delete(`open/${code}`);
      await log("act", user, "Морской бой: вошёл в игру", code);
      return answer(data);
    }
    if (a === "get") {
      const g = await get(st, key);
      if (!g || !g.players.some((p) => p.id === me.id)) return [404, { error: "Игра не найдена", gone: true }];
      await settle(st, g);
      return answer(g);
    }
    if (a === "ready") {
      const need = {};
      const mines = Array.isArray(body.mines) ? body.mines : [];
      for (const k of ["radar", "torpedo", "bomber", "atomic"]) if (Number(body.arms?.[k]) > 0) need[k] = Number(body.arms[k]);
      if (mines.length) need.mine = mines.length;
      if (Number.isInteger(body.pvo)) need.pvo = 1;
      // сначала забираем оружие со склада, при неудаче возвращаем
      await wallet(st, me.id, (w) => {
        for (const [k, n] of Object.entries(need)) if ((w.items[k] || 0) < n) throw new GameError("Этого нет на складе");
        add(w, need, -1);
      });
      try {
        const { data } = await change(st, key, (g) => {
          ready(g, me.id, { ships: body.ships, mines, pvo: Number.isInteger(body.pvo) ? body.pvo : null, arms: body.arms || {} });
          aiPlay(g);
        });
        return answer(data);
      } catch (e) {
        await wallet(st, me.id, (w) => add(w, need, 1));
        throw e;
      }
    }
    if (a === "fire" || a === "surrender" || a === "claim") {
      const { data } = await change(st, key, (g) => {
        if (a === "surrender") return surrender(g, me.id);
        if (a === "claim") return claim(g, me.id);
        fire(g, me.id, { weapon: String(body.weapon || "shot"), cell: body.cell, right: !!body.right });
        aiPlay(g);
      });
      await settle(st, data);
      return answer(data);
    }
    throw new GameError("Неизвестный запрос");
  } catch (e) {
    if (e instanceof GameError) return [409, { error: e.message }];
    await log("error", user, "Ошибка в «Морском бое»", `${body?.action || ""}: ${e.message}`);
    throw e;
  }
}

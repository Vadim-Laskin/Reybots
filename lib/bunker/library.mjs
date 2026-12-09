// Общая коллекция своих карт: одна на всех игроков, хранится постоянно. Добавлять и удалять может любой участник.
import { randomBytes } from "node:crypto";
import { builtin } from "./cards.mjs";
import { CUSTOM_KEYS, LIB_MAX, GameError } from "./game.mjs";

const KEY = "cards/library";

export async function loadLibrary(st) {
  const cur = await st.getWithMetadata(KEY, { type: "json", consistency: "strong" });
  const data = cur?.data && typeof cur.data === "object" ? cur.data : {};
  return { data, etag: cur?.etag };
}

// запись только поверх прочитанной версии: одновременные изменения не затирают друг друга
async function change(st, mutate) {
  for (let i = 0; i < 20; i++) {
    const { data, etag } = await loadLibrary(st);
    const next = structuredClone(data);
    mutate(next);
    const res = await st.setJSON(KEY, next, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
    if (res.modified) return next;
    await new Promise((r) => setTimeout(r, 15 + Math.random() * 60));
  }
  throw new GameError("Сервер занят, попробуйте ещё раз");
}

export const addCard = (st, key, text, uid) =>
  change(st, (lib) => {
    if (!CUSTOM_KEYS.includes(key)) throw new GameError("Для этой колоды своих карт нет");
    const list = (lib[key] ||= []);
    if (list.length >= LIB_MAX) throw new GameError(`В этой колоде уже ${LIB_MAX} своих карт, удалите лишние`);
    if ([...list.map((c) => c.t), ...builtin(key)].some((c) => c.toLowerCase() === text.toLowerCase())) throw new GameError("Такая карта уже есть");
    list.push({ id: randomBytes(4).toString("hex"), t: text, by: uid, at: Date.now() });
  });

export const deleteCard = (st, key, id) =>
  change(st, (lib) => {
    const list = lib[key] || [];
    const i = list.findIndex((c) => c.id === id);
    if (i < 0) throw new GameError("Эту карту уже удалили");
    list.splice(i, 1);
  });

// что видит игрок: тексты и пометка «моя»; чужие id авторов наружу не уходят
export const publicLibrary = (data, uid) =>
  Object.fromEntries(CUSTOM_KEYS.map((k) => [k, (data[k] || []).map((c) => ({ id: c.id, t: c.t, mine: c.by === uid }))]));

// строки для раздачи
export const textsOf = (data) => Object.fromEntries(CUSTOM_KEYS.map((k) => [k, (data[k] || []).map((c) => c.t)]));

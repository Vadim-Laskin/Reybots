// Кто вышел из группы: удаляем его данные из базы и снимаем его игрушки с ёлки
const { isAdmin } = require("./sounds");
const { realChat } = require("./testmode");
const { isTester, testerIds } = require("./testers");

// true — точно в группе, false — точно вышел или удалён, null — непонятно (сбой, лимит): такого не трогаем
async function inGroup(id) {
  if (await isTester(id)) return true;
  try {
    const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/getChatMember`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: realChat(), user_id: Number(id) }),
      signal: AbortSignal.timeout(5000),
    });
    const x = (await r.json()).result;
    if (!x) return null;
    if (x.status === "left" || x.status === "kicked") return false;
    if (x.status === "restricted") return x.is_member === true;
    return true;
  } catch (e) {
    console.log("member check failed:", e.message);
    return null;
  }
}

const listKeys = async (st, prefix) => (await st.list({ prefix })).blobs.map((b) => b.key);

// всё личное: профиль (подгруппа, день рождения, уведомления), игрушки, память Мурзика, сохранения игр
async function purge(st, id) {
  if (isAdmin(id)) return false;
  const keys = [`person-${id}`, `mur-mem-${id}`, `mur-recent-${id}`, `sv-${id}`, `pending-${id}`, `toy-rate-${id}`, `adoff-${id}`];
  keys.push(`toy-${id}`, `toy-${id}-2`, `toy-${id}-3`, `toy-${id}-4`);
  keys.push(...(await listKeys(st, `hwc-${id}-`)));
  await Promise.all(keys.map((k) => st.delete(k)));
  return true;
}

// проверяет всех, у кого есть профиль или игрушка; возвращает id удалённых
// sea — хранилище «Морского боя» (монеты и запасы), у него свои ключи
async function sweep(st, sea) {
  const ids = new Set();
  for (const k of sea ? await listKeys(sea, "wallet/") : []) {
    const id = k.slice("wallet/".length);
    if (!isAdmin(id)) ids.add(id);
  }
  for (const k of [...(await listKeys(st, "person-")), ...(await listKeys(st, "toy-"))]) {
    const m = /^(?:person|toy)-(\d+)(?:-[2-4])?$/.exec(k);
    if (m && !isAdmin(m[1])) ids.add(m[1]);
  }
  const testers = await testerIds(st); // их не проверяем и в предохранителе не считаем
  const all = [...ids].filter((id) => !testers.has(id));
  const gone = [];
  let members = 0;
  for (let i = 0; i < all.length; i += 8) {
    const part = all.slice(i, i + 8);
    const res = await Promise.all(part.map(inGroup));
    res.forEach((v, k) => {
      if (v === true) members++;
      else if (v === false) gone.push(part[k]);
    });
  }
  // предохранитель: если «вышли» вообще все, скорее всего неверный CHAT_ID, ничего не удаляем
  if (gone.length > 1 && !members) throw new Error("Ни один человек не найден в группе, удаление отменено. Проверь CHAT_ID");
  for (const id of gone) {
    await purge(st, id);
    if (sea) await Promise.all([`wallet/${id}`, `active/${id}`].map((k) => sea.delete(k)));
  }
  return gone;
}

module.exports = { inGroup, purge, sweep };

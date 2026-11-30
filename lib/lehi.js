// профиль Лёхи для раздела «Имена Лёхи». Юзернейм можно поменять, а числовой ID нет:
// один раз находим ID по юзернейму, запоминаем и дальше спрашиваем у Telegram актуальный юзернейм по ID
const { realChat } = require("./testmode");

const USERNAME = "Huy_s_gorbI";
const KEY = "lehi-user";
const same = (u) => String(u || "").toLowerCase() === USERNAME.toLowerCase();
const read = async (st, key) => {
  try { return await st.get(key, { type: "json" }); } catch (e) { console.log("lehi read failed:", e.message); return null; }
};

// вызывается ботом на каждое сообщение: если пишет Лёха, закрепляем его ID
async function remember(st, from) {
  if (!from || !same(from.username)) return;
  // уже закреплённый ID не меняем: старый юзернейм потом может занять кто-то другой
  if ((await read(st, KEY))?.id) return;
  await st.setJSON(KEY, { id: from.id, username: from.username });
}

// ищем среди тех, кто открывал кабинет
async function findPerson(st) {
  const { blobs } = await st.list({ prefix: "person-" });
  const all = await Promise.all(blobs.map((b) => read(st, b.key)));
  return all.filter((p) => p && same(p.username)).sort((a, b) => (b.seen || b.ts || 0) - (a.seen || a.ts || 0))[0] || null;
}

async function askTelegram(id) {
  const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/getChatMember`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: realChat(), user_id: id }),
    signal: AbortSignal.timeout(4000),
  });
  return (await r.json()).result?.user || null;
}

// { id: 0, если ещё не закреплён; username: актуальный, пустой, если Лёха его убрал }
async function profile(st) {
  const saved = await read(st, KEY);
  let id = saved?.id, username = saved?.username || "";
  try {
    if (!id) {
      const p = await findPerson(st);
      if (!p) return { id: 0, username: USERNAME };
      id = p.id;
      username = p.username;
    }
    let user = null;
    try { user = await askTelegram(id); } catch (e) { console.log("lehi telegram failed:", e.message); }
    // Telegram не ответил: берём свежее из кабинета, если Лёха его открывал
    if (!user) user = await read(st, "person-" + id);
    if (user) username = user.username || "";
    if (saved?.id !== id || saved?.username !== username) await st.setJSON(KEY, { id, username });
  } catch (e) { console.log("lehi profile failed:", e.message); }
  return { id: id || 0, username: id ? username : USERNAME };
}

// это сам Лёха? по закреплённому ID, а пока он не закреплён, по юзернейму
async function isTarget(st, user) {
  const id = (await read(st, KEY))?.id;
  return id ? id === user.id : same(user.username);
}

module.exports = { remember, profile, isTarget };

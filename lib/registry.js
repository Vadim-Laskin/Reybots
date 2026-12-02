// реестр «Рыцари и оруженосцы»: юзернейм можно поменять, а числовой ID нет.
// Один раз находим ID по юзернейму среди тех, кто открывал кабинет, запоминаем,
// дальше спрашиваем у Telegram актуальный юзернейм по ID (как в lehi.js)
const { realChat } = require("./testmode");

const KEY = "registry-pins";
// имя -> юзернейм на момент создания реестра
const PEOPLE = {
  "Кирилл": "Dwarfing2", "Рома": "Krisralic",
  "Артур": "RotaEbik", "Начын": "arthouse_735",
  "Лёха": "Huy_s_gorbI", "Стёпа": "kubrik1488",
};
const eq = (a, b) => String(a || "").toLowerCase() === String(b || "").toLowerCase();
const read = async (st, key) => {
  try { return await st.get(key, { type: "json" }); } catch (e) { console.log("registry read failed:", e.message); return null; }
};

async function askTelegram(id) {
  const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/getChatMember`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: realChat(), user_id: id }),
    signal: AbortSignal.timeout(4000),
  });
  return (await r.json()).result?.user || null;
}

// [{ name, username, pinned }]: username пустой, если человек его убрал
async function resolve(st) {
  const pins = (await read(st, KEY)) || {};
  let persons = null;
  const loadPersons = async () => {
    if (persons) return persons;
    try {
      const { blobs } = await st.list({ prefix: "person-" });
      persons = (await Promise.all(blobs.map((b) => read(st, b.key)))).filter(Boolean);
    } catch (e) { console.log("registry people failed:", e.message); persons = []; }
    return persons;
  };
  let changed = false;
  const out = await Promise.all(Object.entries(PEOPLE).map(async ([name, first]) => {
    let pin = pins[name];
    if (!pin?.id) {
      // ещё не закреплён: ищем среди открывавших кабинет; уже закреплённый ID не меняем
      const p = (await loadPersons()).filter((x) => eq(x.username, first)).sort((a, b) => (b.seen || b.ts || 0) - (a.seen || a.ts || 0))[0];
      if (!p) return { name, username: first, pinned: false };
      pin = pins[name] = { id: p.id, username: p.username };
      changed = true;
    }
    let user = null;
    try { user = await askTelegram(pin.id); } catch (e) { console.log("registry telegram failed:", e.message); }
    if (!user) user = await read(st, "person-" + pin.id); // Telegram не ответил: свежее из кабинета
    const username = user ? user.username || "" : pin.username || "";
    if (username !== (pin.username || "")) { pins[name] = { id: pin.id, username }; changed = true; }
    return { name, username, pinned: true };
  }));
  if (changed) { try { await st.setJSON(KEY, pins); } catch (e) { console.log("registry save failed:", e.message); } }
  return out;
}

module.exports = { resolve };

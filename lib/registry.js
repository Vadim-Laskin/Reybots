// реестр «Рыцари и оруженосцы»: юзернейм можно поменять, а числовой ID нет.
// Один раз находим ID по юзернейму среди тех, кто открывал кабинет, запоминаем,
// дальше спрашиваем у Telegram актуальный юзернейм по ID (как в lehi.js)
const { realChat } = require("./testmode");

const KEY = "registry-pins", PAIRS = "registry-pairs";
// рыцари меняют своего оруженосца; оруженосцы и остальные участники ничего менять не могут
const KNIGHTS = ["Кирилл", "Артур", "Лёха"];
const SQUIRES = ["Рома", "Начын", "Стёпа"];
const DEFAULT_PAIRS = { "Кирилл": "Рома", "Артур": "Начын", "Лёха": "Стёпа" };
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

// { list: [{ name, username, pinned }], pins }: username пустой, если человек его убрал
async function resolveAll(st) {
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
  return { list: out, pins };
}

// текущие пары; если в хранилище что-то не так, возвращаемся к исходным
async function loadPairs(st) {
  const p = await read(st, PAIRS);
  const ok = p && KNIGHTS.every((k) => SQUIRES.includes(p[k])) && new Set(KNIGHTS.map((k) => p[k])).size === KNIGHTS.length;
  return ok ? Object.fromEntries(KNIGHTS.map((k) => [k, p[k]])) : { ...DEFAULT_PAIRS };
}

// рыцарь ли этот человек: только по закреплённому ID, юзернейм для этого не годится
const whoIs = (pins, userId) => KNIGHTS.find((k) => pins[k]?.id && String(pins[k].id) === String(userId)) || "";

async function view(st, userId) {
  const { list, pins } = await resolveAll(st);
  return { people: list, pairs: await loadPairs(st), me: whoIs(pins, userId) };
}

// рыцарь выбирает оруженосца; если тот уже у другого рыцаря, они меняются
async function setSquire(st, userId, squire) {
  const { pins } = await resolveAll(st);
  const me = whoIs(pins, userId);
  if (!me) return { status: 403, error: "Менять оруженосца могут только рыцари" };
  if (!SQUIRES.includes(squire)) return { status: 400, error: "Нет такого оруженосца" };
  const pairs = await loadPairs(st);
  const other = KNIGHTS.find((k) => k !== me && pairs[k] === squire);
  if (other) pairs[other] = pairs[me];
  pairs[me] = squire;
  await st.setJSON(PAIRS, pairs);
  return view(st, userId);
}

module.exports = { view, setSquire };

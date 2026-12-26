// Блокировки участников админом: весь сервис или отдельные разделы. Ключ block-<id> переживает выход из группы.
const { isAdmin } = require("./sounds");

const SECTIONS = ["schedule", "news", "bells", "mine", "ideas", "hw", "mat", "bd", "knights", "games", "tree", "cat", "player", "lehi"];
const NONE = { all: false, sections: [] };

// срок блокировки: from и to — метки времени в мс, обе необязательные
const period = (from, to) => ({ ...(Number(from) > 0 && { from: Number(from) }), ...(Number(to) > 0 && { to: Number(to) }) });
const expired = (p) => !!p.to && Date.now() >= p.to;
const active = (p) => (!p.from || Date.now() >= p.from) && !expired(p);
// возвращает текст ошибки или ""
function periodError(from, to) {
  const p = period(from, to);
  if (p.to && p.to <= Date.now()) return "Время «До» уже прошло";
  if (p.to && p.from && p.to <= p.from) return "«До» должно быть позже, чем «С»";
  return "";
}
const when = (ms) => new Date(ms).toLocaleString("ru-RU", { timeZone: "Asia/Novosibirsk", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// то, что записано админом, включая ещё не начавшуюся блокировку (прошедшие не возвращаем)
async function getBlockRaw(st, id) {
  if (!id || isAdmin(id)) return NONE;
  try {
    const b = await st.get("block-" + id, { type: "json" });
    if (!b || expired(b)) return NONE;
    return { all: !!b.all, sections: SECTIONS.filter((s) => (b.sections || []).includes(s)), ...period(b.from, b.to) };
  } catch (e) {
    console.log("block read failed:", e.message);
    return NONE;
  }
}
// то, что действует прямо сейчас
async function getBlock(st, id) {
  const b = await getBlockRaw(st, id);
  return active(b) ? b : NONE;
}
async function setBlock(st, id, all, sections, from, to) {
  const b = { all: !!all, sections: SECTIONS.filter((s) => Array.isArray(sections) && sections.includes(s)), ...period(from, to) };
  if (b.all || b.sections.length) await st.setJSON("block-" + id, b);
  else await st.delete("block-" + id);
  return b;
}
// разделы, закрытые для всех (админов это не касается): { раздел: {reason, from?, to?} }
async function getPlanned(st) {
  try {
    const c = (await st.get("closed", { type: "json" })) || {};
    const out = {};
    for (const s of SECTIONS) {
      // раньше записывалась просто строка с причиной
      const e = typeof c[s] === "string" ? { reason: c[s] } : c[s];
      if (e && !expired(e)) out[s] = { reason: String(e.reason || ""), ...period(e.from, e.to) };
    }
    return out;
  } catch (e) {
    console.log("closed read failed:", e.message);
    return {};
  }
}
const getClosed = async (st) => Object.fromEntries(Object.entries(await getPlanned(st)).filter(([, e]) => active(e)));
const closedText = (e) => "Раздел временно закрыт" + (e.to ? " до " + when(e.to) : "") + (e.reason ? ": " + e.reason : "");

const isBlocked = async (st, id, section) => {
  if (isAdmin(id)) return false;
  const b = await getBlock(st, id);
  return b.all || b.sections.includes(section) || section in (await getClosed(st));
};

// к какому разделу относится действие кабинета
const RULES = [
  [/^toy/, "tree"], [/^hw_/, "hw"], [/^mat_/, "mat"], [/^news_/, "news"], [/^bd_/, "bd"], [/^ideas?(_|$)/, "ideas"],
  [/^(gidea_|lb_|save_)/, "games"], [/^registry/, "knights"], [/^lehi_/, "lehi"], [/^player_/, "player"],
  [/^(ai_|voice_)/, "cat"], [/^(list|pack|upload|sticker|audio|play|delete)$/, "mine"],
];
const sectionOf = (action) => (RULES.find(([re]) => re.test(action)) || [])[1] || "";

module.exports = { SECTIONS, periodError, getBlock, getBlockRaw, setBlock, getPlanned, getClosed, closedText, isBlocked, sectionOf };

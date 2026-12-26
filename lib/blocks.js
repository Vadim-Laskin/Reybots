// Блокировки участников админом: весь сервис или отдельные разделы. Ключ block-<id> переживает выход из группы.
const { isAdmin } = require("./sounds");

const SECTIONS = ["schedule", "news", "bells", "mine", "ideas", "hw", "mat", "bd", "knights", "games", "tree", "cat", "player", "lehi"];
const NONE = { all: false, sections: [] };

async function getBlock(st, id) {
  if (!id || isAdmin(id)) return NONE;
  try {
    const b = await st.get("block-" + id, { type: "json" });
    return b ? { all: !!b.all, sections: SECTIONS.filter((s) => (b.sections || []).includes(s)) } : NONE;
  } catch (e) {
    console.log("block read failed:", e.message);
    return NONE;
  }
}
async function setBlock(st, id, all, sections) {
  const b = { all: !!all, sections: SECTIONS.filter((s) => Array.isArray(sections) && sections.includes(s)) };
  if (b.all || b.sections.length) await st.setJSON("block-" + id, b);
  else await st.delete("block-" + id);
  return b;
}
// разделы, закрытые для всех (админов это не касается): { раздел: причина или "" }
async function getClosed(st) {
  try {
    const c = (await st.get("closed", { type: "json" })) || {};
    return Object.fromEntries(SECTIONS.filter((s) => typeof c[s] === "string").map((s) => [s, c[s]]));
  } catch (e) {
    console.log("closed read failed:", e.message);
    return {};
  }
}
const closedText = (reason) => "Раздел временно закрыт" + (reason ? ": " + reason : "");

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

module.exports = { SECTIONS, getBlock, setBlock, getClosed, closedText, isBlocked, sectionOf };

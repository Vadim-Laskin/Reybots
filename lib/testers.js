// Тестовые аккаунты админа: пользуются сервисом как обычные участники, хотя в группе их нет, и не видны другим.
const PREFIX = "tester-";
const main = () => require("./natk").store(null);

async function isTester(id, st) {
  try {
    return !!(await (st || main()).get(PREFIX + id, { type: "json" }));
  } catch (e) {
    console.log("tester check failed:", e.message);
    return false;
  }
}
// id всех тестовых аккаунтов (строками)
async function testerIds(st) {
  try {
    return new Set((await (st || main()).list({ prefix: PREFIX })).blobs.map((b) => b.key.slice(PREFIX.length)));
  } catch (e) {
    console.log("tester list failed:", e.message);
    return new Set();
  }
}
const addTester = (st, id) => st.setJSON(PREFIX + id, { ts: Date.now() });
const removeTester = (st, id) => st.delete(PREFIX + id);

module.exports = { isTester, testerIds, addTester, removeTester };

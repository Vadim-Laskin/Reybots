const { store } = require("../../lib/natk");
const avatar = require("../../lib/avatar");
const audit = require("../../lib/audit");

// каждые 15 минут; Telegram трогаем, только когда надпись должна смениться
exports.handler = async (event) => {
  const st = store(event);
  try {
    const done = await avatar.update(st);
    if (done) await audit.add(st, "system", null, done);
  } catch (e) {
    console.log("avatar:", e.message);
    await audit.add(st, "error", null, "Аватарка не обновилась", e.message);
  }
  return { statusCode: 200 };
};

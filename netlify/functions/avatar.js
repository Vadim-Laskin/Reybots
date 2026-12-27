const { store } = require("../../lib/natk");
const avatar = require("../../lib/avatar");
const audit = require("../../lib/audit");

// каждые 15 минут; Telegram трогаем, только когда надпись должна смениться
exports.handler = async (event) => {
  const st = store(event);
  // по отдельности: сбой аватарки не должен мешать описанию, и наоборот
  for (const [update, what] of [[avatar.update, "Аватарка"], [avatar.updateAbout, "Описание"], [avatar.updateName, "Имя"]]) {
    try {
      const done = await update(st);
      if (done) await audit.add(st, "system", null, done);
    } catch (e) {
      console.log(what + ":", e.message);
      await audit.add(st, "error", null, what + ": обновить не вышло", e.message);
    }
  }
  return { statusCode: 200 };
};

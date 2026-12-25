// раз в час: кто вышел из группы, того убираем из базы вместе с игрушками
const { store } = require("../../lib/natk");
const { sweep } = require("../../lib/members");
const audit = require("../../lib/audit");

exports.handler = async (event) => {
  const st = store(event);
  try {
    const gone = await sweep(st);
    console.log("members: удалено:", gone.length);
    if (gone.length) await audit.add(st, "system", null, "Удалил из базы вышедших из группы", gone.join(", "));
  } catch (e) {
    console.log("members failed:", e.message);
    await audit.add(st, "error", null, "Сбой проверки участников", e.message);
  }
  return { statusCode: 200 };
};

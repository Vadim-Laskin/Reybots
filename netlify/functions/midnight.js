// в 00:00 по НСК расписание «на завтра» становится расписанием «на сегодня»: правим уже отправленные сообщения
const { rollover } = require("../../lib/render");
const audit = require("../../lib/audit");
const { store } = require("../../lib/natk");

exports.handler = async (event) => {
  try {
    const n = await rollover(event);
    console.log("midnight: исправлено сообщений:", n);
    if (n) await audit.add(store(event), "system", null, "В полночь исправил сообщения «Завтра» на «Сегодня»", String(n));
  } catch (e) {
    console.log("midnight failed:", e.message);
    await audit.add(store(event), "error", null, "Сбой в полночь (смена «Завтра» на «Сегодня»)", e.message);
  }
  return { statusCode: 200 };
};

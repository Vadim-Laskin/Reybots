const {
  getSchedule, store, nskInfo, toMin, fmtTime, sigOf, getPosted, savePosted, dayCaption,
} = require("../../lib/natk");
const { send, sendDay } = require("../../lib/render");
const audit = require("../../lib/audit");

const { applyTestMode } = require("../../lib/testmode");
exports.handler = audit.wrap("расписание", async (event) => {
  await applyTestMode(store(event));
  let s;
  try {
    s = await getSchedule(event);
  } catch (e) {
    await audit.add(store(event), "error", null, "Расписание недоступно", e.message);
    await send(`Расписание недоступно: ${e.message}. Сохранённой копии тоже нет.`);
    return { statusCode: 200 };
  }

  const n = nskInfo();
  const today = s.days.find((d) => d.date === n.date);
  const tomorrow = s.days.find((d) => d.date === n.tomorrow);

  const actual =
    today &&
    !today.empty &&
    today.pairs.some((p) => !p.entries.every((e) => e.cancelled) && toMin(p.end) > n.min);

  const day = actual ? today : tomorrow;
  const prefix = actual ? "Сегодня" : "Завтра";
  if (!day) {
    // воскресенья на сайте может не быть: это не повод писать «не опубликовано»
    if (!actual && new Date(n.tomorrow + "T00:00:00Z").getUTCDay() === 0) return { statusCode: 200 };
    await send(`Расписание на ${prefix.toLowerCase()} пока не опубликовано на сайте.`);
    return { statusCode: 200 };
  }
  // занятий нет (выходной, праздник, каникулы): в группу ничего не шлём
  if (day.empty || !day.pairs.length) {
    console.log("занятий нет, не отправляю:", day.date);
    return { statusCode: 200 };
  }

  // это расписание уже отправляли (например, как уведомление об изменении): не дублируем
  const st = store(event);
  const posted = await getPosted(st);
  if (posted[day.date] === sigOf(day)) {
    console.log("это расписание уже отправляли, пропускаю");
    return { statusCode: 200 };
  }

  let caption = dayCaption(prefix, day);
  if (s.stale) {
    caption += `\n⚠️ natk.ru недоступен, показано сохранённое расписание (${fmtTime(s.fetchedAt)} НСК)`;
  }
  const id = await sendDay({ ...day, title: caption }, caption, event);
  if (id) {
    posted[day.date] = sigOf(day);
    await savePosted(st, posted);
    await audit.add(st, "system", null, "Отправил расписание в группу", `${prefix}, ${day.date}`);
  } else {
    await audit.add(st, "error", null, "Расписание не отправилось", `${prefix}, ${day.date}`);
  }
  return { statusCode: 200 };
});
// раз в час: кто вышел из группы, того убираем из базы вместе с игрушками
const { store } = require("../../lib/natk");
const { sweep } = require("../../lib/members");
const audit = require("../../lib/audit");
const { getStore } = require("@netlify/blobs");

const seaStore = () => getStore(process.env.BLOBS_TOKEN && process.env.BLOBS_SITE_ID
  ? { name: "sea", consistency: "strong", siteID: process.env.BLOBS_SITE_ID, token: process.env.BLOBS_TOKEN }
  : { name: "sea", consistency: "strong" });

exports.handler = async (event) => {
  const st = store(event);
  try {
    const gone = await sweep(st, seaStore());
    console.log("members: удалено:", gone.length);
    if (gone.length) await audit.add(st, "system", null, "Удалил из базы вышедших из группы", gone.join(", "));
  } catch (e) {
    console.log("members failed:", e.message);
    await audit.add(st, "error", null, "Сбой проверки участников", e.message);
  }
  return { statusCode: 200 };
};

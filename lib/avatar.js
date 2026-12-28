// Новогодняя аватарка бота: на шаблоне в плашке пишется, сколько дней до НГ.
// Весь декабрь отсчёт, 1 января поздравление, со 2 января возвращается прежняя аватарка.
const fs = require("fs");
const path = require("path");
const { Resvg } = require("@resvg/resvg-js");
const jpeg = require("jpeg-js");
const { nskInfo } = require("./natk");

const api = () => `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;
// на Netlify папка функции может лежать по-разному: ищем файл в нескольких местах
const asset = (...p) => {
  const found = [process.cwd(), path.join(__dirname, ".."), path.join(__dirname, "../.."), __dirname]
    .map((base) => path.join(base, ...p))
    .find((f) => fs.existsSync(f));
  if (!found) throw new Error("нет файла " + p.join("/"));
  return found;
};

// что должно быть написано сегодня; null — не сезон, нужна обычная аватарка
function captionFor(date) {
  const [, m, d] = date.split("-").map(Number);
  if (m === 1 && d === 1) return "С НОВЫМ ГОДОМ!";
  if (m !== 12) return null;
  const left = 32 - d; // календарных дней до 1 января
  if (left === 1) return "УЖЕ СЕГОДНЯ!";
  const a = left % 10, b = left % 100;
  const word = a === 1 && b !== 11 ? "ДЕНЬ" : a >= 2 && a <= 4 && (b < 12 || b > 14) ? "ДНЯ" : "ДНЕЙ";
  return `ДО НГ ${left} ${word}`;
}

// поменял шаблон — увеличь номер, и бот перерисует аватарку, не дожидаясь полуночи
const TEMPLATE = 2;

// плашка на шаблоне 1024×1024: центр (512, 132)
function render(caption) {
  const img = fs.readFileSync(asset("assets", "avatar-ny.jpg")).toString("base64");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#fff3b8"/><stop offset=".55" stop-color="#f2c14e"/><stop offset="1" stop-color="#b7791f"/></linearGradient></defs>
<image href="data:image/jpeg;base64,${img}" width="1024" height="1024"/>
<text x="512" y="151" font-family="Roboto" font-weight="bold" font-size="52" letter-spacing="2" text-anchor="middle" fill="url(#gold)">${caption}</text></svg>`;
  const out = new Resvg(svg, {
    font: { fontFiles: [asset("fonts", "Roboto-Bold.ttf")], loadSystemFonts: false, defaultFontFamily: "Roboto" },
  }).render();
  return jpeg.encode({ data: out.pixels, width: out.width, height: out.height }, 92).data;
}

async function call(method, body) {
  const r = await fetch(`${api()}/${method}`, body instanceof FormData ? { method: "POST", body } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`${method}: ${j.description}`);
  return j.result;
}

async function setPhoto(buf) {
  const fd = new FormData();
  fd.append("photo", JSON.stringify({ type: "static", photo: "attach://file" }));
  fd.append("file", new Blob([buf], { type: "image/jpeg" }), "avatar.jpg");
  await call("setMyProfilePhoto", fd);
}

// прежняя аватарка бота; null — её не было
async function currentPhoto() {
  const me = await call("getMe");
  const p = await call("getUserProfilePhotos", { user_id: me.id, limit: 1 });
  if (!p.total_count) return null;
  const file = await call("getFile", { file_id: p.photos[0][p.photos[0].length - 1].file_id });
  const r = await fetch(`https://api.telegram.org/file/bot${process.env.BOT_TOKEN}/${file.file_path}`);
  if (!r.ok) throw new Error("не удалось скачать прежнюю аватарку: HTTP " + r.status);
  return Buffer.from(await r.arrayBuffer());
}

// возвращает текст о том, что сделано, или "" если менять нечего
async function update(st) {
  const caption = captionFor(nskInfo().date);
  const state = await st.get("avatar", { type: "json" });
  if (caption) {
    if (state?.caption === caption && state.template === TEMPLATE) return "";
    if (!state) {
      // пока не сохранили прежнюю, ничего не меняем: иначе нечего будет вернуть
      const old = await currentPhoto();
      await st.setJSON("avatar-original", { data: old ? old.toString("base64") : "" });
      await st.setJSON("avatar", { caption: "" });
    }
    await setPhoto(render(caption));
    await st.setJSON("avatar", { caption, template: TEMPLATE });
    return "Обновил аватарку: " + caption;
  }
  if (!state) return "";
  const old = await st.get("avatar-original", { type: "json" });
  if (!old) throw new Error("прежняя аватарка не найдена в базе");
  if (old.data) await setPhoto(Buffer.from(old.data, "base64"));
  else await call("removeMyProfilePhoto");
  await st.delete("avatar");
  return "Вернул обычную аватарку";
}

// описание бота: первой строкой отсчёт, дальше то, что было; со 2 января возвращаем как было
const ABOUT = [
  { get: "getMyShortDescription", set: "setMyShortDescription", field: "short_description", max: 120 }, // в профиле
  { get: "getMyDescription", set: "setMyDescription", field: "description", max: 512 }, // «Что умеет этот бот?»
];
function aboutLine(caption) {
  if (caption.startsWith("С НОВЫМ")) return "🎉 С Новым годом!";
  if (caption.startsWith("УЖЕ")) return "🎄 Новый год уже сегодня!";
  return "🎄 До Нового года " + caption.replace("ДО НГ ", "").toLowerCase();
}

async function updateAbout(st) {
  const caption = captionFor(nskInfo().date);
  const state = await st.get("about", { type: "json" });
  if (!caption && !state) return "";
  if (caption && state?.caption === caption) return "";
  let old = state ? await st.get("about-original", { type: "json" }) : null;
  if (!old) {
    if (state) throw new Error("прежнее описание не найдено в базе");
    old = {};
    for (const a of ABOUT) old[a.field] = (await call(a.get))[a.field] || "";
    await st.setJSON("about-original", old);
    await st.setJSON("about", { caption: "" });
  }
  for (const a of ABOUT) {
    const text = caption ? [aboutLine(caption), old[a.field]].filter(Boolean).join("\n").slice(0, a.max) : old[a.field];
    await call(a.set, { [a.field]: text });
  }
  if (caption) await st.setJSON("about", { caption });
  else await st.delete("about");
  return caption ? "Обновил описание: " + aboutLine(caption) : "Вернул обычное описание";
}

// к имени бота добавляется ёлочка через пробел, само имя не меняется; со 2 января убираем
const MARK = " 🎄";
async function updateName(st) {
  const season = !!captionFor(nskInfo().date);
  const state = await st.get("botname", { type: "json" });
  if (season === !!state) return ""; // имя уже такое, как нужно: Telegram редко разрешает его менять
  const { name } = await call("getMyName");
  const base = name.endsWith(MARK) ? name.slice(0, -MARK.length) : name;
  const next = season ? base.slice(0, 64 - MARK.length) + MARK : base;
  if (next !== name) await call("setMyName", { name: next });
  if (season) await st.setJSON("botname", { added: true });
  else await st.delete("botname");
  return next === name ? "" : (season ? "Добавил ёлочку к имени: " : "Убрал ёлочку из имени: ") + next;
}

module.exports = { captionFor, render, update, updateAbout, updateName };

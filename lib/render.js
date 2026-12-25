const fs = require("fs");
const path = require("path");
const { Resvg } = require("@resvg/resvg-js");
const { store, nskInfo, pairTime } = require("./natk");

const TG = `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wrap(text, max) {
  const lines = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if ((cur + " " + w).trim().length > max) {
      if (cur) lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

// новогодние каникулы: конец декабря и первая половина января
const isNewYear = (d) => {
  const md = String(d.date || "").slice(5);
  return md >= "12-20" || (md !== "" && md <= "01-15");
};
const holidayTitle = (d) =>
  !isNewYear(d) ? "Каникулы" : d.date.slice(5, 7) === "12" ? "С наступающим!" : "С Новым годом!";

// ёлка и снег нарисованы фигурами: эмодзи в Roboto нет
function holidaySvg(d, X, y, W, CW, C) {
  const ny = isNewYear(d);
  const cx = W / 2;
  let s = `<rect x="${X}" y="${y}" width="${CW}" height="380" rx="24" fill="${ny ? "#14233a" : C.card}"/>`;
  if (ny) {
    for (let i = 0; i < 46; i++) {
      s += `<circle cx="${X + 20 + ((i * 137) % (CW - 40))}" cy="${y + 16 + ((i * 89) % 348)}" r="${2 + (i % 3)}" fill="#ffffff" opacity="0.45"/>`;
    }
    s +=
      `<rect x="${cx - 12}" y="${y + 196}" width="24" height="28" fill="#7a4a2b"/>` +
      `<path d="M${cx} ${y + 50}L${cx + 52} ${y + 112}H${cx - 52}Z M${cx} ${y + 86}L${cx + 68} ${y + 158}H${cx - 68}Z M${cx} ${y + 124}L${cx + 84} ${y + 200}H${cx - 84}Z" fill="#2f9e5b"/>` +
      `<circle cx="${cx}" cy="${y + 48}" r="11" fill="#ffd34d"/>` +
      `<circle cx="${cx - 24}" cy="${y + 108}" r="7" fill="#ff5d6c"/><circle cx="${cx + 30}" cy="${y + 150}" r="7" fill="#ffd34d"/>` +
      `<circle cx="${cx - 40}" cy="${y + 188}" r="7" fill="#4cc2ff"/><circle cx="${cx + 46}" cy="${y + 190}" r="7" fill="#ff5d6c"/>`;
  }
  const ty = y + (ny ? 290 : 190);
  return (
    s +
    `<text x="${cx}" y="${ty}" font-size="48" font-weight="bold" fill="${C.text}" text-anchor="middle">${holidayTitle(d)}</text>` +
    `<text x="${cx}" y="${ty + 50}" font-size="26" fill="${C.green}" text-anchor="middle">${ny ? "Новогодние каникулы" : "Можно отдыхать"}</text>`
  );
}

function buildSvg(d) {
  const W = 900, X = 40, CW = W - 2 * X;
  const C = {
    bg: "#0e1014", card: "#1a1d26", cardRed: "#2a1a20", accent: "#8b7bff",
    red: "#ff5d6c", green: "#4ade80", text: "#eceef5", muted: "#8b90a0", line: "#2a2e3a",
  };
  let y = 170;
  let body =
    `<text x="${X}" y="92" font-size="46" font-weight="bold" fill="${C.text}">${esc(d.title)}</text>` +
    `<text x="${X}" y="134" font-size="28" fill="${C.accent}">${esc(d.weekday || "")}</text>`;

  if (d.holiday) {
    body += holidaySvg(d, X, y, W, CW, C);
    y += 380;
  } else if (d.empty) {
    body +=
      `<rect x="${X}" y="${y}" width="${CW}" height="200" rx="24" fill="${C.card}"/>` +
      `<text x="${W / 2}" y="${y + 100}" font-size="48" font-weight="bold" fill="${C.green}" text-anchor="middle">Занятий нет</text>` +
      `<text x="${W / 2}" y="${y + 150}" font-size="26" fill="${C.muted}" text-anchor="middle">Можно отдыхать</text>`;
    y += 200;
  } else {
    for (const p of d.pairs) {
      const rows = [];
      p.entries.forEach((e, i) => {
        if (i > 0) rows.push({ t: "gap", h: 16 });
        const lab = e.sg ? `${e.sg} подгруппа` : p.sub ? "по подгруппам" : "";
        if (lab) rows.push({ t: "label", h: 30, b: 22, s: lab });
        wrap(e.subject, 30).forEach((l) =>
          rows.push({ t: e.cancelled ? "cancel" : "subj", h: 38, b: 30, s: l })
        );
        if (e.teacher) rows.push({ t: "teacher", h: 32, b: 24, s: e.teacher });
        if (e.room) rows.push({ t: "room", h: 32, b: 24, s: e.room });
        if (e.note) rows.push({ t: "note", h: 34, b: 26, s: e.note });
      });

      const h = Math.max(130, 52 + rows.reduce((a, r) => a + r.h, 0));
      const red = p.entries.every((e) => e.cancelled);
      const bar = red ? C.red : C.accent;

      body +=
        `<rect x="${X}" y="${y}" width="${CW}" height="${h}" rx="22" fill="${red ? C.cardRed : C.card}"/>` +
        `<rect x="${X}" y="${y + 18}" width="6" height="${h - 36}" rx="3" fill="${bar}"/>` +
        `<text x="${X + 28}" y="${y + 66}" font-size="54" font-weight="bold" fill="${bar}">${p.num}</text>` +
        `<text x="${X + 28}" y="${y + 100}" font-size="22" fill="${C.muted}">${esc(pairTime(p))}</text>` +
        `<rect x="${X + 186}" y="${y + 20}" width="2" height="${h - 40}" fill="${C.line}"/>`;

      const style = {
        subj: ["30", "bold", C.text],
        cancel: ["30", "bold", C.red],
        teacher: ["24", "normal", C.muted],
        room: ["24", "normal", C.text],
        label: ["20", "bold", C.accent],
        note: ["26", "bold", C.accent],
      };
      let ry = y + 26;
      for (const r of rows) {
        if (r.t !== "gap") {
          const st = style[r.t];
          const tx = r.t === "note" ? X + 210 + 36 : X + 210;
          if (r.t === "note") body += `<g transform="translate(${X + 210} ${ry + 3}) scale(1.1)" fill="none" stroke="${st[2]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/></g>`;
          body += `<text x="${tx}" y="${ry + r.b}" font-size="${st[0]}" font-weight="${st[1]}" fill="${st[2]}">${esc(r.s)}</text>`;
        }
        ry += r.h;
      }
      y += h + 18;
    }
  }

  body += `<text x="${W / 2}" y="${y + 36}" font-size="20" fill="${C.muted}" text-anchor="middle">natk.ru</text>`;
  const H = y + 70;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Roboto">` +
    `<rect width="${W}" height="${H}" fill="${C.bg}"/>${body}</svg>`
  );
}

function findFont(name) {
  const dirs = [
    process.env.LAMBDA_TASK_ROOT,
    process.cwd(),
    path.join(__dirname, ".."),
    path.join(__dirname, "../.."),
    __dirname,
  ].filter(Boolean);
  for (const dir of dirs) {
    const p = path.join(dir, "fonts", name);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const scheduleButton = () =>
  process.env.APP_LINK ? { inline_keyboard: [[{ text: "📅 Всё расписание", url: process.env.APP_LINK }]] } : null;

function render(d) {
  const reg = findFont("Roboto-Regular.ttf");
  const bold = findFont("Roboto-Bold.ttf");
  if (!reg || !bold) throw new Error("не найдены шрифты в папке fonts");
  const resvg = new Resvg(buildSvg(d), {
    font: { fontFiles: [reg, bold], loadSystemFonts: false, defaultFontFamily: "Roboto" },
    fitTo: { mode: "width", value: 1440 },
  });
  return resvg.render().asPng();
}

async function tg(method, payload) {
  const r = await fetch(`${TG}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await r.json();
  console.log(`${method}:`, JSON.stringify(j));
  return j;
}

async function send(text) {
  try {
    const j = await tg("sendMessage", { chat_id: process.env.CHAT_ID, text: text.slice(0, 4000) });
    return j.result?.message_id;
  } catch (e) {
    console.log("send failed:", e.message, e.cause?.code);
  }
}

async function sendPhoto(png, caption, chat = process.env.CHAT_ID, replyTo = null) {
  const fd = new FormData();
  fd.append("chat_id", String(chat));
  if (replyTo) fd.append("reply_to_message_id", String(replyTo));
  fd.append("caption", caption);
  if (scheduleButton()) fd.append("reply_markup", JSON.stringify(scheduleButton()));
  fd.append("photo", new Blob([png], { type: "image/png" }), "schedule.png");
  const r = await fetch(`${TG}/sendPhoto`, { method: "POST", body: fd });
  const j = await r.json();
  console.log("sendPhoto:", JSON.stringify(j));
  if (!j.ok) throw new Error(j.description);
  return j.result.message_id;
}

async function pinSchedule(event, id) {
  if (!id) return;
  const st = store(event);
  let old = null;
  try {
    old = await st.get("pinned", { type: "json" });
  } catch (e) {
    console.log("pinned read failed:", e.message);
  }
  if (old?.id) {
    await tg("unpinChatMessage", { chat_id: process.env.CHAT_ID, message_id: old.id });
  }
  await tg("pinChatMessage", {
    chat_id: process.env.CHAT_ID,
    message_id: id,
    disable_notification: true,
  });
  try {
    await st.setJSON("pinned", { id });
  } catch (e) {
    console.log("pinned save failed:", e.message);
  }
}

function toText(d) {
  if (d.holiday) return `${d.title}\n\n${isNewYear(d) ? `🎄 ${holidayTitle(d)} Новогодние каникулы` : "Каникулы 🎉"}`;
  if (d.empty) return `${d.title}\n\nЗанятий нет 🎉`;
  const pairs = d.pairs.map((p) => {
    const e = p.entries
      .map((x) =>
        [x.sg ? `${x.sg} подгруппа` : "", x.subject, x.teacher, x.room, x.note].filter(Boolean).join("\n")
      )
      .join("\n— — —\n");
    const tm = pairTime(p);
    return `${p.num}.${tm ? " " + tm : ""}\n${e}`;
  });
  return `📅 ${d.title} (${d.weekday})\n\n${pairs.join("\n\n")}`;
}

/* ---------- «Завтра» → «Сегодня»: в полночь по НСК бот правит свои сообщения, ничего не удаляя ---------- */
const TOMORROW = "tomorrow-msgs";
const toToday = (text) => String(text).replace(/Завтра/g, "Сегодня").replace(/завтра/g, "сегодня");

async function loadTomorrow(st) {
  return (await st.get(TOMORROW, { type: "json" })) || [];
}
// запоминаем отправленное сообщение с расписанием на завтра
async function remember(event, view, caption, chat, id, kind) {
  if (!id || !view.date || !/^Завтра/.test(view.title || "")) return;
  try {
    const st = store(event);
    const list = await loadTomorrow(st);
    list.push({ chat: String(chat), id, kind, caption, view });
    await st.setJSON(TOMORROW, list.slice(-40));
  } catch (e) {
    console.log("remember failed:", e.message);
  }
}

async function editToToday(m) {
  const view = { ...m.view, title: toToday(m.view.title) };
  const caption = toToday(m.caption);
  const markup = scheduleButton();
  if (m.kind === "text") {
    return tg("editMessageText", { chat_id: m.chat, message_id: m.id, text: `${toText(view)}\n\n${caption}`.slice(0, 4000) });
  }
  let png;
  try {
    png = render(view);
  } catch (e) {
    // картинку перерисовать не вышло: меняем хотя бы подпись
    console.log("rollover render failed:", e.message);
    return tg("editMessageCaption", { chat_id: m.chat, message_id: m.id, caption, ...(markup ? { reply_markup: markup } : {}) });
  }
  const fd = new FormData();
  fd.append("chat_id", m.chat);
  fd.append("message_id", String(m.id));
  fd.append("media", JSON.stringify({ type: "photo", media: "attach://photo", caption }));
  if (markup) fd.append("reply_markup", JSON.stringify(markup)); // без этого кнопка пропадёт
  fd.append("photo", new Blob([png], { type: "image/png" }), "schedule.png");
  const r = await fetch(`${TG}/editMessageMedia`, { method: "POST", body: fd });
  const j = await r.json();
  console.log("editMessageMedia:", JSON.stringify(j));
  return j;
}

// правит все сообщения, чьё «завтра» уже наступило; неудачные из-за сбоя сети остаются до следующей попытки
async function rollover(event) {
  const st = store(event);
  const today = nskInfo().date;
  const done = new Set();
  const key = (m) => `${m.chat}:${m.id}`;
  let edited = 0;
  for (const m of await loadTomorrow(st)) {
    if (m.view.date > today) continue;
    if (m.view.date < today) { done.add(key(m)); continue; } // этот день уже прошёл, «сегодня» было бы неправдой
    try {
      const j = await editToToday(m);
      if (j.ok) edited++;
      // удалённое или уже исправленное сообщение повторять незачем; лимиты и сбои Telegram — стоит
      if (j.ok || (j.error_code >= 400 && j.error_code < 500 && j.error_code !== 429)) done.add(key(m));
    } catch (e) {
      console.log("rollover failed:", e.message);
    }
  }
  if (done.size) {
    // перечитываем: пока правили, могли добавиться новые записи
    await st.setJSON(TOMORROW, (await loadTomorrow(st)).filter((m) => !done.has(key(m))));
  }
  return edited;
}

// view = { title, weekday, empty, pairs, date }
async function sendDay(view, caption, event) {
  let id, kind = "photo";
  try {
    id = await sendPhoto(render(view), caption);
  } catch (e) {
    console.log("render/send failed:", e.message);
    kind = "text";
    id = await send(`${toText(view)}\n\n${caption}\n(картинка не получилась: ${e.message})`);
  }
  await remember(event, view, caption, process.env.CHAT_ID, id, kind);
  try {
    await pinSchedule(event, id);
  } catch (e) {
    console.log("pin failed:", e.message);
  }
  return id;
}

// отправить расписание дня в чат без закрепа (для команд)
async function sendDayTo(view, caption, chat, replyTo, event) {
  try {
    const id = await sendPhoto(render(view), caption, chat, replyTo);
    await remember(event, view, caption, chat, id, "photo");
    return id;
  } catch (e) {
    console.log("render/send failed:", e.message);
    const j = await tg("sendMessage", {
      chat_id: chat,
      text: `${toText(view)}\n\n${caption}`.slice(0, 4000),
      ...(replyTo ? { reply_to_message_id: replyTo } : {}),
    });
    await remember(event, view, caption, chat, j.result?.message_id, "text");
    return j.result?.message_id;
  }
}

module.exports = { send, sendDay, sendDayTo, rollover };
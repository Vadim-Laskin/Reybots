const { store } = require("../../lib/natk");
const { isAdmin, load, save } = require("../../lib/sounds");

const API = `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;
const MAX_PER_USER = 5;
const MAX_SECONDS = 30;
const ok = { statusCode: 200, body: "ok" };
// ссылка на кабинет: из CABINET_URL, а если переменная не задана, берём адрес этого же сайта
let cabinetUrl = "";

async function tg(method, payload) {
  const r = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const j = await r.json();
  console.log(`${method}:`, JSON.stringify(j));
  return j;
}
const say = (chat_id, text, extra = {}) => tg("sendMessage", { chat_id, text, ...extra });

async function isMember(uid) {
  if (isAdmin(uid) || (await require("../../lib/testers").isTester(uid))) return true;
  const j = await tg("getChatMember", { chat_id: realChat(), user_id: uid });
  const s = j.result?.status;
  return ["creator", "administrator", "member"].includes(s) || (s === "restricted" && j.result.is_member);
}

/* ---------- вход в мобильное приложение ---------- */
const appauth = require("../../lib/appauth");
const audit = require("../../lib/audit");

// человек перешёл по ссылке t.me/<бот>?start=app_<код>: проверяем его и просим подтвердить вход
async function appLogin(st, msg, code) {
  const chat = msg.chat.id;
  const uid = msg.from.id;
  const rec = appauth.codeOk(code) ? await appauth.getRec(st, code) : null;
  if (!rec || Date.now() > rec.exp || rec.st === "ok" || rec.st === "no") {
    return say(chat, "⌛ Ссылка для входа устарела. Вернитесь в приложение и нажмите «Авторизироваться через бота» ещё раз.");
  }
  if (rec.st === "opened" && rec.uid !== uid) {
    return say(chat, "Эта ссылка для входа уже используется. Вернитесь в приложение и запросите новую.");
  }
  if (!(await isMember(uid))) {
    await appauth.putRec(st, code, { ...rec, st: "no", reason: "not_member" });
    await audit.add(st, "deny", msg.from, "Чужой пытался войти в приложение");
    return say(chat, "🔒 <b>Приложение работает только для группы РЭУ-26.256.</b>", { parse_mode: "HTML" });
  }
  await appauth.putRec(st, code, {
    ...rec,
    st: "opened",
    uid,
    name: msg.from.first_name || "",
    username: msg.from.username || "",
  });
  return say(
    chat,
    "🔐 <b>Вход в приложение</b>\n\nЕсли вы только что нажали «Авторизироваться через бота» в приложении, подтвердите вход.\n\n<i>Если это были не вы, нажмите «Отменить».</i>",
    {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "✅ Подтвердить вход в приложение", callback_data: "aok:" + code }],
          [{ text: "Отменить", callback_data: "ano:" + code }],
        ],
      },
    }
  );
}

// нажатие «Подтвердить» / «Отменить»
async function appCallback(st, cq) {
  const [act, code] = String(cq.data || "").split(":");
  if (act !== "aok" && act !== "ano") return tg("answerCallbackQuery", { callback_query_id: cq.id });
  const uid = cq.from.id;
  const chat = cq.message?.chat?.id;
  const mid = cq.message?.message_id;
  const rec = appauth.codeOk(code) ? await appauth.getRec(st, code) : null;
  if (!rec || Date.now() > rec.exp || rec.uid !== uid || rec.st !== "opened") {
    await tg("answerCallbackQuery", {
      callback_query_id: cq.id,
      text: "Ссылка для входа устарела. Запросите новую в приложении.",
      show_alert: true,
    });
    if (chat && mid) await tg("editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } });
    return;
  }
  if (act === "aok") {
    await appauth.putRec(st, code, { ...rec, st: "ok", okTs: Date.now() });
    await audit.add(st, "login", cq.from, "Вошёл в приложение кабинета");
    await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Вход подтверждён" });
    if (chat && mid) await tg("editMessageText", { chat_id: chat, message_id: mid, text: "✅ Вход подтверждён." });
    if (chat) await say(chat, "✅ Готово! Зайдите в приложение, вход выполнится автоматически.");
  } else {
    await appauth.putRec(st, code, { ...rec, st: "no", reason: "cancel" });
    await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Вход отменён" });
    if (chat && mid) await tg("editMessageText", { chat_id: chat, message_id: mid, text: "❌ Вход отменён." });
  }
}

/* ---------- музыкальное приложение: код входа ---------- */
// нажатие «🎵 Музыка»: выдаём одноразовый код, который вводят в приложении
async function musicCode(st, cq) {
  const uid = cq.from.id;
  const chat = cq.message?.chat?.id;
  if (!chat || process.env.MUSIC_ENABLED !== "1") return tg("answerCallbackQuery", { callback_query_id: cq.id });
  if (!(await isMember(uid))) {
    return tg("answerCallbackQuery", {
      callback_query_id: cq.id,
      text: "Музыка доступна только участникам группы.",
      show_alert: true,
    });
  }
  const code = await require("../../lib/music/codes").issue(st, {
    id: uid,
    name: cq.from.first_name || "",
    username: cq.from.username || "",
  });
  await audit.add(st, "login", cq.from, "Получил код входа в музыку");
  await tg("answerCallbackQuery", { callback_query_id: cq.id });
  return say(
    chat,
    `🎵 <b>Код для входа в приложение:</b>\n\n<code>${code}</code>\n\nВведите его в приложении. Код действует 5 минут и подходит один раз.\n\n<i>Никому его не показывайте.</i>`,
    { parse_mode: "HTML" }
  );
}

async function privateChat(st, msg) {
  const uid = msg.from.id;
  const chat = msg.chat.id;

  // одноразовая ссылка из админки: этот аккаунт становится тестовым
  const test = /^\/start\s+test_([a-f0-9]{24})$/.exec(msg.text || "");
  if (test) {
    const key = "testcode-" + test[1];
    const rec = await st.get(key, { type: "json" }).catch(() => null);
    if (!rec || Date.now() > rec.exp) return say(chat, "⌛ Ссылка устарела. Сделай новую в админ-панели.");
    if (isAdmin(uid)) return say(chat, "Это аккаунт админа. Открой ссылку с другого, тестового.");
    await st.delete(key);
    await require("../../lib/testers").addTester(st, uid);
    const p = (await st.get("person-" + uid, { type: "json" }).catch(() => null)) || { sg: 0 };
    await st.setJSON("person-" + uid, { ...p, id: uid, name: msg.from.first_name || "", username: msg.from.username || "", ts: Date.now() });
    await audit.add(st, "admin", msg.from, "Подключил тестовый аккаунт");
    return say(chat, "✅ Готово, это тестовый аккаунт. Открой кабинет.", { reply_markup: { inline_keyboard: [[{ text: "Открыть кабинет", web_app: { url: cabinetUrl } }]] } });
  }

  // игра «Бункер»: по ссылке-приглашению войти может любой, поэтому проверки группы здесь нет
  const bk = /^\/(?:bunker|start\s+(?:bunker|bk_([A-Za-z0-9]{6})))(?:\s|$)/.exec(msg.text || "");
  if (bk) {
    const url = new URL("/bunker/", cabinetUrl);
    if (bk[1]) url.searchParams.set("code", bk[1].toUpperCase());
    return say(chat, bk[1] ? "☢️ Вас приглашают в «Бункер»!" : "☢️ «Бункер»: создайте игру и позовите друзей.", {
      reply_markup: { inline_keyboard: [[{ text: bk[1] ? "Войти в игру" : "Играть", web_app: { url: url.href } }]] },
    });
  }

  // «Зимний город»: открыт всем, имя игрок получает из Telegram
  if (/^\/(?:city|start\s+city)(?:\s|$)/.test(msg.text || "")) {
    return say(chat, "❄️ «Зимний город»: гуляй по площади и помогай Деду Морозу.", {
      reply_markup: { inline_keyboard: [[{ text: "Войти в город", web_app: { url: new URL("/2027/", cabinetUrl).href } }]] },
    });
  }

  // «Морской бой»: только для группы, по приглашению тоже
  const sea = /^\/(?:sea|start\s+(?:sea(?:_([A-Za-z0-9]{6}))?))(?:\s|$)/.exec(msg.text || "");
  if (sea) {
    if (!(await isMember(uid))) return say(chat, "🔒 Играть в «Морской бой» могут только участники группы.");
    const url = new URL("/sea/", cabinetUrl);
    if (sea[1]) url.searchParams.set("code", sea[1].toUpperCase());
    return say(chat, sea[1] ? "⚓ Вас вызывают на морской бой!" : "⚓ «Морской бой»: с одногруппником или с ИИ.", {
      reply_markup: { inline_keyboard: [[{ text: sea[1] ? "Принять бой" : "Играть", web_app: { url: url.href } }]] },
    });
  }

  if (msg.text && msg.text.startsWith("/start")) {
    const param = msg.text.split(/\s+/)[1] || "";
    if (param.startsWith("app_")) return appLogin(st, msg, param.slice(4));
    if (!(await isMember(uid))) {
      await audit.add(st, "deny", msg.from, "Чужой написал боту /start");
      return say(chat, "🔒 <b>Бот работает только для группы РЭУ-26.256.</b>\n\n<i>Если хотите сделать такого же бота, нажмите кнопку ниже.</i>", {
        parse_mode: "HTML",
        reply_markup: { inline_keyboard: [[{ text: "Сделать бота", url: "https://t.me/laskin01" }]] },
      });
    }
    const rows = [];
    if (process.env.APP_LINK) rows.push([{ text: "📅 Расписание", url: process.env.APP_LINK }]);
    rows.push([{ text: "Личный кабинет", web_app: { url: cabinetUrl } }]);
    rows.push([{ text: "❄️ Зимний город", web_app: { url: new URL("/2027/", cabinetUrl).href } }]);
    // музыкальное приложение: кнопка появляется, только когда в Netlify задано MUSIC_ENABLED=1
    if (process.env.MUSIC_ENABLED === "1") rows.push([{ text: "🎵 Музыка", callback_data: "music:code" }]);
    const hello = `Привет, ${msg.from.first_name || "студент"}! 👋`;
    const j = await say(chat, hello, { reply_markup: { inline_keyboard: rows } });
    if (!j.ok) {
      // например, неподходящая ссылка в APP_LINK: отвечаем хотя бы кнопкой кабинета
      return say(chat, hello, {
        reply_markup: {
          inline_keyboard: [[{ text: "Личный кабинет", web_app: { url: cabinetUrl } }]],
        },
      });
    }
    return j;
  }

  // шаг 1: стикер
  if (msg.sticker) {
    const s = msg.sticker;
    if (!(await isMember(uid))) return say(chat, "Добавлять звуки могут только участники группы.");
    const sounds = await load(st);
    const cur = sounds[s.file_unique_id];
    if (cur && cur.owner !== uid) {
      return say(chat, `У этого стикера уже есть звук, его добавил ${cur.ownerName}. Менять может только автор или админ (через кабинет).`);
    }
    const mine = Object.values(sounds).filter((x) => x.owner === uid).length;
    if (!cur && !isAdmin(uid) && mine >= MAX_PER_USER) {
      return say(chat, `Можно добавить не больше ${MAX_PER_USER} звуков. Удали лишний в кабинете.`);
    }
    await st.setJSON(`pending-${uid}`, {
      uid: s.file_unique_id,
      emoji: s.emoji || "",
      set: s.set_name || "",
      ts: Date.now(),
    });
    return say(
      chat,
      cur
        ? "Звук для этого стикера уже есть. Пришли новое голосовое (или mp3), чтобы заменить."
        : "Принял стикер. Теперь пришли голосовое сообщение (или mp3) для него."
    );
  }

  // шаг 2: голосовое или mp3
  const kind = msg.voice ? "voice" : msg.audio ? "audio" : null;
  if (kind) {
    const file = msg.voice || msg.audio;
    let p = null;
    try {
      p = await st.get(`pending-${uid}`, { type: "json" });
    } catch (e) {
      console.log("pending read failed:", e.message);
    }
    if (!p || Date.now() - p.ts > 10 * 60e3) {
      return say(chat, "Сначала пришли стикер, на который нужен звук.");
    }
    if ((file.duration || 0) > MAX_SECONDS) {
      return say(chat, `Слишком длинно, максимум ${MAX_SECONDS} секунд.`);
    }
    const sounds = await load(st);
    const cur = sounds[p.uid];
    if (cur && cur.owner !== uid) return say(chat, "У этого стикера уже есть звук другого автора.");

    sounds[p.uid] = {
      file_id: file.file_id,
      kind,
      owner: uid,
      ownerName: msg.from.first_name || "?",
      emoji: p.emoji,
      set: p.set,
      ts: Date.now(),
    };
    await save(st, sounds);
    await audit.add(st, "act", msg.from, "Добавил звук на стикер через бота", p.emoji);
    try {
      await st.delete(`pending-${uid}`);
    } catch {}
    return say(chat, `Готово! Стикер ${p.emoji} теперь отвечает этим звуком.`);
  }
}

async function rememberSticker(st, s) {
  let seen = [];
  try {
    seen = (await st.get("seen", { type: "json" })) || [];
  } catch {}
  seen = [
    { uid: s.file_unique_id, thumb: s.thumbnail?.file_id || s.file_id, emoji: s.emoji || "", set: s.set_name || "", ts: Date.now() },
    ...seen.filter((x) => x.uid !== s.file_unique_id),
  ].slice(0, 30);
  try {
    await st.setJSON("seen", seen);
  } catch (e) {
    console.log("seen save failed:", e.message);
  }
}

async function groupSticker(st, msg) {
  console.log("STICKER ID:", msg.sticker.file_unique_id);
  if (String(msg.chat.id) !== String(process.env.CHAT_ID)) return;
  await rememberSticker(st, msg.sticker);
  const s = (await load(st))[msg.sticker.file_unique_id];
  if (!s) return;
  const method = s.kind === "audio" ? "sendAudio" : "sendVoice";
  await tg(method, {
    chat_id: msg.chat.id,
    [s.kind === "audio" ? "audio" : "voice"]: s.file_id,
    reply_to_message_id: msg.message_id,
  });
}

const { getBlock } = require("../../lib/blocks");
const { applyTestMode, realChat } = require("../../lib/testmode");
exports.handler = async (event) => {
  if (event.headers["x-telegram-bot-api-secret-token"] !== process.env.SECRET) {
    return { statusCode: 403, body: "no" };
  }
  cabinetUrl = process.env.CABINET_URL || `https://${event.headers.host}/cabinet/`;
  const upd = JSON.parse(event.body);
  const st = store(event);
  if (upd.callback_query) {
    try {
      if ((await getBlock(st, upd.callback_query.from.id)).all) {
        await tg("answerCallbackQuery", { callback_query_id: upd.callback_query.id, text: "Доступ заблокирован админом", show_alert: true });
        return ok;
      }
      if (upd.callback_query.data === "music:code") await musicCode(st, upd.callback_query);
      else await appCallback(st, upd.callback_query);
    } catch (e) {
      console.log("callback error:", e.message);
      await audit.add(st, "error", upd.callback_query.from, "Ошибка в боте (кнопка)", e.message);
    }
    return ok;
  }
  const msg = upd.message;
  if (!msg) return ok;
  await applyTestMode(st);
  try {
    await require("../../lib/lehi").remember(st, msg.from);
  } catch (e) {
    console.log("lehi remember failed:", e.message);
  }

  try {
    const left = msg.left_chat_member;
    const block = msg.from ? await getBlock(st, msg.from.id) : null;
    // человек вышел или его удалили из группы: сразу чистим базу и ёлку
    if (left && !left.is_bot && String(msg.chat.id) === String(realChat())) {
      if (await require("../../lib/members").purge(st, left.id)) await audit.add(st, "system", left, "Вышел из группы: удалил из базы");
    } else if (block?.all) {
      if (msg.chat.type === "private") await say(msg.chat.id, "🔒 Доступ заблокирован админом.");
    } else if (msg.chat.type === "private") await privateChat(st, msg);
    else if (msg.sticker) await groupSticker(st, msg);
    else if (msg.text && msg.text.startsWith("/")) {
      // команды подгружаем только здесь, чтобы их сбой не ломал остальную работу бота
      await require("../../lib/commands").groupCommand(event, msg);
      await audit.add(st, "act", msg.from, "Команда в группе", msg.text.split(/\s+/)[0]);
    }
  } catch (e) {
    console.log("bot error:", e.message);
    await audit.add(st, "error", msg.from, "Ошибка в боте", e.message);
  }
  return ok;
};
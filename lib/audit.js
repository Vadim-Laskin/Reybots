// логи для админа: кто что сделал и где случилась ошибка
// каждая запись лежит отдельным ключом log/<день по Новосибирску>/<время>-<хвост>, чтобы одновременные записи не затирали друг друга
const PREFIX = "log/";
const KEEP_DAYS = 30;
const PAGE = 100;

const dayOf = (ts) => new Date(ts + 7 * 3600e3).toISOString().slice(0, 10);

// kind: act (действие), login (вход), admin (действие админа), deny (отказ), error (ошибка), system (сам бот: рассылки и задачи)
// запись в лог никогда не должна ломать основное действие
async function add(st, kind, user, text, info = "") {
  try {
    const ts = Date.now();
    const key = `${PREFIX}${dayOf(ts)}/${ts}-${Math.random().toString(36).slice(2, 7)}`;
    await st.setJSON(key, {
      ts,
      kind,
      uid: user?.id || 0,
      name: String(user?.first_name || "").slice(0, 60),
      username: String(user?.username || "").slice(0, 40),
      text: String(text).slice(0, 120),
      info: String(info || "").replace(/\s+/g, " ").trim().slice(0, 300),
    });
  } catch (e) {
    console.log("audit failed:", e.message);
  }
}

// записи за день, свежие сверху; before — ключ последней уже показанной записи
async function list(st, { day, kind, before } = {}) {
  const today = dayOf(Date.now());
  const d = /^\d{4}-\d{2}-\d{2}$/.test(String(day || "")) ? day : today;
  let keys = (await st.list({ prefix: `${PREFIX}${d}/` })).blobs.map((b) => b.key).sort().reverse();
  if (before) keys = keys.filter((k) => k < before);
  const items = [];
  let next = "";
  for (let i = 0; i < keys.length && items.length < PAGE; i += 25) {
    const part = keys.slice(i, i + 25);
    const got = await Promise.all(part.map((k) => st.get(k, { type: "json" }).catch(() => null)));
    for (let j = 0; j < part.length; j++) {
      const x = got[j];
      if (!x || (kind && x.kind !== kind)) continue;
      items.push(x);
      if (items.length === PAGE) {
        if (i + j + 1 < keys.length) next = part[j];
        break;
      }
    }
  }
  return { day: d, today, items, next };
}

// старше месяца удаляем понемногу, когда админ открывает логи
async function cleanup(st) {
  try {
    const oldest = PREFIX + dayOf(Date.now() - KEEP_DAYS * 86400e3);
    const old = (await st.list({ prefix: PREFIX })).blobs.map((b) => b.key).filter((k) => k < oldest).slice(0, 100);
    await Promise.all(old.map((k) => st.delete(k).catch(() => {})));
  } catch (e) {
    console.log("audit cleanup failed:", e.message);
  }
}

// задача по расписанию: любой необработанный сбой попадает в логи и пробрасывается дальше, как раньше
const wrap = (name, fn) => async (event, ctx) => {
  try {
    return await fn(event, ctx);
  } catch (e) {
    await add(require("./natk").store(event), "error", null, `Сбой задачи: ${name}`, e.message);
    throw e;
  }
};

module.exports = { add, list, cleanup, dayOf, wrap };

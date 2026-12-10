// Правила «Бункера». Чистые функции над объектом игры: без сети и хранилища.
import { randomInt } from "node:crypto";
import { LABELS, DECKS, SPECIALS, CATASTROPHES, FEATURES, builtin } from "./cards.mjs";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 16;
export const ROUNDS = 5;
export const NICK_MAX = 24;
// общая коллекция своих карт: пять колод, до 60 штук в каждой, до 60 символов в карте
export const CUSTOM_KEYS = ["profession", "bio", "health", "phobia", "hobby", "baggage", "fact", "catastrophe"];
export const LIB_MAX = 60;
export const CARD_MAX = 60;
export const CARD_LIMIT = { catastrophe: 160 };
export const cardMax = (key) => CARD_LIMIT[key] || CARD_MAX;

export class GameError extends Error {}
const fail = (m) => { throw new GameError(m); };

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pick = (list) => list[randomInt(list.length)];

export const cleanNick = (s) =>
  [...String(s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim()].slice(0, NICK_MAX).join("").trim();

export const cleanCard = (s, key) =>
  [...String(s ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim()].slice(0, cardMax(key)).join("").trim();

// ник по умолчанию из Telegram: имя и фамилия, иначе username
export const tgNick = (u) =>
  cleanNick([u.first_name, u.last_name].filter(Boolean).join(" ")) || cleanNick(u.username) || "Игрок";

const find = (g, id) => g.players.find((p) => p.id === id);
const alive = (g) => g.players.filter((p) => !p.out);
const taken = (g, nick, self) => g.players.some((p) => p.id !== self && p.nick.toLowerCase() === nick.toLowerCase());

function freeNick(g, nick, self) {
  let n = nick;
  for (let i = 2; taken(g, n, self); i++) n = `${[...nick].slice(0, NICK_MAX - 3).join("")} ${i}`;
  return n;
}

// сколько человек выбывает в каждом из пяти раундов: сначала заполняем поздние раунды
export function voteSchedule(players) {
  const out = players - Math.floor(players / 2);
  const s = Array(ROUNDS).fill(0);
  for (let i = 0; i < out; i++) s[ROUNDS - 1 - (i % ROUNDS)]++;
  return s;
}

export function newGame(code, user, nick) {
  return {
    code, host: user.id, status: "lobby", step: 0,
    players: [{ id: user.id, nick: nick || tgNick(user) }],
    log: [], upd: Date.now(),
  };
}

const log = (g, text) => { g.log = [...g.log, text].slice(-30); };

function start(g, lib) {
  const n = g.players.length;
  if (n < MIN_PLAYERS) fail(`Нужно минимум ${MIN_PLAYERS} игрока`);
  // встроенные карты и общая коллекция игроков перемешаны в одну колоду, отключённые в настройках лобби убраны
  const off = g.settings?.off || {};
  const on = (k, list) => list.filter((t) => !(off[k] || []).includes(t));
  const decks = Object.fromEntries(Object.entries(DECKS).map(([k, v]) => [k, shuffle(on(k, [...v, ...(lib?.[k] || [])]))]));
  for (const k of Object.keys(LABELS)) {
    if (k !== "bio" && decks[k].length < n) fail(`В настройках лобби колода «${LABELS[k]}» слишком мала: включено ${decks[k].length}, нужно не меньше ${n}`);
  }
  const cats = on("catastrophe", [...CATASTROPHES, ...(lib?.catastrophe || [])]);
  if (!cats.length) fail("В настройках лобби отключены все катастрофы");
  // обычная биология «пол, возраст» или, с шансом, забавная карта из колоды биологий
  const bios = shuffle(on("bio", [...DECKS.bio, ...(lib?.bio || [])]));
  const bioOf = () => (bios.length && randomInt(100) < 30 ? bios.pop() : `${pick(["Мужчина", "Женщина"])}, ${18 + randomInt(58)} лет`);
  const specials = shuffle(Array.from({ length: n }, (_, i) => SPECIALS[i % SPECIALS.length].id));
  g.players = g.players.map((p, i) => ({
    id: p.id,
    nick: p.nick,
    cards: {
      profession: decks.profession[i],
      bio: bioOf(),
      health: decks.health[i],
      phobia: decks.phobia[i],
      hobby: decks.hobby[i],
      baggage: decks.baggage[i],
      fact: decks.fact[i],
    },
    open: [],
    special: specials[i],
  }));
  Object.assign(g, {
    status: "playing", round: 1, phase: "intro",
    places: Math.floor(n / 2),
    schedule: voteSchedule(n),
    catastrophe: pick(cats),
    features: shuffle(FEATURES).slice(0, ROUNDS),
    votes: {}, candidates: null, revote: false, pending: 0, lastOut: null, lastVote: null,
    log: [],
  });
  g.step++;
}

function openCard(g, p, key) {
  p.open.push(key);
  p.openedIn = g.round;
}

function newVoting(g) {
  g.votes = {};
  g.candidates = null;
  g.revote = false;
  g.step++;
}

function finish(g) {
  g.status = "finished";
  g.pending = 0;
  g.votes = {};
  g.step++;
  log(g, `Бункер закрыт. Внутри: ${alive(g).map((p) => p.nick).join(", ")}.`);
}

function nextRound(g) {
  if (g.round >= ROUNDS || alive(g).length <= g.places) return finish(g);
  g.round++;
  g.phase = "reveal";
  newVoting(g);
}

// против кого можно голосовать
function targets(g) {
  const base = alive(g).filter((p) => !g.candidates || g.candidates.includes(p.id));
  const open = base.filter((p) => p.immune !== g.round);
  return (open.length ? open : base).map((p) => p.id);
}
// голосуют только те, кто ещё в игре: изгнанный голосовать не может
const voters = (g) => alive(g).map((p) => p.id);

function eliminate(g, p) {
  p.out = true;
  g.lastOut = p.id;
  g.pending--;
  log(g, `Раунд ${g.round}: изгнан(а) ${p.nick}.`);
}

function tally(g) {
  const ok = targets(g);
  const score = new Map();
  const can = voters(g);
  for (const [voter, target] of Object.entries(g.votes)) {
    if (!ok.includes(target) || !can.includes(Number(voter))) continue;
    const v = find(g, Number(voter));
    score.set(target, (score.get(target) || 0) + (v.double === g.round ? 2 : 1));
  }
  if (!score.size) fail("Пока никто не проголосовал");
  const max = Math.max(...score.values());
  let top = [...score].filter(([, n]) => n === max).map(([id]) => id);
  g.voteSeq = (g.voteSeq || 0) + 1;
  g.lastVote = { id: g.voteSeq, round: g.round, kind: top.length > 1 ? (g.revote ? "coin" : "revote") : "out", rows: [...score].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ nick: find(g, id).nick, n })), out: null, outId: null };
  if (top.length > 1 && !g.revote) {
    newVoting(g);
    g.candidates = top;
    g.revote = true;
    log(g, `Раунд ${g.round}: ничья, переголосование.`);
    return;
  }
  if (top.length > 1) log(g, `Раунд ${g.round}: снова ничья, решил жребий.`);
  const gone = find(g, pick(top));
  eliminate(g, gone);
  g.lastVote.out = gone.nick;
  g.lastVote.outId = gone.id;
  if (g.pending > 0) newVoting(g);
  else nextRound(g);
}

function next(g) {
  if (g.phase === "intro") { g.phase = "reveal"; g.step++; return; }
  if (g.phase === "vote") return tally(g);
  // в первом раунде профессию открывают все, даже если не успели нажать
  if (g.round === 1) for (const p of alive(g)) if (!p.open.includes("profession")) openCard(g, p, "profession");
  const count = g.schedule[g.round - 1];
  if (!count) return nextRound(g);
  g.phase = "vote";
  g.pending = count;
  newVoting(g);
}

// ведущий убрал игрока посреди партии: мест столько же, значит голосованием выбывает на одного меньше
function removeMidGame(g, p) {
  if (p.out) fail("Этот игрок уже выбыл");
  p.out = true;
  log(g, `Раунд ${g.round}: ${p.nick} покинул(а) игру.`);
  let later = ROUNDS - 1;
  const from = g.phase === "vote" ? g.round : g.round - 1;
  while (later >= from && !g.schedule[later]) later--;
  if (later >= from) g.schedule[later]--;
  else if (g.pending > 0) { g.schedule[g.round - 1]--; g.pending--; }
  if (alive(g).length <= g.places) return finish(g);
  if (g.phase === "vote") {
    if (g.pending > 0) newVoting(g);
    else nextRound(g);
  }
}

const SWAP_KEYS = ["baggage", "profession", "fact"];

function useSpecial(g, p, a = {}) {
  if (p.specialUsed) fail("Особая карта уже разыграна");
  const s = SPECIALS.find((x) => x.id === p.special);
  if (s.id === "immunity") {
    p.immune = g.round;
    for (const [v, t] of Object.entries(g.votes)) if (t === p.id) delete g.votes[v];
  } else if (s.id === "double") p.double = g.round;
  else if (s.id === "swap") {
    const t = find(g, a.id);
    if (!t || t.out || t.id === p.id) fail("Выберите другого игрока, который ещё в игре");
    if (!SWAP_KEYS.includes(a.key)) fail("Обменять можно багаж, профессию или факт");
    const k = a.key, mine = p.open.includes(k), theirs = t.open.includes(k);
    [p.cards[k], t.cards[k]] = [t.cards[k], p.cards[k]];
    // карта переходит вместе с тем, открыта она или нет
    p.open = p.open.filter((x) => x !== k); t.open = t.open.filter((x) => x !== k);
    if (theirs) p.open.push(k);
    if (mine) t.open.push(k);
    p.specialUsed = true;
    log(g, `Раунд ${g.round}: ${p.nick} меняется с ${t.nick} картой «${LABELS[k]}».`);
    return;
  }
  else {
    const used = g.players.map((x) => x.cards[s.id]);
    const off = g.settings?.off?.[s.id] || [];
    const pool = DECKS[s.id].filter((c) => !off.includes(c));
    const free = pool.filter((c) => !used.includes(c));
    p.cards[s.id] = pick(free.length ? free : pool.length ? pool : DECKS[s.id]);
  }
  p.specialUsed = true;
  log(g, `Раунд ${g.round}: ${p.nick} разыгрывает карту «${s.title}».`);
}

// тестовые боты (отрицательный id), чтобы ведущий мог проверить игру один: сами открывают карты и голосуют
const isBot = (p) => p.id < 0;

function botsAct(g) {
  if (g.status !== "playing") return;
  for (const p of g.players.filter(isBot)) {
    if (g.phase === "reveal") {
      if (p.openedIn === g.round) continue;
      const hidden = Object.keys(LABELS).filter((k) => !p.open.includes(k));
      if (hidden.length) openCard(g, p, g.round === 1 ? "profession" : pick(hidden));
    } else if (g.phase === "vote" && voters(g).includes(p.id) && g.votes[p.id] === undefined) {
      const t = targets(g).filter((id) => id !== p.id);
      if (t.length) g.votes[p.id] = pick(t);
    }
  }
}

// одно действие игрока; меняет g. Возвращает false, если игру надо удалить
export function apply(g, user, a) {
  const keep = act(g, user, a);
  if (keep) botsAct(g);
  return keep;
}

function act(g, user, a) {
  const me = find(g, user.id);
  const host = g.host === user.id;
  const needHost = () => host || fail("Это может только ведущий");
  const needPlaying = () => g.status === "playing" || fail("Игра сейчас не идёт");
  const fresh = () => a.step === g.step || fail("Экран устарел, попробуйте ещё раз");

  if (a.type === "join") {
    if (me) return true;
    if (g.status !== "lobby") fail("Игра уже началась");
    if (g.players.length >= MAX_PLAYERS) fail("В игре нет свободных мест");
    g.players.push({ id: user.id, nick: freeNick(g, a.nick || tgNick(user), user.id) });
    return true;
  }
  if (!me) fail("Вы не участвуете в этой игре");

  switch (a.type) {
    case "nick": {
      if (g.status === "playing") fail("Во время игры ник менять нельзя");
      const nick = cleanNick(a.nick);
      if (!nick) fail("Ник не может быть пустым");
      if (taken(g, nick, me.id)) fail("Такой ник уже занят");
      me.nick = nick;
      break;
    }
    case "leave":
      if (g.status === "playing") fail("Во время партии выйти нельзя, попросите ведущего убрать вас");
      g.players = g.players.filter((p) => p.id !== me.id);
      if (g.players.every(isBot)) return false;
      if (host) g.host = g.players.find((p) => !isBot(p)).id;
      break;
    case "settings": {
      needHost();
      if (g.status !== "lobby") fail("Настройки меняются только в лобби");
      const src = a.off && typeof a.off === "object" && !Array.isArray(a.off) ? a.off : {};
      const off = {};
      for (const k of CUSTOM_KEYS) {
        const list = Array.isArray(src[k]) ? src[k] : [];
        const clean = [...new Set(list.slice(0, 400).map((t) => cleanCard(t, k)).filter(Boolean))];
        if (clean.length) off[k] = clean;
      }
      g.settings = { off };
      break;
    }
    case "kick": {
      needHost();
      const p = find(g, a.id);
      if (!p || p.id === me.id) fail("Нельзя убрать этого игрока");
      if (g.status === "playing") removeMidGame(g, p);
      else g.players = g.players.filter((x) => x.id !== p.id);
      break;
    }
    case "addbot": {
      needHost();
      if (g.status !== "lobby") fail("Игра уже началась");
      if (g.players.length >= MAX_PLAYERS) fail("В игре нет свободных мест");
      const id = Math.min(0, ...g.players.map((p) => p.id)) - 1;
      g.players.push({ id, nick: freeNick(g, `Бот ${-id}`, id) });
      break;
    }
    case "start":
      needHost();
      if (g.status !== "lobby") fail("Игра уже началась");
      start(g, a.lib);
      break;
    case "reveal":
      needPlaying(); fresh();
      if (g.phase !== "reveal") fail("Сейчас открывать карты нельзя");
      if (me.openedIn === g.round) fail("В этом раунде карта уже открыта");
      if (!Object.hasOwn(LABELS, a.key) || me.open.includes(a.key)) fail("Эту карту открыть нельзя");
      if (g.round === 1 && a.key !== "profession") fail("В первом раунде открывают профессию");
      openCard(g, me, a.key);
      break;
    case "special":
      needPlaying(); fresh();
      if (me.out) fail("Вы изгнаны");
      if (g.phase === "intro") fail("Игра ещё не началась");
      useSpecial(g, me, a);
      break;
    case "vote":
      needPlaying(); fresh();
      if (g.phase !== "vote") fail("Голосование ещё не началось");
      if (!voters(g).includes(me.id)) fail("Изгнанные игроки не голосуют");
      if (a.id === me.id) fail("За себя голосовать нельзя");
      if (!targets(g).includes(a.id)) fail("Против этого игрока сейчас голосовать нельзя");
      g.votes[me.id] = a.id;
      break;
    case "next":
      needHost(); needPlaying(); fresh();
      next(g);
      break;
    case "again":
      needHost();
      if (g.status !== "finished") fail("Партия ещё не закончена");
      g.players = g.players.map((p) => ({ id: p.id, nick: p.nick }));
      g.status = "lobby";
      g.log = [];
      g.step++;
      break;
    default:
      fail("Неизвестное действие");
  }
  return true;
}

// то, что можно показать конкретному игроку: чужие закрытые карты и чужие голоса не уходят
// взгляд администратора со стороны: видны все карты и все голоса. Игры не меняет и нигде не отмечается
export function spectate(g) {
  const out = view(g, null);
  out.spy = true;
  out.votes = g.votes || {};
  out.players = g.players.map((p, i) => {
    const s = SPECIALS.find((x) => x.id === p.special);
    return { ...out.players[i], cards: p.cards || {}, bot: isBot(p), special: s && { title: s.title, used: !!p.specialUsed } };
  });
  return out;
}

export function view(g, uid) {
  const me = find(g, uid);
  const playing = g.status === "playing";
  const done = g.status === "finished";
  const out = {
    code: g.code, status: g.status, step: g.step, me: uid, host: g.host,
    min: MIN_PLAYERS, max: MAX_PLAYERS, labels: LABELS, log: g.log,
    cardMax: CARD_MAX, cardLimit: CARD_LIMIT, customKeys: CUSTOM_KEYS, libMax: LIB_MAX,
    players: g.players.map((p) => ({
      id: p.id, nick: p.nick, out: !!p.out,
      cards: p.cards ? Object.fromEntries(Object.entries(p.cards).filter(([k]) => done || p.id === uid || p.open.includes(k))) : {},
      open: p.open || [],
      voted: playing && g.phase === "vote" && g.votes[p.id] !== undefined,
      immune: playing && p.immune === g.round,
    })),
  };
  if (g.status === "lobby") {
    const off = g.settings?.off || {};
    out.settings = { offCount: Object.values(off).reduce((n, l) => n + l.length, 0) };
    if (uid === g.host) {
      out.settings.off = off;
      out.pool = Object.fromEntries(CUSTOM_KEYS.map((k) => [k, builtin(k)]));
    }
    return out;
  }
  Object.assign(out, {
    round: g.round, rounds: ROUNDS, phase: g.phase, places: g.places, schedule: g.schedule,
    catastrophe: g.catastrophe, catastropheId: CATASTROPHES.indexOf(g.catastrophe), features: g.features.slice(0, done ? ROUNDS : g.round),
    pending: g.pending, revote: g.revote, lastVote: g.lastVote,
  });
  if (me) {
    const s = SPECIALS.find((x) => x.id === me.special);
    out.my = {
      special: s && { id: s.id, title: s.title, text: s.text, used: !!me.specialUsed },
      opened: me.openedIn === g.round,
      vote: g.votes[uid] ?? null,
      canVote: playing && g.phase === "vote" && voters(g).includes(uid),
      targets: playing && g.phase === "vote" ? targets(g).filter((id) => id !== uid) : [],
    };
  }
  return out;
}

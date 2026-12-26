// Правила «Морского боя»: расстановка, выстрелы, арсенал и игра компьютера. Без сети и хранилища.
export const N = 10;
export const FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
// max: сколько штук можно взять в один бой
export const ITEMS = {
  radar: { price: 40, max: 2 },
  torpedo: { price: 60, max: 2 },
  bomber: { price: 90, max: 2 },
  atomic: { price: 250, max: 1 },
  mine: { price: 30, max: 3 },
  pvo: { price: 70, max: 1 },
};
export const REWARD = { pvp: { win: 100, lose: 25 }, hard: { win: 60, lose: 10 }, easy: { win: 30, lose: 5 } };
export const AI_ID = -1;
export const IDLE_MS = 5 * 60 * 1000; // после стольких минут без хода соперника можно забрать победу
const MIN_SHOTS = 10; // бой короче этого не оплачивается, чтобы монеты не накручивали сдачей

export class GameError extends Error {}

const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

export const cellsOf = (s) => Array.from({ length: s.len }, (_, k) => (s.y + (s.dir ? k : 0)) * N + s.x + (s.dir ? 0 : k));

function around(cells) {
  const out = new Set();
  for (const c of cells)
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = (c % N) + dx, y = Math.floor(c / N) + dy;
        if (inside(x, y)) out.add(y * N + x);
      }
  return out;
}

const fits = (s, taken) =>
  inside(s.x, s.y) && inside(s.x + (s.dir ? 0 : s.len - 1), s.y + (s.dir ? s.len - 1 : 0)) && cellsOf(s).every((c) => !taken.has(c));

export function randomFleet() {
  for (;;) {
    const ships = [], taken = new Set();
    for (const len of FLEET) {
      for (let i = 0; i < 200; i++) {
        const s = { x: rnd(N), y: rnd(N), len, dir: rnd(2) };
        if (!fits(s, taken)) continue;
        ships.push(s);
        for (const c of around(cellsOf(s))) taken.add(c);
        break;
      }
    }
    if (ships.length === FLEET.length) return ships;
  }
}

export function cleanFleet(list) {
  const bad = () => new GameError("Корабли расставлены неверно: они не должны касаться друг друга");
  if (!Array.isArray(list) || list.length !== FLEET.length) throw bad();
  const taken = new Set();
  const ships = list.map((r) => {
    const s = { x: Number(r?.x), y: Number(r?.y), len: Number(r?.len), dir: r?.dir ? 1 : 0 };
    if (![s.x, s.y, s.len].every(Number.isInteger) || !FLEET.includes(s.len) || !fits(s, taken)) throw bad();
    for (const c of around(cellsOf(s))) taken.add(c);
    return s;
  });
  if (ships.map((s) => s.len).sort().join() !== [...FLEET].sort().join()) throw bad();
  return ships;
}

const newSide = (id, name) => ({ id, name, ready: false, ships: [], mines: [], pvo: null, arms: {}, shots: {}, seen: {}, skip: false });

export function newGame(code, user, ai) {
  const g = { code, ai: ai || null, status: "waiting", players: [newSide(user.id, user.name)], turn: 0, log: [], seq: 0, shots: 0, winner: null, upd: Date.now(), moveAt: Date.now() };
  if (ai) {
    const bot = newSide(AI_ID, ai === "hard" ? "Адмирал ИИ" : "Юнга ИИ");
    bot.ships = cleanFleet(randomFleet());
    bot.ready = true;
    const busy = new Set(bot.ships.flatMap(cellsOf));
    const free = [...Array(N * N).keys()].filter((c) => !busy.has(c));
    if (ai === "hard") {
      bot.mines = [free.splice(rnd(free.length), 1)[0]];
      bot.arms = { bomber: 1, torpedo: 1 };
    }
    g.players.push(bot);
    g.status = "placing";
  }
  return g;
}

export function join(g, user) {
  if (g.players.some((p) => p.id === user.id)) return;
  if (g.status !== "waiting") throw new GameError("В этой игре уже есть два игрока");
  g.players.push(newSide(user.id, user.name));
  g.status = "placing";
}

const sideOf = (g, id) => {
  const i = g.players.findIndex((p) => p.id === id);
  if (i < 0) throw new GameError("Вы не участвуете в этой игре");
  return i;
};

// items: что взято в бой из запасов; мины и ПВО приходят вместе с клетками
export function ready(g, id, { ships, mines = [], pvo = null, arms = {} }) {
  const i = sideOf(g, id), p = g.players[i];
  if (g.status !== "placing" && g.status !== "waiting") throw new GameError("Бой уже идёт");
  if (p.ready) throw new GameError("Вы уже готовы");
  p.ships = cleanFleet(ships);
  const busy = new Set(p.ships.flatMap(cellsOf));
  const free = (c) => Number.isInteger(c) && c >= 0 && c < N * N && !busy.has(c) && (busy.add(c), true);
  if (!Array.isArray(mines) || mines.length > ITEMS.mine.max || !mines.every(free)) throw new GameError("Мины ставятся только на пустые клетки");
  if (pvo !== null && !free(pvo)) throw new GameError("ПВО ставится только на пустую клетку");
  p.mines = [...mines];
  p.pvo = pvo;
  p.arms = {};
  for (const k of ["radar", "torpedo", "bomber", "atomic"]) {
    const n = Number(arms[k]) || 0;
    if (!Number.isInteger(n) || n < 0 || n > ITEMS[k].max) throw new GameError("Слишком много оружия для одного боя");
    if (n) p.arms[k] = n;
  }
  p.ready = true;
  if (g.players.length === 2 && g.players.every((x) => x.ready)) {
    g.status = "battle";
    g.turn = g.ai ? 0 : rnd(2);
    g.moveAt = Date.now();
  }
}

// что из взятого не израсходовано — вернётся в запасы после боя
export function leftovers(p) {
  if (!p.ready) return {};
  const out = { ...p.arms };
  if (p.mines.length) out.mine = p.mines.length;
  if (p.pvo !== null) out.pvo = 1;
  return out;
}

const sunk = (side, ship) => cellsOf(ship).every((c) => side.shots[c] === "hit");
const alive = (side) => side.ships.filter((s) => !sunk(side, s));

function event(g, e) {
  g.log.push({ n: ++g.seq, ...e });
  if (g.log.length > 30) g.log.shift();
}

function finish(g, winner, why) {
  g.status = "over";
  g.winner = winner;
  g.why = why;
}

function passTurn(g) {
  const next = 1 - g.turn;
  if (g.players[next].skip) g.players[next].skip = false;
  else g.turn = next;
}

// один удар по клетке поля соперника
function strike(def, c) {
  if (def.shots[c]) return "old";
  const ship = def.ships.find((s) => cellsOf(s).includes(c));
  if (!ship) {
    def.shots[c] = "miss";
    return "miss";
  }
  def.shots[c] = "hit";
  if (!sunk(def, ship)) return "hit";
  // вокруг потопленного корабля никого быть не может
  for (const a of around(cellsOf(ship))) {
    if (def.shots[a]) continue;
    def.shots[a] = "miss";
    def.mines = def.mines.filter((m) => m !== a);
    if (def.pvo === a) def.pvo = null;
  }
  return "sunk";
}

export function areaCells(weapon, c) {
  const x = c % N, y = Math.floor(c / N);
  let d = [];
  if (weapon === "radar") for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) d.push([i, j]);
  if (weapon === "bomber") d = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  if (weapon === "atomic") for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) d.push([i, j]);
  return d.filter(([i, j]) => inside(x + i, y + j)).map(([i, j]) => (y + j) * N + x + i);
}

export function fire(g, id, { weapon = "shot", cell, right = false }) {
  if (g.status !== "battle") throw new GameError("Бой сейчас не идёт");
  const i = sideOf(g, id);
  if (i !== g.turn) throw new GameError("Сейчас ход соперника");
  const me = g.players[i], def = g.players[1 - i];
  if (!Number.isInteger(cell) || cell < 0 || cell >= N * N) throw new GameError("Нет такой клетки");
  if (weapon !== "shot" && !(Object.hasOwn(me.arms, weapon) && me.arms[weapon] > 0)) throw new GameError("Этого оружия не осталось");
  if (weapon === "shot" && def.shots[cell]) throw new GameError("Сюда уже стреляли");
  const spend = () => { if (weapon !== "shot" && !--me.arms[weapon]) delete me.arms[weapon]; };
  const done = (e) => {
    event(g, { by: i, weapon, ...e });
    g.shots++;
    g.moveAt = Date.now();
  };

  if (weapon === "radar") {
    spend();
    const busy = new Set(def.ships.flatMap(cellsOf));
    for (const c of areaCells("radar", cell)) if (!def.shots[c]) me.seen[c] = busy.has(c) ? 1 : 0;
    event(g, { by: i, weapon, cells: areaCells("radar", cell), res: "scan" });
    g.moveAt = Date.now();
    return;
  }

  let cells = [cell];
  if (weapon === "torpedo") {
    // идёт по строке, пока во что-нибудь не врежется
    const y = Math.floor(cell / N);
    const busy = new Set(def.ships.flatMap(cellsOf));
    cells = [];
    for (let k = 0; k < N; k++) {
      const c = y * N + (right ? N - 1 - k : k);
      if (def.shots[c]) continue;
      cells.push(c);
      if (busy.has(c) || def.mines.includes(c)) break;
    }
    if (!cells.length) throw new GameError("В этой строке уже всё проверено");
  }
  if (weapon === "bomber" || weapon === "atomic") {
    cells = areaCells(weapon, cell);
    if (cells.every((c) => def.shots[c])) throw new GameError("Здесь уже всё проверено");
    if (def.pvo !== null && cells.some((c) => Math.abs(Math.floor(c / N) - Math.floor(def.pvo / N)) <= 2)) {
      spend();
      def.shots[def.pvo] = "pvo";
      const at = def.pvo;
      def.pvo = null;
      done({ cells: [at], res: "shotdown" });
      return passTurn(g);
    }
  }
  spend();

  let res = "miss", mine = false;
  const touched = [];
  for (const c of cells) {
    if (def.shots[c]) continue;
    touched.push(c);
    if (def.mines.includes(c)) {
      def.mines = def.mines.filter((m) => m !== c);
      // бомбы мину просто уничтожают, выстрел и торпеда на ней подрываются
      if (weapon === "shot" || weapon === "torpedo") {
        def.shots[c] = "mine";
        mine = true;
        continue;
      }
    }
    if (def.pvo === c) def.pvo = null;
    const r = strike(def, c);
    if (r === "sunk") res = "sunk";
    else if (r === "hit" && res !== "sunk") res = "hit";
  }
  done({ cells: touched, res: mine ? "mine" : res });
  if (!alive(def).length) return finish(g, i, "fleet");
  if (mine) {
    me.skip = true;
    passTurn(g);
  } else if (res === "miss") passTurn(g);
}

export function surrender(g, id) {
  const i = sideOf(g, id);
  if (g.status === "battle") finish(g, 1 - i, "surrender");
  else if (g.status !== "over") finish(g, null, "cancel");
}

export function claim(g, id) {
  const i = sideOf(g, id);
  if (g.status !== "battle" || g.turn === i || g.ai || Date.now() - g.moveAt < IDLE_MS) throw new GameError("Пока рано: дайте сопернику сходить");
  finish(g, i, "timeout");
}

// сколько монет кому положено после боя
export function prize(g, i) {
  if (g.status !== "over" || g.winner === null || g.shots < MIN_SHOTS) return 0;
  return REWARD[g.ai || "pvp"][g.winner === i ? "win" : "lose"];
}

/* ---------- компьютер: знает только то, что видел бы человек на его месте ---------- */

function aiTarget(def, smart) {
  const open = [...Array(N * N).keys()].filter((c) => !def.shots[c]);
  const wreck = new Set(def.ships.filter((s) => sunk(def, s)).flatMap(cellsOf));
  const hits = Object.keys(def.shots).map(Number).filter((c) => def.shots[c] === "hit" && !wreck.has(c));
  if (hits.length && (smart || Math.random() < 0.6)) {
    const line = hits.length > 1 ? (Math.floor(hits[0] / N) === Math.floor(hits[1] / N) ? "h" : "v") : "";
    const near = [];
    for (const c of hits)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (smart && line && (line === "h" ? dy : dx)) continue;
        const x = (c % N) + dx, y = Math.floor(c / N) + dy;
        if (inside(x, y) && !def.shots[y * N + x]) near.push(y * N + x);
      }
    if (near.length) return pick(near);
  }
  if (!smart) return pick(open);
  // где чаще всего может стоять уцелевший корабль
  const blocked = new Set(Object.keys(def.shots).map(Number));
  const heat = new Array(N * N).fill(0);
  for (const { len } of alive(def))
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++)
        for (let dir = 0; dir < 2; dir++) {
          const s = { x, y, len, dir };
          if (fits(s, blocked)) for (const c of cellsOf(s)) heat[c]++;
        }
  const top = Math.max(...open.map((c) => heat[c]));
  return pick(open.filter((c) => heat[c] >= top * 0.85));
}

export function aiPlay(g) {
  if (!g.ai) return;
  for (let guard = 0; guard < 150 && g.status === "battle" && g.players[g.turn].id === AI_ID; guard++) {
    const bot = g.players[g.turn], def = g.players[1 - g.turn];
    const cell = aiTarget(def, g.ai === "hard");
    let weapon = "shot";
    if (g.shots > 12 && Math.random() < 0.08) weapon = bot.arms.bomber ? "bomber" : bot.arms.torpedo ? "torpedo" : "shot";
    fire(g, AI_ID, { weapon, cell, right: Math.random() < 0.5 });
  }
}

/* ---------- что видит игрок: чужие целые корабли, мины и ПВО не отдаются ---------- */

export function view(g, id) {
  const i = sideOf(g, id), me = g.players[i], op = g.players[1 - i];
  return {
    code: g.code, ai: g.ai, status: g.status, you: i, turn: g.turn, seq: g.seq, log: g.log, why: g.why || null,
    won: g.status === "over" && g.winner !== null ? g.winner === i : null,
    prize: prize(g, i),
    idle: g.status === "battle" && !g.ai && g.turn !== i ? Math.max(0, IDLE_MS - (Date.now() - g.moveAt)) : null,
    me: { name: me.name, ready: me.ready, ships: me.ships, shots: me.shots, mines: me.mines, pvo: me.pvo, arms: me.arms, seen: me.seen },
    op: op && {
      name: op.name, ready: op.ready, shots: op.shots,
      ships: g.status === "over" ? op.ships : op.ships.filter((s) => sunk(op, s)),
    },
  };
}

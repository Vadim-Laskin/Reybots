// Сервер «Зимнего города»: пересылает игрокам положение друг друга и голос.
// Ничего не сохраняет. Запускается отдельно от Netlify (см. README.md).
const http = require("http");
const { WebSocketServer } = require("ws");

const MAX_PLAYERS = 40;
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" });
  res.end(`city ok, players: ${wss.clients.size}`);
});
const wss = new WebSocketServer({ server, maxPayload: 4096 });
let nextId = 1;

const send = (ws, msg) => {
  // медленному телефону не копим очередь: пропускаем кадр
  if (ws.readyState === 1 && ws.bufferedAmount < 64 * 1024) ws.send(msg);
};
const others = (me, msg) => { for (const ws of wss.clients) if (ws !== me) send(ws, msg); };

const num = (v) => (Number.isFinite(v) ? v : 0);
// пропускаем только поля, которые знает игра
const clean = (d) => d && Array.isArray(d.p) ? {
  p: d.p.slice(0, 4).map(num),
  n: String(d.n || "Гость").slice(0, 14),
  s: Array.isArray(d.s) ? d.s.slice(0, 7).map(num) : [],
  w: num(d.w),
} : null;

wss.on("connection", (ws) => {
  if (wss.clients.size > MAX_PLAYERS) return ws.close(1013, "full");
  ws.id = String(nextId++);
  ws.alive = true;
  ws.budget = 60;
  ws.on("pong", () => { ws.alive = true; });
  ws.on("error", () => {});
  for (const o of wss.clients) if (o !== ws && o.state) send(ws, JSON.stringify({ t: "p", id: o.id, d: o.state }));

  ws.on("message", (raw) => {
    if (--ws.budget < 0) return; // слишком часто
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m?.t === "p") {
      const d = clean(m.d);
      if (!d) return;
      ws.state = d;
      others(ws, JSON.stringify({ t: "p", id: ws.id, d }));
    } else if (m?.t === "v" && ws.state && typeof m.a === "string" && m.a.length <= 3000) {
      others(ws, JSON.stringify({ t: "v", id: ws.id, a: m.a }));
    }
  });
  ws.on("close", () => others(ws, JSON.stringify({ t: "bye", id: ws.id })));
});

setInterval(() => { for (const ws of wss.clients) ws.budget = 60; }, 1000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20000);

server.listen(process.env.PORT || 8080, () => console.log("city server started"));

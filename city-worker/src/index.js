
import { DurableObject } from "cloudflare:workers";

const MAX_PLAYERS = 40;
const MAX_MESSAGE_LENGTH = 4096;
const MAX_VOICE_LENGTH = 3000;

function send(socket, data) {
  try {
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(data));
    }
  } catch {
    // Игнорируем отключившиеся соединения.
  }
}

function cleanPresence(value) {
  if (!value || !Array.isArray(value.p)) return null;

  const number = (v) =>
    Number.isFinite(v) ? Math.max(-100, Math.min(100, v)) : 0;

  return {
    p: value.p.slice(0, 4).map(number),
    n: String(value.n || "Гость").slice(0, 14),
    s: Array.isArray(value.s) ? value.s.slice(0, 7).map(number) : [],
    w: number(value.w)
  };
}

export class CityRoom extends DurableObject {
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response(
        `city ok, players: ${this.ctx.getWebSockets().length}`,
        { headers: { "Content-Type": "text/plain; charset=utf-8" } }
      );
    }

    const sockets = this.ctx.getWebSockets();

    if (sockets.length >= MAX_PLAYERS) {
      return new Response("Город заполнен. Попробуй позже.", {
        status: 503
      });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    server.serializeAttachment({
      id: crypto.randomUUID(),
      state: null,
      windowStart: Date.now(),
      budget: 60,
      removed: false
    });

    this.ctx.acceptWebSocket(server);

    for (const peer of this.ctx.getWebSockets()) {
      if (peer === server) continue;

      const data = peer.deserializeAttachment();

      if (data?.state) {
        send(server, { t: "p", id: data.id, d: data.state });
      }
    }

    return new Response(null, {
      status: 101,
      webSocket: client
    });
  }

  webSocketMessage(socket, rawMessage) {
    let attachment;

    try {
      attachment = socket.deserializeAttachment() || {};
    } catch {
      return;
    }

    const now = Date.now();

    if (now - (attachment.windowStart || 0) >= 1000) {
      attachment.windowStart = now;
      attachment.budget = 60;
    }

    attachment.budget = (attachment.budget ?? 60) - 1;

    if (attachment.budget < 0) return;

    let raw = rawMessage;

    if (raw instanceof ArrayBuffer) {
      if (raw.byteLength > MAX_MESSAGE_LENGTH) return;
      raw = new TextDecoder().decode(raw);
    } else if (
      typeof raw !== "string" ||
      raw.length > MAX_MESSAGE_LENGTH
    ) {
      return;
    }

    let message;

    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }

    if (message?.t === "p") {
      const state = cleanPresence(message.d);
      if (!state) return;

      attachment.state = state;
      socket.serializeAttachment(attachment);

      for (const peer of this.ctx.getWebSockets()) {
        if (peer !== socket) {
          send(peer, {
            t: "p",
            id: attachment.id,
            d: state
          });
        }
      }

      return;
    }

    if (
      message?.t === "v" &&
      attachment.state &&
      typeof message.a === "string" &&
      message.a.length > 0 &&
      message.a.length <= MAX_VOICE_LENGTH
    ) {
      for (const peer of this.ctx.getWebSockets()) {
        if (peer !== socket) {
          send(peer, {
            t: "v",
            id: attachment.id,
            a: message.a
          });
        }
      }
    }

    socket.serializeAttachment(attachment);
  }

  webSocketClose(socket) {
    this.removePlayer(socket);
  }

  webSocketError(socket) {
    this.removePlayer(socket);
  }

  removePlayer(socket) {
    let attachment;

    try {
      attachment = socket.deserializeAttachment();
    } catch {
      return;
    }

    if (!attachment?.id || attachment.removed) return;

    attachment.removed = true;

    try {
      socket.serializeAttachment(attachment);
    } catch {
      // Соединение уже закрыто.
    }

    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== socket) {
        send(peer, {
          t: "bye",
          id: attachment.id
        });
      }
    }
  }
}

export default {
  async fetch(request, env) {
    const id = env.CITY_ROOM.idFromName("winter-city-main");
    const room = env.CITY_ROOM.get(id);

    return room.fetch(request);
  }
};

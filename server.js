const express = require("express");
const { Server } = require("socket.io");
const { randomUUID } = require("node:crypto");
const countries = require("countries-and-timezones");
const { catalog, game, move } = require("./games");
const app = express();
const http = require("node:http").createServer(app);
const io = new Server(http, {
  maxHttpBufferSize: 8192,
  pingInterval: 8000,
  pingTimeout: 8000,
});
app.use(require("compression")());
app.use(
  express.static(__dirname + "/public", {
    setHeaders(res, file) {
      if (/\.(webp|woff2)$/.test(file))
        res.set("Cache-Control", "public, max-age=604800");
    },
  }),
);
app.get("/catalog", (req, res) => res.json(catalog));
const countryCodes = Object.keys(countries.getAllCountries());
app.get("/countries", (req, res) => {
  const zone = String(req.query.zone || "").slice(0, 80);
  const matches = countries.getTimezone(zone)?.countries || [];
  res.json({
    codes: countryCodes,
    suggested: matches.length === 1 ? matches[0] : "",
  });
});
let queue = [];
function broadcast(room, event, data) {
  for (const player of room.players) player.emit(event, data);
}
function leave(player) {
  queue = queue.filter((x) => x.player !== player);
  const room = player.room;
  if (!room) return;
  clearTimeout(room.timer);
  for (const other of room.players) {
    other.room = null;
    if (other !== player) other.emit("left");
  }
}
function update(room, action) {
  if (!move(room.state, action)) return;
  broadcast(room, "state", room.state);
  if (room.solo && room.state.t === 1 && room.state.actions.length) {
    room.timer = setTimeout(() => {
      const actions = room.state.actions;
      update(room, actions[Math.floor(Math.random() * actions.length)]);
    }, 550);
  }
}
io.on("connection", (player) => {
  player.on("latency", (ack) => {
    if (typeof ack === "function") ack();
  });
  player.on("disconnect", () => leave(player));
  player.on("leave", () => leave(player));
  player.on("join", (request) => {
    const { id, solo, country } = request || {};
    if (!Number.isInteger(id) || !catalog[id]) return;
    leave(player);
    player.country = countryCodes.includes(country) ? country : "";
    const others = queue.filter((x) => x.id === id);
    const peer = others[Math.floor(Math.random() * others.length)];
    if (!solo && !peer) {
      queue.push({ id, player });
      player.emit("waiting");
      return;
    }
    if (!solo) queue = queue.filter((x) => x !== peer);
    const players = solo ? [player] : [peer.player, player];
    const room = {
      players,
      solo: !!solo,
      state: game(id),
      history: [],
      votes: new Set(),
    };
    players.forEach((p, seat) => {
      p.room = room;
      p.emit("start", {
        seat,
        solo: room.solo,
        state: room.state,
        countries: players.map((x) => x.country),
      });
    });
  });
  player.on("move", (action) => {
    const room = player.room;
    if (room && room.players[room.state.t] === player) update(room, action);
  });
  player.on("again", () => {
    const room = player.room;
    if (!room || room.state.end === undefined) return;
    room.votes.add(player.id);
    if (room.votes.size === room.players.length) {
      room.votes.clear();
      room.state = game(room.state.id);
      broadcast(room, "state", room.state);
    } else broadcast(room, "notice", room.players.indexOf(player));
  });
  player.on("typing", (value) => {
    player.room?.players.find((p) => p !== player)?.emit("typing", !!value);
  });
  let last = 0;
  player.on("chat", (m, ack) => {
    const room = player.room;
    if (!room || room.solo || typeof m?.text !== "string") return;
    const text = m.text.trim().slice(0, 400);
    if (!text || Date.now() - last < 250) {
      if (typeof ack === "function") ack(false);
      return;
    }
    last = Date.now();
    const quote = room.history.find((x) => x.id === m.reply)?.text;
    const msg = {
      id: randomUUID(),
      text,
      seat: room.players.indexOf(player),
      quote,
    };
    room.history.push(msg);
    if (room.history.length > 80) room.history.shift();
    broadcast(room, "chat", msg);
    if (typeof ack === "function") ack(true);
  });
});
http.listen(process.env.PORT || 4173, () => console.log("Arcade ready"));

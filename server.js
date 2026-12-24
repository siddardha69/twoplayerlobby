const { estimate } = require("./location");
const express = require("express");
const { Server } = require("socket.io");
const { randomUUID, randomInt } = require("node:crypto");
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
const india = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Tirupati"],
  "Arunachal Pradesh": ["Itanagar"],
  Assam: ["Guwahati"],
  Bihar: ["Patna"],
  Chhattisgarh: ["Raipur"],
  Goa: ["Panaji"],
  Gujarat: ["Ahmedabad", "Surat", "Vadodara"],
  Haryana: ["Gurugram", "Faridabad"],
  "Himachal Pradesh": ["Shimla"],
  Jharkhand: ["Ranchi"],
  Karnataka: ["Bengaluru", "Mysuru", "Mangaluru"],
  Kerala: ["Kochi", "Thiruvananthapuram", "Kozhikode"],
  "Madhya Pradesh": ["Indore", "Bhopal"],
  Maharashtra: ["Mumbai", "Pune", "Nagpur", "Nashik"],
  Manipur: ["Imphal"],
  Meghalaya: ["Shillong"],
  Mizoram: ["Aizawl"],
  Nagaland: ["Kohima"],
  Odisha: ["Bhubaneswar", "Cuttack"],
  Punjab: ["Ludhiana", "Amritsar"],
  Rajasthan: ["Jaipur", "Jodhpur"],
  Sikkim: ["Gangtok"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai"],
  Telangana: ["Hyderabad", "Warangal", "Karimnagar"],
  Tripura: ["Agartala"],
  "Uttar Pradesh": ["Lucknow", "Noida", "Varanasi", "Kanpur", "Agra"],
  Uttarakhand: ["Dehradun"],
  "West Bengal": ["Kolkata", "Siliguri"],
  "Andaman and Nicobar Islands": ["Sri Vijaya Puram"],
  Chandigarh: ["Chandigarh"],
  "Dadra and Nagar Haveli and Daman and Diu": ["Daman"],
  Delhi: ["New Delhi"],
  "Jammu and Kashmir": ["Jammu", "Srinagar"],
  Ladakh: ["Leh"],
  Lakshadweep: ["Kavaratti"],
  Puducherry: ["Puducherry"],
};
function chatPlace({ country, city, state }) {
  if (!countryCodes.includes(country)) return "";
  if (country !== "IN")
    return typeof state === "string" &&
      /^[\p{L}\p{M} .’'()-]{1,65}$/u.test(state)
      ? state.trim()
      : "";
  const validState =
    typeof state === "string" && Object.hasOwn(india, state) ? state : "";
  const validCity =
    typeof city === "string" && /^[\p{L}][\p{L}\p{M} .'-]{0,34}$/u.test(city)
      ? city.trim()
      : "";
  return [...new Set([validCity, validState].filter(Boolean))].join(", ");
}
app.get("/countries", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const detected = await estimate(req).catch(() => ({}));
  const country = countryCodes.includes(detected.country)
    ? detected.country
    : "";
  const state =
    country === "IN"
      ? Object.keys(india).find(
          (name) => name.toLowerCase() === detected.state?.toLowerCase(),
        )
      : detected.state;

  const zone = String(req.query.zone || "").slice(0, 80);
  const matches = countries.getTimezone(zone)?.countries || [];
  res.json({
    codes: countryCodes,
    india,
    suggested: country || (matches.length === 1 ? matches[0] : ""),
    state: (country && state) || "",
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
function start(room, id, reason) {
  clearTimeout(room.timer);
  room.state = game(id);
  room.players.forEach((p, seat) =>
    p.emit("start", {
      seat,
      solo: room.solo,
      state: room.state,
      reason,
      choices: room.choices,
      countries: room.players.map((x) => x.country),
      places: room.players.map((x) => x.place),
    }),
  );
}
function decide(room) {
  // An unanswered ballot keeps that player's original choice.
  const [first, second] = room.players.map(
    (p, i) => room.ballots.get(p.id) ?? room.choices[i],
  );
  if (first === second) start(room, first, "Both picked");
  else start(room, room.choices[randomInt(2)], "Coin toss picked");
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
    player.place = chatPlace(request);
    const exact = request.exact === true;
    const matches = queue.filter((x) => x.id === id);
    const pool =
      matches.length || exact ? matches : queue.filter((x) => !x.exact);
    const peer = pool.length ? pool[randomInt(pool.length)] : null;
    if (!solo && !peer) {
      queue.push({ id, player, exact });
      player.emit("waiting");
      return;
    }
    if (!solo) queue = queue.filter((x) => x !== peer);
    const players = solo ? [player] : [peer.player, player];
    const choices = solo || peer.id === id ? [id] : [peer.id, id];
    const room = {
      players,
      solo: !!solo,
      choices,
      history: [],
      votes: new Set(),
      ballots: new Map(),
    };
    for (const p of players) p.room = room;
    if (choices.length === 1) {
      start(room, id, "");
      return;
    }
    const duration = 15000;
    room.timer = setTimeout(() => decide(room), duration);
    broadcast(room, "ballot", { choices, duration });
  });
  player.on("vote", (id) => {
    const room = player.room;
    if (
      !room ||
      room.state ||
      !room.choices.includes(id) ||
      room.ballots.has(player.id)
    )
      return;
    room.ballots.set(player.id, id);
    if (room.ballots.size === 2) decide(room);
  });
  player.on("move", (action) => {
    const room = player.room;
    if (room?.state && room.players[room.state.t] === player)
      update(room, action);
  });
  player.on("again", () => {
    const room = player.room;
    if (!room?.state || room.state.end === undefined) return;
    room.votes.add(player.id);
    if (room.votes.size === room.players.length) {
      room.votes.clear();
      room.state = game(
        room.choices.find((id) => id !== room.state.id) ?? room.state.id,
      );
      broadcast(room, "state", room.state);
    } else broadcast(room, "notice", room.players.indexOf(player));
  });
  player.on("typing", (value) => {
    if (player.room?.state)
      player.room.players.find((p) => p !== player)?.emit("typing", !!value);
  });
  let last = 0;
  player.on("chat", (m, ack) => {
    const room = player.room;
    if (!room?.state || room.solo || typeof m?.text !== "string") return;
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

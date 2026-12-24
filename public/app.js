const $ = (id) => document.getElementById(id);
const socket = io();
function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const use = document.createElementNS(svg.namespaceURI, "use");
  use.setAttribute("href", "/icons.svg#" + name);
  svg.setAttribute("aria-hidden", "true");
  svg.append(use);
  return svg;
}
document
  .querySelectorAll("[data-icon]")
  .forEach((n) => n.append(icon(n.dataset.icon)));
function button(text, click, cls) {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = click;
  return b;
}
function picture(game) {
  const img = el("img");
  img.alt = "";
  img.src = "/art/" + game.id + ".webp";
  return img;
}
let games = [],
  category = "All games",
  pick = null,
  seat = 0,
  solo = false,
  closed = false,
  reply = null,
  state,
  chosen = null,
  letter = "S",
  playing = false,
  waiting = false,
  regions = [],
  typingTimer;
const names = new Intl.DisplayNames(["en"], { type: "region" });
const region = (code) => (code ? names.of(code) : "Hidden");
let locationData,
  place = {},
  countryCode = "";
function placeLabel(code, detail) {
  return [region(code), code ? detail : ""].filter(Boolean).join(", ");
}
function myPlace() {
  return placeLabel(
    countryCode,
    [...new Set([place.city, place.state].filter(Boolean))].join(", "),
  );
}
function showRegion() {
  $("regionName").textContent = myPlace();
  const current = document.querySelector(".editLocation");
  if (current)
    current.replaceChildren(icon("globe"), myPlace(), icon("chevron-right"));
  $("region").title = "Shown in chat · " + myPlace();
}
function useEstimate() {
  countryCode = locationData.suggested;
  place = { state: locationData.state };
  showRegion();
}
async function setupCountry() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  locationData = await fetch(
    "/countries?zone=" + encodeURIComponent(zone),
  ).then((r) => r.json());
  const saved = localStorage.getItem("region");
  if (saved === null) return useEstimate();
  countryCode = saved;
  if (countryCode)
    place = {
      state: localStorage.getItem("state") || "",
      city: countryCode === "IN" ? localStorage.getItem("city") || "" : "",
    };
  showRegion();
}
function locationEditor(done) {
  if (!locationData) {
    dialog(
      "Loading locations…",
      button("Try again", () => locationEditor(done)),
    );
    return;
  }
  const { codes, india } = locationData;
  const country = el("select"),
    state = el("select"),
    city = el("input");
  country.id = "country";
  state.id = "indiaState";
  city.id = "indiaCity";
  country.add(new Option("Hide my location", ""));
  for (const code of codes.sort((a, b) => region(a).localeCompare(region(b))))
    country.add(new Option(region(code), code));
  country.value = countryCode;
  state.add(new Option("Choose a state or territory", ""));
  for (const name of Object.keys(india).sort())
    state.add(new Option(name, name));
  state.value = place.state || "";
  const suggestions = el("datalist");
  suggestions.id = "cities";
  city.setAttribute("list", "cities");
  city.placeholder = "e.g. Hyderabad";
  city.maxLength = 35;
  city.value = place.city || "";
  function refreshCities() {
    const cities = india[state.value] || Object.values(india).flat();
    suggestions.replaceChildren(...cities.map((c) => new Option(c, c)));
  }
  refreshCities();
  state.onchange = () => {
    city.value = "";
    refreshCities();
  };
  city.oninput = () => {
    city.setCustomValidity("");
    const match = Object.keys(india).find((s) =>
      india[s].some((c) => c.toLowerCase() === city.value.trim().toLowerCase()),
    );
    if (match) state.value = match;
  };
  function field(text, control) {
    const label = el("label", text, "field");
    label.append(control);
    return label;
  }
  const otherState = el("input");
  otherState.maxLength = 65;
  otherState.value = countryCode !== "IN" ? place.state || "" : "";
  const otherField = field("State or province", otherState);
  const fields = el("div", undefined, "locality");
  fields.append(
    field("State or territory · optional", state),
    field("City · optional", city),
    suggestions,
  );
  function visibleFields() {
    fields.hidden = country.value !== "IN";
    otherField.hidden = !country.value || country.value === "IN";
  }
  country.onchange = () => {
    otherState.value =
      country.value === locationData.suggested ? locationData.state : "";
    if (
      country.value === "IN" &&
      locationData.suggested === "IN" &&
      !state.value
    )
      state.value = locationData.state;
    visibleFields();
  };
  visibleFields();
  dialog(
    "Location in chat",
    el(
      "p",
      "Your network gives an approximate country and state. You can correct or hide what appears in chat.",
    ),
    field("Country", country),
    fields,
    otherField,
    button("Use automatic location", () => {
      for (const key of ["region", "city", "state"])
        localStorage.removeItem(key);
      useEstimate();
      done();
    }),
    button(
      "Save location",
      () => {
        const value = city.value.trim();
        if (
          country.value === "IN" &&
          value &&
          !/^[\p{L}][\p{L}\p{M} .'-]{0,34}$/u.test(value)
        ) {
          city.setCustomValidity(
            "Enter a city name using letters, spaces, apostrophes, dots or hyphens.",
          );
          city.reportValidity();
          return;
        }
        countryCode = country.value;
        place =
          countryCode === "IN"
            ? { state: state.value, city: value }
            : countryCode
              ? { state: otherState.value.trim() }
              : {};
        localStorage.setItem("region", countryCode);
        localStorage.setItem("city", place.city || "");
        localStorage.setItem("state", place.state || "");
        showRegion();
        done();
      },
      "primary",
    ),
  );
}
$("region").onclick = () => locationEditor(cancel);
const locationReady = setupCountry().catch(() => {
  $("regionName").textContent = "Unavailable";
});

const rules = {
  line: (g) =>
    "Tap a free tile. Line up " +
    g.k +
    " marks horizontally, vertically or diagonally to win.",
  misline: () =>
    "Avoid making three in a row. Whoever completes a line first loses.",
  drop: (g) =>
    "Tap any column to drop a disc. Connect " +
    g.k +
    " discs in a row, column or diagonal.",
  chess: () =>
    "Select a piece, then a highlighted square. Attack the other king so it has no escape to win.",
  race: (g) =>
    "Roll to reach " +
    g.n +
    " first. Green squares lift you up a ladder. Red squares slide you back.",
  ludo: () =>
    "Roll, then choose a pawn. Landing on a rival sends it home. Get both pawns to 24 with exact rolls.",
  flip: () =>
    "Play on a dot to trap opposing discs between yours and flip them. Most discs at the end wins.",
  hex: () =>
    "Link neighboring tiles from one colored edge to the opposite edge. Diagonal links run from top right to bottom left.",
  sos: () =>
    "Choose S or O, then tap a tile. Make SOS in any direction for a point and another turn. Highest score wins.",
  dom: () =>
    "Cover two squares at once. X plays down and O plays right. Make the last move to win.",
  iso: () =>
    "Move to a marked square. Your old tile disappears. Trap your opponent to win.",
  pawn: () =>
    "Select a pawn, then a marked destination. Move forward or capture diagonally. Reach the far edge or block every rival pawn.",
  nim: (g) =>
    "Pick one pile and remove as many stones as you like from it. Taking the last stone " +
    (g.n ? "loses." : "wins."),
  take: (g) =>
    "Take 1 to " + g.k + " counters per turn. Take the last one to win.",
  mistake: () => "Take 1 to 3 counters. Whoever takes the last one loses.",
  pig: () =>
    "Roll to build your turn total. Bank to save points and end your turn. A one erases unbanked points. First to 50 wins.",
  high: (g) => "Roll " + g.n + " times each. The highest total wins.",
  box: () =>
    "Choose open numbers that add up to your roll. Your turn continues until you have to pass. Close all nine or get the highest sum to win.",
};
function cards() {
  const dest = $("cards");
  dest.replaceChildren();
  for (const g of games) {
    if (
      (category !== "All games" && category !== g.cat) ||
      !g.name.toLowerCase().includes($("search").value.trim().toLowerCase())
    )
      continue;
    const card = button("", () => select(g.id), "card");
    const img = picture(g);
    img.loading = dest.children.length < 4 ? "eager" : "lazy";
    const info = el("div", undefined, "cardinfo");
    const title = el("div");
    title.append(el("strong", g.name), el("span", g.cat));
    const arrow = el("b");
    arrow.append(icon("arrow-right"));
    info.append(title, arrow);
    card.append(img, info);
    dest.append(card);
  }
  if (!dest.children.length)
    dest.textContent = "No matching games. Try a different name or category.";
}
function dialog(title, ...children) {
  clearPreview();
  $("modal").scrollTop = 0;
  const heading = el("h2", title);
  heading.id = "modalTitle";
  $("detail").replaceChildren(heading, ...children);
  if (!$("modal").open) $("modal").showModal();
}
let exact = false,
  ballotClock,
  choices = [],
  places = [];
function chooseGame() {
  const search = el("input");
  search.type = "search";
  search.placeholder = "Search 30 games";
  search.setAttribute("aria-label", "Find a game");
  const list = el("div", undefined, "pickList");
  function fill() {
    list.replaceChildren();
    const term = search.value.trim().toLowerCase();
    for (const g of games
      .filter((g) => g.name.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))) {
      const item = button("", () => select(g.id));
      const img = picture(g);
      img.loading = "lazy";
      item.append(img, el("strong", g.name), icon("chevron-right"));
      list.append(item);
    }
    if (!list.children.length) list.append(el("p", "Try another game name."));
  }
  search.oninput = fill;
  fill();
  dialog("Pick your game", search, list);
}
function select(id) {
  pick = id;
  const g = games[id];
  const toggle = el("input");
  toggle.type = "checkbox";
  toggle.checked = exact;
  toggle.onchange = () => (exact = toggle.checked);
  const label = el("label", undefined, "only");
  label.append(toggle, "Only match me for this game");
  const location = button(
    locationData ? myPlace() : "Finding location…",
    () => locationEditor(() => select(id)),
    "editLocation",
  );
  location.prepend(icon("globe"));
  location.append(icon("chevron-right"));
  dialog(
    g.name,
    el("p", rules[g.kind](g)),
    location,
    label,
    button("Find a player", () => join(false), "primary"),
    button("Practice solo", () => join(true)),
  );
  $("detail").prepend(picture(g));
  const find = $("detail").querySelector(".primary");
  if (!locationData) {
    find.disabled = true;
    locationReady.then(() => {
      find.disabled = false;
      if (!locationData) location.textContent = "Location unavailable";
    });
  }
}
socket.on("ballot", ({ choices: ids, duration }) => {
  if (!waiting) return;
  const grid = el("div", undefined, "ballot");
  const note = el(
    "p",
    "Vote for the first round. A tie goes to a coin toss. Play again together to try the other game.",
  );
  const clock = el("div", undefined, "countdown");
  const deadline = performance.now() + duration;
  function tick() {
    const seconds = Math.max(
      0,
      Math.ceil((deadline - performance.now()) / 1000),
    );
    clock.textContent =
      seconds + "s left · Your original pick counts if you skip.";
  }
  tick();
  clearInterval(ballotClock);
  ballotClock = setInterval(tick, 500);
  for (const id of ids) {
    const g = games[id];
    const item = button("", () => {
      socket.emit("vote", id);
      for (const option of grid.children) option.disabled = true;
      item.classList.add("voted");
      note.textContent =
        "You voted for " + g.name + ". Waiting for the other player…";
    });
    item.append(
      picture(g),
      el("span", id === pick ? "Your pick" : "Their pick"),
      el("strong", g.name),
    );
    grid.append(item);
  }
  dialog("Which game first?", note, grid, clock, button("Leave vote", cancel));
});
function nextGame() {
  return choices.find((id) => id !== state.id) ?? state.id;
}

function join(practice) {
  if (!games[pick]) {
    dialog(
      "Loading games…",
      button("Try again", () => join(practice)),
    );
    return;
  }
  if (!socket.connected) {
    dialog(
      "Connecting…",
      el("p", "Please try again in a moment."),
      button("Try again", () => join(practice)),
    );
    return;
  }
  waiting = true;
  socket.emit("join", {
    id: pick,
    solo: practice,
    country: countryCode,
    exact,
    ...place,
  });
  dialog(
    "Finding a player…",
    el(
      "p",
      exact
        ? "Waiting for another " + games[pick].name + " player."
        : "Your pick is " +
            games[pick].name +
            ". If you choose different games, you’ll vote on which to play first.",
    ),
    button("Practice solo", () => join(true)),
    button("Cancel", cancel),
  );
  $("detail").prepend(el("div", undefined, "pulse"));
}
function cancel() {
  clearInterval(ballotClock);
  if (waiting) {
    socket.emit("leave");
    waiting = false;
  }
  $("modal").close();
}
$("modal").oncancel = cancel;
$("close").onclick = cancel;
$("quick").onclick = chooseGame;
$("help").onclick = () =>
  dialog(
    "How to play",
    el(
      "p",
      "Choose a game and select Find a player. Matching picks start immediately. Different picks go to a vote. Check Only match me for this game to wait for the same pick.",
    ),
    el(
      "p",
      "Your approximate country and state appear in chat. Change or hide them using the globe before joining.",
    ),
  );
$("search").oninput = cards;
for (const c of ["All games", "Grid", "Strategy", "Dice"]) {
  const b = button(c, () => {
    category = c;
    document.querySelector("#filters .active").classList.remove("active");
    b.classList.add("active");
    cards();
  });
  if (c === category) b.className = "active";
  $("filters").append(b);
}
fetch("/catalog")
  .then((r) => r.json())
  .then((v) => {
    games = v;
    $("quick").disabled = false;
    cards();
  })
  .catch(
    () => ($("cards").textContent = "Could not load games. Refresh to retry."),
  );
function resetQuote() {
  reply = null;
  $("quote").replaceChildren();
}
function log(node) {
  const list = $("messages");
  list.append(node);
  if (list.children.length > 120) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
}
function eventLine(text) {
  log(el("div", text, "event"));
}
function ping() {
  if (!socket.connected || !playing) return;
  const start = performance.now();
  socket.timeout(4000).emit("latency", (err) => {
    $("ping").replaceChildren(
      icon("wifi"),
      err ? "Slow connection" : Math.round(performance.now() - start) + " ms",
    );
  });
}
setInterval(ping, 10000);
socket.on("start", (data) => {
  if (!waiting) {
    socket.emit("leave");
    return;
  }
  waiting = false;
  playing = true;
  clearInterval(ballotClock);
  choices = data.choices;
  places = data.places;
  closed = false;
  seat = data.seat;
  solo = data.solo;
  chatLink.hidden = solo;
  unread = 0;
  showUnread();
  regions = data.countries;
  chosen = null;
  letter = "S";
  $("modal").close();
  $("home").hidden = true;
  $("room").hidden = false;
  $("region").hidden = true;
  $("libraryLink").hidden = true;
  $("messages").replaceChildren();
  $("chat").hidden = solo;
  $("guide").hidden = !solo;
  $("presence").textContent = "Connected";
  $("composer").hidden = false;
  $("typing").textContent = "";
  $("message").value = "";
  resetQuote();
  render(data.state);
  eventLine((data.reason || "Connected ·") + " " + data.state.name);
  if (choices.length > 1)
    eventLine("Next round together · " + games[nextGame()].name);
  eventLine(
    "You · " +
      placeLabel(regions[seat], places[seat]) +
      "   /   Opponent · " +
      placeLabel(regions[1 - seat], places[1 - seat]),
  );
  ping();
  window.scrollTo({ top: 0, behavior: "instant" });
});
function exitRoom() {
  clearPreview();
  clearTimeout(typingTimer);
  if (socket.connected) socket.emit("leave");
  playing = false;
  waiting = false;
  $("modal").close();
  $("room").hidden = true;
  $("home").hidden = false;
  $("libraryLink").hidden = false;
  $("region").hidden = false;
}
function nextPlayer() {
  exitRoom();
  select(state.id);
}
$("exit").onclick = () => {
  if (closed || solo || state.end !== undefined) exitRoom();
  else
    dialog(
      "Leave the room?",
      el("p", "This ends the match for both players."),
      button("Stay", cancel),
      button("Leave match", exitRoom, "danger"),
    );
};
function freeze(text) {
  if (!playing || closed) return;
  closed = true;
  clearPreview();
  clearTimeout(typingTimer);
  chosen = null;
  $("composer").hidden = true;
  $("typing").textContent = "";
  $("presence").textContent = "Offline";
  resetQuote();
  render(state);
  $("status").textContent = text;
  eventLine(text);
  dialog(
    text,
    el(
      "p",
      "This match has ended. You can find another player or return to the library.",
    ),
    button("Find another player", nextPlayer, "primary"),
    button("Game library", exitRoom),
  );
}
socket.on("left", () => {
  if (waiting) {
    clearInterval(ballotClock);
    waiting = false;
    dialog(
      "Opponent left the vote",
      button("Find another player", () => join(false), "primary"),
      button("Pick another game", chooseGame),
    );
  } else freeze("Your opponent left the room");
});
socket.on("disconnect", () => {
  clearInterval(ballotClock);
  if (playing) freeze("Connection lost");
  if (waiting) {
    waiting = false;
    dialog(
      "Connection lost",
      button("Try again", () => join(false)),
    );
  }
});
socket.on("notice", (who) => {
  if (who === seat) {
    $("again").disabled = true;
    $("again").textContent = "Waiting for opponent…";
  } else {
    if (closed) return;
    $("again").textContent =
      choices.length > 1 ? "Play " + games[nextGame()].name : "Accept rematch";
    eventLine("Your opponent wants to play " + games[nextGame()].name + ".");
  }
});
socket.on("state", (s) => {
  if (playing && !closed) {
    if (state.end !== undefined && s.end === undefined)
      eventLine("New round · " + s.name);
    chosen = null;
    render(s);
  }
});
let unread = 0;
const chatLink = button("Chat", openChat, "chatLink");
document.querySelector(".roomnav").insertBefore(chatLink, $("ping"));
function showUnread() {
  chatLink.replaceChildren(
    icon("message-circle"),
    unread ? "Chat (" + unread + ")" : "Chat",
  );
  chatLink.classList.toggle("unread", unread > 0);
}
let previewTimer;
const preview = button("", openChat, "chatPreview");
preview.hidden = true;
preview.setAttribute("aria-live", "polite");
$("room").append(preview);
function clearPreview() {
  clearTimeout(previewTimer);
  preview.hidden = true;
  preview.replaceChildren();
}
function openChat() {
  clearPreview();
  $("message").focus({ preventScroll: true });
  $("message").scrollIntoView({ block: "center", behavior: "instant" });
  unread = 0;
  showUnread();
}
function inGame() {
  if (!playing || closed || solo || $("modal").open || document.hidden)
    return false;
  const messages = $("messages").getBoundingClientRect();
  const board = $("board").getBoundingClientRect();
  const height = window.visualViewport?.height ?? innerHeight;
  const top = window.visualViewport?.offsetTop ?? 0;
  const bottom = top + height;
  const visible =
    Math.min(bottom, messages.bottom) - Math.max(top, messages.top);
  const viewingChat =
    visible >= messages.height * 0.6 ||
    messages.bottom <= bottom + 1 ||
    (document.activeElement === $("message") && visible > 0);
  return !viewingChat && board.bottom > top && board.top < bottom;
}
function syncChatView() {
  if (!inGame()) {
    clearPreview();
    if (
      unread &&
      $("messages").getBoundingClientRect().top < innerHeight &&
      !$("modal").open
    ) {
      unread = 0;
      showUnread();
    }
  }
}
function showPreview(text, typing = false) {
  if (!inGame()) return;
  if (typing && !preview.hidden && preview.dataset.kind === "message") return;
  clearTimeout(previewTimer);
  preview.dataset.kind = typing ? "typing" : "message";
  const content = el("div");
  if (typing) {
    content.append(el("span", "Opponent is typing"), el("b", "•••"));
  } else {
    content.append(el("strong", "Opponent"), el("span", text));
  }
  preview.replaceChildren(
    icon("message-circle"),
    content,
    icon("chevron-right"),
  );
  preview.hidden = false;
  previewTimer = setTimeout(clearPreview, typing ? 2500 : 4500);
}
window.addEventListener("scroll", syncChatView, { passive: true });
window.addEventListener("resize", syncChatView);
window.visualViewport?.addEventListener("resize", syncChatView);
document.addEventListener("visibilitychange", syncChatView);
$("message").addEventListener("focus", clearPreview);

const role = (s, i) => {
  switch (s.kind) {
    case "chess":
    case "pawn":
      return i ? "Black" : "White";
    case "hex":
      return i ? "Top to bottom" : "Left to right";
    case "flip":
    case "drop":
      return i ? "Coral" : "Mint";
    case "dom":
      return i ? "Coral · Across" : "Mint · Down";
    case "iso":
    case "line":
    case "misline":
      return s.n === 3 ? (i ? "O" : "X") : i ? "Coral" : "Mint";
    case "high":
    case "pig":
    case "sos":
      return s.score[i] + " pts";
    case "ludo":
      return s.tokens[i].join(" & ");
    case "race":
      return s.pos[i] + " / " + s.n;
    default:
      return "Player " + (i + 1);
  }
};
function playerPanel(s, i) {
  const box = el(
    "div",
    undefined,
    "player side" +
      i +
      (s.t === i && s.end === undefined && !closed ? " current" : ""),
  );
  const avatar = el("b");
  avatar.append(icon(i !== seat && solo ? "bot" : "user-round"));
  const name = el("div");
  name.append(
    el("strong", i === seat ? "You" : solo ? "Computer" : "Opponent"),
    el("span", role(s, i)),
  );
  box.append(avatar, name);
  return box;
}
function render(s) {
  state = s;
  const active = !closed && s.t === seat && s.end === undefined;
  const board = $("board"),
    actions = $("actions");
  board.replaceChildren();
  board.className = s.kind;
  actions.replaceChildren();
  $("title").textContent = s.name;
  $("players").replaceChildren(
    playerPanel(s, seat),
    el("b", "vs"),
    playerPanel(s, 1 - seat),
  );
  $("hint").textContent = rules[s.kind](s);
  const turn = active
    ? "Your turn"
    : solo
      ? "Computer’s turn"
      : "Opponent’s turn";
  $("status").textContent =
    (s.end === undefined
      ? turn
      : s.end === 2
        ? "Draw"
        : s.end === seat
          ? "You won!"
          : "Opponent won") + (s.msg ? " · " + s.msg : "");
  $("status").className = s.end === seat ? "win" : "";
  if (solo) {
    $("guide").replaceChildren(
      picture(s),
      el("small", "Solo practice"),
      el("h3", "How to play"),
      el("p", rules[s.kind](s)),
      button("Find a player", nextPlayer, "primary"),
    );
  }
  const send = (a) => {
    if (active && socket.connected) socket.emit("move", a);
  };
  const draw = (cells, n, build) => {
    board.style.setProperty("--n", n);
    cells.forEach((value, index) => {
      const tile = button("", null, "tile");
      tile.setAttribute("aria-label", "Square " + (index + 1));
      if ((Math.floor(index / n) + (index % n)) % 2) tile.classList.add("dark");
      build(tile, value, index);
      tile.disabled = !active || !tile.onclick;
      board.append(tile);
    });
  };
  if (solo && innerWidth > 760) $("hint").textContent = practiceHint(s, active);
  if (s.kind === "chess" || s.kind === "pawn")
    chessBoard(s, draw, send, active);
  else if (s.board.length) {
    if (active && s.kind === "sos")
      for (const l of ["S", "O"])
        actions.append(
          button(
            "Place " + l,
            () => {
              letter = l;
              render(s);
            },
            letter === l ? "primary" : "",
          ),
        );
    if (s.n === 3) board.classList.add("big");
    draw(s.board, s.n, (tile, v, i) => {
      let action = s.kind === "sos" ? i + ":" + letter : String(i);
      if (s.kind === "drop")
        action = s.actions.find((a) => Number(a) % s.n === i % s.n);
      if (s.actions.includes(action)) {
        tile.onclick = () => send(action);
        if (active && ["flip", "iso"].includes(s.kind))
          tile.classList.add("target");
      }
      if (v === "A" || v === "B") {
        const mark = v === "A" ? "X" : "O";
        tile.append(el("span", undefined, "mark " + mark));
        tile.setAttribute("aria-label", "Square " + (i + 1) + " " + mark);
      } else if (v) tile.textContent = v;
      if (s.winning?.includes(i)) tile.classList.add("winning");
      if (s.last === i) tile.classList.add("latest");
    });
  } else diceBoard(s, draw, actions, send, active);
  if (closed)
    actions.replaceChildren(
      button("Find another player", nextPlayer, "primary"),
    );
  else if (s.end !== undefined) {
    const again = button(
      choices.length > 1 ? "Next · " + games[nextGame()].name : "Play again",
      () => socket.emit("again"),
      "primary",
    );
    again.id = "again";
    actions.replaceChildren(again, button("Game library", exitRoom));
  }
}
$("learn").onclick = () =>
  dialog(
    state.name,
    el("p", rules[state.kind](state)),
    button("Got it", cancel, "primary"),
  );
function chessBoard(s, draw, send, active) {
  const chess = s.kind === "chess";
  const n = chess ? 8 : s.n;
  const pieces = chess
    ? [
        ...s.fen
          .split(" ")[0]
          .replaceAll("/", "")
          .replace(/[1-8]/g, (v) => " ".repeat(Number(v))),
      ]
    : s.board.map((v) => (v === "A" ? "P" : v === "B" ? "p" : " "));
  const routes = chess
    ? s.routes
    : s.actions.map((a) => [...a.split(">").map(Number), a]);
  const flipped = chess ? seat === 1 : seat === 0;
  if (flipped) pieces.reverse();
  const labels = {
    p: "pawn",
    n: "knight",
    k: "king",
    q: "queen",
    r: "rook",
    b: "bishop",
  };
  draw(pieces, n, (tile, v, index) => {
    const i = flipped ? n * n - index - 1 : index;
    const sq = chess ? "abcdefgh"[i % 8] + (8 - Math.floor(i / 8)) : i;
    const dark = v === v.toLowerCase();
    const dest = routes.filter((r) => r[0] === chosen && r[1] === sq);
    tile.dataset.sq = sq;
    let label = chess ? sq : "Square " + (i + 1);
    if (v !== " ") {
      const sprite = el("span", undefined, "piece");
      sprite.style.backgroundPosition =
        "" +
        "kqbnrp".indexOf(v.toLowerCase()) * 20 +
        "% " +
        (dark ? 100 : 0) +
        "%";
      tile.append(sprite);
      label += " " + (dark ? "black " : "white ") + labels[v.toLowerCase()];
    }
    tile.setAttribute("aria-label", label);
    if (chess) {
      if (index % n === 0) tile.append(el("small", sq[1], "rank"));
      if (index >= 56) tile.append(el("small", sq[0], "file"));
    }
    if (s.lastMove?.includes(sq)) tile.classList.add("lastmove");
    if (sq === chosen) tile.classList.add("selected");
    if (dest.length) {
      tile.classList.add(v === " " ? "target" : "capture");
      tile.onclick = () => {
        if (dest.length === 1) send(dest[0][2]);
        else
          dialog(
            "Promote pawn",
            ...dest.map((r) =>
              button(r[2], () => {
                $("modal").close();
                send(r[2]);
              }),
            ),
          );
      };
    } else if (active && routes.some((r) => r[0] === sq))
      tile.onclick = () => {
        chosen = chosen === sq ? null : sq;
        render(s);
      };
  });
}
function diceBoard(s, draw, actions, send, active) {
  const board = $("board");
  if (s.kind === "race" || s.kind === "ludo") {
    const n = s.kind === "race" ? Math.sqrt(s.n) : 6;
    const cells = Array.from({ length: s.n }, (_, i) => {
      const row = Math.floor((s.n - 1 - i) / n);
      return row * n + (row % 2 ? n - (i % n) : (i % n) + 1);
    });
    draw(cells, n, (tile, pos) => {
      tile.textContent = pos;
      const jumps = { 3: 9, 8: 15, 17: 5, 22: 12 };
      if (s.kind === "race" && jumps[pos]) {
        tile.classList.add(jumps[pos] > pos ? "up" : "down");
        tile.title = "Go to " + jumps[pos];
        tile.setAttribute("aria-label", pos + " to " + jumps[pos]);
      }
      const tokens = el("span", undefined, "tokens");
      for (const side of [0, 1]) {
        const locations = s.kind === "race" ? [s.pos[side]] : s.tokens[side];
        locations.forEach((p, index) => {
          if (p === pos)
            tokens.append(
              el("b", s.kind === "race" ? "" : index + 1, "side" + side),
            );
        });
      }
      tile.append(tokens);
    });
    if (s.kind === "race") drawPaths(cells, n);
    if (s.kind === "ludo" && s.roll)
      actions.append(el("b", "Rolled " + s.roll));
  } else {
    board.classList.add("tray");
    if (s.kind === "nim") {
      s.piles.forEach((count, i) => {
        const row = el("div", undefined, "pile");
        row.append(el("strong", "Pile " + (i + 1)));
        for (let j = 1; j <= count; j++) {
          const key = button(j, () => send(i + ":" + j));
          key.title = "Take " + j + " from pile " + (i + 1);
          key.disabled = !active;
          row.append(key);
        }
        if (!count) row.append(el("span", "Empty"));
        board.append(row);
      });
      $("hint").textContent =
        "Tap the number to take from a pile. " + rules.nim(s);
      return;
    }
    if (["take", "mistake"].includes(s.kind)) {
      board.append(el("strong", s.remaining + " left"));
      const c = el("div", undefined, "counters");
      for (let i = 0; i < s.remaining; i++) c.append(el("i"));
      board.append(c);
    } else if (s.kind === "box") {
      board.append(el("strong", "Roll · " + s.roll));
      const c = el("div", undefined, "numbers");
      for (let i = 1; i <= 9; i++)
        c.append(el("b", i, s.tiles[s.t].includes(i) ? "shut" : ""));
      board.append(c);
    } else {
      const values = s.dice || Array(s.k || 1).fill(6);
      const dice = el("div", undefined, "dice");
      for (const v of values) {
        const d = el("div", undefined, "die");
        const pattern = ["", "4", "08", "048", "0268", "02468", "023568"][v];
        for (let i = 0; i < 9; i++)
          d.append(el("i", undefined, pattern.includes(i) ? "pip" : ""));
        dice.append(d);
      }
      board.append(
        dice,
        el(
          "strong",
          s.kind === "pig"
            ? "At risk · " + s.pot
            : "Roll " + s.round + " of " + s.n * 2,
        ),
      );
    }
  }
  if (active)
    s.actions.forEach((a) =>
      actions.append(button(a, () => send(a), a === "Roll" ? "primary" : "")),
    );
}
function chatMessage(m) {
  const mine = m.seat === seat;
  if (!mine && inGame()) {
    showPreview(m.text);
    unread++;
    showUnread();
  }
  const group = el("div", undefined, "bubbleRow" + (mine ? " mine" : ""));
  const meta = el("div", undefined, "meta");
  const label = mine ? "You" : "Opponent";
  const code = regions[m.seat];
  meta.append(
    el("strong", label),
    el("span", code ? placeLabel(code, places[m.seat]) : ""),
    el(
      "time",
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    ),
  );
  const bubble = el("div", undefined, "bubble");
  if (m.quote) bubble.append(el("blockquote", m.quote));
  bubble.append(el("div", m.text));
  const respond = button(
    "Reply",
    () => {
      if (closed) return;
      reply = m.id;
      const clear = button("", resetQuote);
      clear.append(icon("x"));
      clear.setAttribute("aria-label", "Cancel reply");
      $("quote").replaceChildren(
        el("div", "Replying to " + label + " · " + m.text),
        clear,
      );
      $("message").focus();
    },
    "reply",
  );
  respond.prepend(icon("reply"));
  group.append(meta, bubble, respond);
  log(group);
  $("typing").textContent = "";
}
socket.on("chat", chatMessage);
socket.on("typing", (value) => {
  if (value) showPreview("", true);
  else if (preview.dataset.kind === "typing") clearPreview();
  clearTimeout(typingTimer);
  $("typing").textContent = value ? "Opponent is typing…" : "";
  typingTimer = setTimeout(() => ($("typing").textContent = ""), 2500);
});
let typedAt = 0;
$("message").oninput = () => {
  if (
    Date.now() - typedAt > 900 ||
    !$("message").value ||
    $("message").value.length === 1
  ) {
    socket.volatile.emit("typing", !!$("message").value);
    typedAt = Date.now();
  }
};
function post(text, fromInput) {
  if (!text.trim() || closed || !socket.connected) return;
  socket.emit("chat", { text, reply }, (accepted) => {
    if (!accepted) {
      $("typing").textContent = "Wait a moment and send again.";
      return;
    }
    if (fromInput && $("message").value === text) {
      $("message").value = "";
      typedAt = 0;
    }
    resetQuote();
  });
}
$("form").onsubmit = (e) => {
  e.preventDefault();
  post($("message").value, true);
};
for (const emoji of ["👋", "😄", "🔥", "👏", "🤝", "😂"])
  $("emojis").append(button(emoji, () => post(emoji, false)));
function practiceHint(s, active) {
  if (s.end !== undefined) return "Round complete";
  if (!active) return "Computer is thinking…";
  if (s.kind === "chess" || s.kind === "pawn")
    return chosen !== null
      ? "Choose a highlighted square. Tap your piece again to deselect."
      : "Choose one of your white pieces.";
  if (s.kind === "ludo" && s.roll) return "Choose which pawn to move.";
  if (s.kind === "pig" && s.pot)
    return "Roll again or bank " + s.pot + " points.";
  if (s.actions[0] === "Roll") return "Tap Roll to throw the dice.";
  if (s.kind === "sos")
    return "Placing " + letter + " · Switch letters below the board.";
  if (s.kind === "box") return "Pick a combination for " + s.roll + ".";
  if (s.kind === "drop") return "Choose a column.";
  if (["take", "mistake"].includes(s.kind)) return "Choose how many to take.";
  if (s.kind === "flip" || s.kind === "iso") return "Tap a dot to play.";
  return "Choose an open square.";
}
function drawPaths(cells, n) {
  const canvas = el("canvas");
  canvas.width = canvas.height = 1200;
  const ctx = canvas.getContext("2d");
  const size = canvas.width / n;
  const point = (pos) => {
    const i = cells.indexOf(pos);
    return [((i % n) + 0.5) * size, (Math.floor(i / n) + 0.5) * size];
  };
  ctx.lineCap = "round";
  for (const [a, b] of [
    [3, 9],
    [8, 15],
    [17, 5],
    [22, 12],
  ]) {
    const [x, y] = point(a),
      [u, v] = point(b);
    const length = Math.hypot(u - x, v - y);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(v - y, u - x));
    const start = size * 0.21,
      end = length - size * 0.21;
    if (a < b) {
      ctx.beginPath();
      for (let k = start + 16; k < end - 4; k += 36) {
        ctx.moveTo(k, -21);
        ctx.lineTo(k, 21);
      }
      for (const offset of [-21, 21]) {
        ctx.moveTo(start, offset);
        ctx.lineTo(end, offset);
      }
      ctx.strokeStyle = "#925024";
      ctx.lineWidth = 16;
      ctx.stroke();
      ctx.strokeStyle = "#ffbc48";
      ctx.lineWidth = 10;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(start, 0);
      const loops = Math.max(1, Math.round(length / 170));
      for (let j = 0; j < loops; j++) {
        const span = (end - start) / loops,
          x0 = start + j * span;
        ctx.bezierCurveTo(
          x0 + span * 0.33,
          -64,
          x0 + span * 0.67,
          64,
          x0 + span,
          0,
        );
      }
      ctx.lineWidth = 27;
      ctx.strokeStyle = "#197865";
      ctx.stroke();
      ctx.lineWidth = 17;
      ctx.strokeStyle = "#7fd85a";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(start, 0, 30, 24, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#28a46b";
      ctx.fill();
      for (const offset of [-10, 10]) {
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(start - 9, offset, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#252239";
        ctx.beginPath();
        ctx.arc(start - 12, offset, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
  $("board").append(canvas);
}

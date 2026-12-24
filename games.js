const { Chess } = require("chess.js");
const rows = [
  ["Tic-Tac-Toe", "Grid", "line", 3, 3],
  ["Chess", "Strategy", "chess"],
  ["Snakes & Ladders", "Dice", "race", 36],
  ["Four in a Row", "Grid", "drop", 7, 4],
  ["Pocket Ludo", "Dice", "ludo", 24],
  ["Reversi", "Strategy", "flip", 8],
  ["Gomoku", "Grid", "line", 11, 5],
  ["Misère XO", "Grid", "misline", 3, 3],
  ["Five in a Row", "Grid", "line", 9, 5],
  ["Connect Three", "Grid", "drop", 5, 3],
  ["Gravity Five", "Grid", "drop", 8, 5],
  ["Mini Reversi", "Strategy", "flip", 6],
  ["Nim", "Strategy", "nim", 0],
  ["Misère Nim", "Strategy", "nim", 1],
  ["Take 21", "Strategy", "take", 21, 3],
  ["Last Stone Loses", "Strategy", "mistake", 16, 3],
  ["Race to 31", "Strategy", "take", 31, 4],
  ["Pig Dice", "Dice", "pig", 50],
  ["High Roller", "Dice", "high", 5],
  ["Double Dice", "Dice", "high", 7, 2],
  ["Shut the Box", "Dice", "box"],
  ["Chutes Sprint", "Dice", "race", 25],
  ["Long Ladder", "Dice", "race", 64],
  ["Hex", "Grid", "hex", 7],
  ["Mini Hex", "Grid", "hex", 5],
  ["SOS", "Grid", "sos", 5],
  ["Domineering", "Strategy", "dom", 6],
  ["Isolation", "Strategy", "iso", 5],
  ["Pawn Duel", "Strategy", "pawn", 5],
  ["Hexapawn", "Strategy", "pawn", 3],
];
const catalog = rows.map(([name, cat, kind, n, k], id) => ({
  name,
  cat,
  kind,
  n,
  k,
  id,
}));
const die = () => 1 + Math.floor(Math.random() * 6);
function game(id) {
  let g = catalog[id],
    n = g.n || 1,
    s = {
      ...g,
      t: 0,
      msg: "",
      board: [],
      actions: [],
      score: [0, 0],
      pot: 0,
      piles: [3, 5, 7],
      pos: [0, 0],
      tokens: [
        [0, 0],
        [0, 0],
      ],
      roll: 0,
      round: 0,
      remaining: n,
    };
  if (
    [
      "line",
      "misline",
      "drop",
      "flip",
      "hex",
      "sos",
      "dom",
      "iso",
      "pawn",
    ].includes(g.kind)
  )
    s.board = Array(n * n).fill("");
  if (g.kind === "flip") {
    let m = (n * n) / 2 - n / 2;
    s.board[m - 1] = s.board[m + n] = "A";
    s.board[m] = s.board[m + n - 1] = "B";
  }
  if (g.kind === "pawn")
    for (let i = 0; i < n; i++) {
      s.board[i] = "A";
      s.board[n * n - i - 1] = "B";
    }
  if (g.kind === "iso") {
    s.board[0] = "A";
    s.board[n * n - 1] = "B";
  }
  if (g.kind === "chess") s.fen = new Chess().fen();
  if (g.kind === "box") {
    s.tiles = [[], []];
    s.roll = die() + die();
  }
  return sync(s);
}
const dirs = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
function step(s, i, [x, y]) {
  let a = (i % s.n) + x,
    b = Math.floor(i / s.n) + y;
  return a >= 0 && a < s.n && b >= 0 && b < s.n ? b * s.n + a : -1;
}
function flips(s, i) {
  let p = "AB"[s.t],
    out = [];
  for (let d of dirs) {
    let j = step(s, i, d),
      v = [];
    while (j >= 0 && s.board[j] === "AB"[1 - s.t]) {
      v.push(j);
      j = step(s, j, d);
    }
    if (s.board[j] === p) out.push(...v);
  }
  return out;
}
function sync(s) {
  let { board: b, n, t, kind: k } = s,
    p = "AB"[t],
    a = [];
  if (s.end !== undefined) {
    s.actions = [];
    return s;
  }
  if (k === "chess") {
    let legal = new Chess(s.fen).moves({ verbose: true });
    a = legal.map((m) => m.san);
    s.routes = legal.map((m) => [m.from, m.to, m.san]);
  } else if (k === "nim")
    s.piles.forEach((v, i) => {
      for (let j = 1; j <= v; j++) a.push(i + ":" + j);
    });
  else if (["take", "mistake"].includes(k))
    for (let i = 1; i <= Math.min(s.k, s.remaining); i++) a.push("Take " + i);
  else if (k === "pig") a = s.pot ? ["Roll", "Bank " + s.pot] : ["Roll"];
  else if (k === "ludo" && s.roll)
    a = s.tokens[t].flatMap((v, i) =>
      v + s.roll <= n ? ["Move " + (i + 1)] : [],
    );
  else if (k === "box") {
    for (let m = 1; m < 512; m++) {
      let v = Array.from({ length: 9 }, (_, i) => i + 1).filter(
        (i) => m & (1 << (i - 1)),
      );
      if (
        v.every((i) => !s.tiles[t].includes(i)) &&
        v.reduce((x, y) => x + y, 0) === s.roll
      )
        a.push(v.join("+"));
    }
    if (!a.length) a = ["Pass"];
  } else if (!b.length) a = ["Roll"];
  else
    b.forEach((v, i) => {
      if (v) return;
      if (k === "drop" && i + n < b.length && !b[i + n]) return;
      if (k === "flip" && !flips(s, i).length) return;
      if (k === "dom") {
        if (b[step(s, i, t ? [1, 0] : [0, 1])] !== "") return;
      }
      if (k === "iso" && !dirs.some((d) => b[step(s, i, d)] === p)) return;
      if (k === "pawn") return;
      if (k === "sos") a.push(i + ":S", i + ":O");
      else a.push(String(i));
    });
  if (k === "pawn")
    b.forEach((v, i) => {
      if (v === p)
        for (let x of [-1, 0, 1]) {
          let j = step(s, i, [x, t ? -1 : 1]);
          if (j >= 0 && b[j] === (x ? "AB"[1 - t] : "")) a.push(i + ">" + j);
        }
    });
  s.actions = a;
  return s;
}
function move(s, a) {
  if (!s.actions.includes(a)) return false;
  let { kind: k, n, t, board: b } = s,
    p = "AB"[t],
    i = parseInt(a),
    keep = false;
  s.msg = "";
  if (k === "chess") {
    let c = new Chess(s.fen);
    const played = c.move(a);
    s.lastMove = [played.from, played.to];
    s.msg = a + (c.inCheck() ? " · Check" : "");
    s.fen = c.fen();
    if (c.isGameOver()) s.end = c.isCheckmate() ? t : 2;
  } else if (k === "nim") {
    let [j, v] = a.split(":").map(Number);
    s.piles[j] -= v;
    if (!s.piles.some(Boolean)) s.end = s.n ? 1 - t : t;
  } else if (k === "take" || k === "mistake") {
    s.remaining -= Number(a.slice(5));
    if (!s.remaining) s.end = k === "mistake" ? 1 - t : t;
  } else if (k === "pig") {
    if (a === "Roll") {
      let d = die();
      s.dice = [d];
      s.msg = "Rolled " + d;
      if (d > 1) {
        s.pot += d;
        keep = true;
      } else s.pot = 0;
    } else {
      s.score[t] += s.pot;
      s.pot = 0;
      if (s.score[t] >= n) s.end = t;
    }
  } else if (k === "high") {
    s.dice = Array.from({ length: s.k || 1 }, die);
    let d = s.dice.reduce((x, y) => x + y, 0);
    s.score[t] += d;
    s.msg = "Rolled " + d;
    if (++s.round === 2 * n) compare(s);
  } else if (k === "box") {
    if (a === "Pass") {
      if (t) {
        s.score = s.tiles.map((v) => v.reduce((x, y) => x + y, 0));
        compare(s);
      }
    } else {
      s.tiles[t].push(...a.split("+").map(Number));
      keep = true;
      if (s.tiles[t].length === 9) s.end = t;
    }
    s.roll = die() + die();
  } else if (k === "race") {
    let d = die(),
      j = Math.min(n, s.pos[t] + d),
      l = { 3: 9, 8: 15, 17: 5, 22: 12 };
    s.pos[t] = l[j] || j;
    s.msg = "Rolled " + d + (l[j] ? " · " + j + " → " + l[j] : "");
    if (j === n) s.end = t;
  } else if (k === "ludo") {
    if (!s.roll) {
      s.roll = die();
      s.msg = "Rolled " + s.roll;
      keep = s.tokens[t].some((v) => v + s.roll <= n);
      if (!keep) s.roll = 0;
    } else {
      let j = Number(a.slice(-1)) - 1,
        v = (s.tokens[t][j] += s.roll);
      s.roll = 0;
      if (v < n)
        s.tokens[1 - t] = s.tokens[1 - t].map((x) => (x === v ? 0 : x));
      if (s.tokens[t].every((x) => x === n)) s.end = t;
    }
  } else if (k === "pawn") {
    let [u, v] = a.split(">").map(Number);
    b[u] = "";
    b[v] = p;
    if (Math.floor(v / n) === (t ? 0 : n - 1)) s.end = t;
  } else {
    s.last = i;
    if (k === "flip") flips(s, i).forEach((j) => (b[j] = p));
    if (k === "dom") b[step(s, i, t ? [1, 0] : [0, 1])] = p;
    if (k === "iso") b[b.indexOf(p)] = "×";
    b[i] = k === "sos" ? a.slice(-1) : p;
    if (["line", "misline", "drop"].includes(k)) {
      for (let [x, y] of dirs) {
        let line = [i];
        for (let sign of [-1, 1]) {
          let j = i;
          while (b[(j = step(s, j, [x * sign, y * sign]))] === p) line.push(j);
        }
        if (line.length >= s.k) {
          s.winning = line;
          s.end = k === "misline" ? 1 - t : t;
        }
      }
    }
    if (k === "hex") {
      let q = b
          .map((v, j) => (v === p && (t ? j < n : j % n === 0) ? j : -1))
          .filter((j) => j >= 0),
        seen = new Set(q);
      for (let j of q) {
        if (t ? j >= n * (n - 1) : j % n === n - 1) s.end = t;
        for (let d of dirs.filter(([x, y]) => x !== y)) {
          let z = step(s, j, d);
          if (b[z] === p && !seen.has(z)) {
            seen.add(z);
            q.push(z);
          }
        }
      }
    }
    if (k === "sos") {
      let hits = 0;
      for (let [x, y] of dirs) {
        let j = step(s, i, [x, y]),
          z = j < 0 ? -1 : step(s, j, [x, y]);
        if (b[i] === "S" && b[j] === "O" && b[z] === "S") hits++;
        if (
          b[i] === "O" &&
          (x > 0 || (!x && y > 0)) &&
          b[j] === "S" &&
          b[step(s, i, [-x, -y])] === "S"
        )
          hits++;
      }
      s.score[t] += hits;
      keep = hits > 0;
    }
  }
  if (!keep) s.t = 1 - t;
  sync(s);
  if (!s.actions.length && s.end === undefined) {
    if (k === "flip") {
      s.t = t;
      sync(s);
      if (s.actions.length) return true;
      s.score = ["A", "B"].map((v) => b.filter((x) => x === v).length);
      compare(s);
    } else if (k === "sos") compare(s);
    else s.end = ["dom", "iso", "pawn"].includes(k) ? t : 2;
  }
  return true;
}
function compare(s) {
  s.end = s.score[0] === s.score[1] ? 2 : s.score[0] > s.score[1] ? 0 : 1;
}
module.exports = { catalog, game, move };

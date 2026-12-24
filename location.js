const { readFileSync } = require("node:fs");
const { gunzipSync } = require("node:zlib");
const { isIP } = require("node:net");
const { Reader } = require("maxmind");

const file = require.resolve("dbip-city-lite/dbip-city-lite.mmdb.gz");
const database = new Reader(gunzipSync(readFileSync(file)));
let localAddress,
  expires = 0;

// A browser on the server itself only supplies a loopback address.
function publicAddress() {
  if (Date.now() >= expires) {
    expires = Date.now() + 30_000;
    localAddress = fetch("https://api.ipify.org", {
      signal: AbortSignal.timeout(2000),
    })
      .then((response) => (response.ok ? response.text() : ""))
      .then((ip) => ip.trim())
      .catch(() => "");
  }
  return localAddress;
}
async function estimate(req) {
  let ip = req.socket.remoteAddress;
  if (process.env.RENDER === "true") {
    ip =
      req.headers["cf-connecting-ip"] ||
      req.headers["x-forwarded-for"]?.split(",").at(-1).trim() ||
      ip;
  }
  ip = ip?.replace(/^::ffff:/i, "");
  if ((ip === "::1" || ip === "127.0.0.1") && process.env.RENDER !== "true") {
    ip = await publicAddress();
  }
  if (!isIP(ip)) return {};
  const result = database.get(ip);
  const country = result?.country?.iso_code;
  const state = result?.subdivisions?.[0]?.names?.en;
  return { country, state: state && state !== "Unknown" ? state : "" };
}
module.exports = { estimate };

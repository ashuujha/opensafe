// Scratch, never merged: the helper's new eyes against the real network. A thief makes a pool with Blend's
// factory, puts a coin at its door and has his hands tied. Then the real safe is asked. It runs no safe of its own.
import { readFileSync } from "node:fs";
import { Deployed, newAccount, newCoin, patience, randomBytes, server, simulate } from "../web/chain.mjs";
import { announcements, doorOf } from "./helper.mjs";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const record = JSON.parse(read("deployments/testnet.json"));
const code = read("vendor/blend/wasm/pool.wasm");
const thief = await newAccount(), id = thief.publicKey();
const say = (...text) => console.log(new Date().toISOString().slice(11, 19), ...text);
const safe = await Deployed.find(record.opensafe.id);
const health = await server.getHealth();
say("ledgers", health.oldestLedger, "to", health.latestLedger, "=", ((health.latestLedger - health.oldestLedger) * 5 / 86400).toFixed(1), "days");
let bad = 0;
const check = (ok, text) => { say(ok ? "yes" : "NO ", text); if (!ok) bad++; };

for (const [name, { id: pool }] of Object.entries(record.pools)) {
  const t = Date.now();
  const seen = await announcements(server, pool)();
  const door = await doorOf(server, id, new Deployed(pool, code), [])();
  say(name, "announced", seen.length, "coins, maybe waiting:", door.length, `${Date.now() - t} ms`);
  if (["steady", "better", "old"].includes(name)) check(seen.length === (name === "old" ? 1 : 2) && door.length === 0, `${name} is a normal pool`);
}

patience.withRefusals = true;
const fake = await newCoin(thief, "FAKE");
const factory = await Deployed.find(record.blend.poolFactory);
const made = await factory.call(thief, "deploy", { admin: id, name: "Hidden", salt: randomBytes(32), oracle: record.priceLists.common, backstop_take_rate: 2_000_000, max_positions: 10, min_collateral: 0n });
const pool = new Deployed(made.value, code);
const reserve = (index) => ({ index, decimals: 7, c_factor: 7_500_000, l_factor: 7_500_000, util: 8_000_000, max_util: 9_000_000, r_base: 300_000, r_one: 400_000, r_two: 1_200_000, r_three: 50_000_000, reactivity: 20, supply_cap: 10n ** 18n, enabled: true });
await pool.call(thief, "queue_set_reserve", { asset: record.coins.usd, metadata: reserve(0) });
await pool.call(thief, "set_reserve", { asset: record.coins.usd });
await pool.call(thief, "set_status", { pool_status: 3 }).then(() => say("pool on ice"), (e) => say("set_status:", e.message));
await pool.call(thief, "queue_set_reserve", { asset: fake.id, metadata: reserve(1) });
const bosses = await Deployed.find(record.bossMaker.id);
const tied = await Deployed.find((await bosses.call(thief, "make", { owner: id, pool: pool.id, salt: randomBytes(32) })).value);
await pool.call(thief, "propose_admin", { new_admin: tied.id });
await tied.call(thief, "take");
say("a thief's pool with tied hands", pool.id, "and the coin", fake.id);

patience.withRefusals = false;
const without = await safe.look(id, "ask", { place: pool.id, hint: undefined });
const door = await doorOf(server, id, pool, [])();
check(door.length === 1 && door[0] === fake.id, `the helper finds the coin at its door: ${door}`);
const withHint = await safe.look(id, "ask", { place: pool.id, hint: door[0] });
say("the live safe answers", without, "without the coin's name and", withHint, "with it");
check(without !== 5 && withHint === 5, "only the name gives the thief away");
const ring = (hint) => simulate(id, safe.operation("ring", { who: id, place: pool.id, hint })).then(() => "rings", (e) => `refused, reason ${e.code}`);
const [quiet, loud] = [await ring(undefined), await ring(door[0])];
say("the live safe's bell without the name:", quiet, "| with it:", loud);
check(quiet !== "rings" && loud === "rings", "the bell only works with the name");
const better = record.pools.better.id;
check((await safe.look(id, "ask", { place: better, hint: undefined })) === 0, "Better passes all six questions");
const raw = await server._getEvents({ startLedger: (await server.getLatestLedger()).sequence - 200, filters: [{ type: "contract", contractIds: [pool.id] }], limit: 50 });
for (const event of raw.events) if (event.topic[0] === "AAAADwAAABFxdWV1ZV9zZXRfcmVzZXJ2ZQAAAA==") say("event", JSON.stringify({ topic: event.topic, value: event.value }));
process.exit(bad ? 1 : 0);

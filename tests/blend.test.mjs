// The page about real pools and its alarm, tested on one real reading of Stellar's main network, taken on
// 30 December 2026 (tests/real_ledger.json). `node --test tests/blend.test.mjs`
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Contract, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { DOLLAR, FIRST, Ledger, MAKERS, NEVER, POOLS, STATES, earns, judge, newPools, readPools, readSavings, reserve, seen } from "../web/blend.mjs";
import { changes, feed, reading } from "../scripts/watch.mjs";

const kept = JSON.parse(readFileSync(new URL("real_ledger.json", import.meta.url)));
const ids = Object.keys(POOLS);
const [OPEN, CLOSED] = [ids[0], FIRST];

/** A server that answers from the reading. `extra` adds entries, and `busy` makes it fail. */
const server = ({ extra = {}, busy = false } = {}) => ({
  asked: 0,
  async getLedgerEntries(...keys) {
    this.asked++;
    if (busy) throw new Error("too many requests");
    const all = { ...kept.entries, ...extra };
    const entries = keys
      .map((key) => key.toXdr("base64"))
      .filter((key) => all[key])
      .map((key) => ({ key: xdr.LedgerKey.fromXdr(key, "base64"), val: xdr.LedgerEntryData.fromXdr(all[key][0], "base64"), liveUntilLedgerSeq: all[key][2] }));
    return { entries, latestLedger: kept.ledger };
  },
});
const world = async (options) => {
  const ledger = new Ledger([server(options)]);
  const pools = await readPools(ledger, ids);
  const pool = (id) => pools.find((one) => one.id === id);
  return { ledger, pools, pool, first: pool(FIRST) };
};
const goodOf = (pool, first) => judge(pool, true, first).map(([ok]) => (ok ? "y" : "n")).join("");
const dollars = (pool) => pool.coins.find(({ coin }) => coin === DOLLAR);

test("of the eleven real pools only Fixed v2.1 passes all six questions", async () => {
  const { pools, first } = await world();
  assert.equal(pools.length, 11);
  const passed = pools.filter((pool) => goodOf(pool, first) === "yyyyyy").map(({ id }) => POOLS[id]);
  assert.deepEqual(passed, ["Fixed v2.1"]);
});

test("seven pools have opened, and four never did", async () => {
  const { pools } = await world();
  const never = pools.filter(({ config }) => config.status === NEVER).map(({ id }) => POOLS[id]);
  assert.deepEqual(never.sort(), ["Etherfuse (CADR…TQVY)", "Etherfuse (CALR…JRVI)", "Orbit (CB4O…O2ED)", "YieldBlox (CBNR…MDK3)"]);
});

test("the news says it well when a pool that never opened opens, or a new one appears", async () => {
  const pool = (state) => ({ id: "x", name: "Morning", state, answers: [true], coins: [] });
  assert.deepEqual(changes({ pools: [pool("never opened")] }, { pools: [pool("open")] }), ["Morning has left its set-up. It is open."]);
  assert.deepEqual(changes({ pools: [] }, { pools: [pool("never opened")] }), ["New pool: Morning. It has not opened yet."]);
  assert.deepEqual(changes({ pools: [] }, { pools: [pool("open")] }), ["New pool: Morning. It is open."]);
});

test("a rate is shown with two decimals", () => {
  assert.equal(seen(0.047572), 0.0476);
  assert.equal(seen(0.0000066), 0);
});

test("the news and the answers use plain words", async () => {
  const { pools, first } = await world();
  const texts = pools.flatMap((pool) => [...judge(pool, true, first), ...judge(pool, false, first)].map(([, text]) => text));
  const all = [...texts, ...(await twice((pool) => Object.assign(pool, { boss: SOMEBODY, nextBoss: DOLLAR, waiting: [{ coin: DOLLAR, from: 1 }] })))];
  assert.doesNotMatch(all.join(" "), /boss|price list|door|wake/i);
});

test("the closed pool fails for one reason only: it is closed", async () => {
  const { pool, first } = await world();
  assert.equal(goodOf(pool(CLOSED), first), "yyyyyn");
  assert.equal(STATES[pool(CLOSED).config.status], "closed to new loans");
});

test("a pool that no factory of Blend knows is called a copy", async () => {
  const { pool, first } = await world();
  const [[ok, why]] = judge(pool(OPEN), false, first);
  assert.equal(ok, false);
  assert.match(why, /copy/);
});

test("a boss with a key, a strange price list and looser rules are all noticed", async () => {
  const { pools, first } = await world();
  const said = Object.fromEntries(pools.map((pool) => [POOLS[pool.id], judge(pool, true, first)]));
  assert.match(said.Etherfuse[4][1], /One single key controls the pool/);
  assert.match(said.Orbit[4][1], /3 keys control the pool, and 2 of them must sign/);
  assert.match(said.YieldBlox[1][1], /Its own price source/);
  assert.match(said.YieldBlox[2][1], /AQUA/);
  assert.match(said.Orbit[3][1], /Less strict for/);
});

test("the rate is the one that shares really earned", async () => {
  // On the main network, a share of Fixed v2.1's dollars grew by 4.7571% a year between two readings 275
  // seconds apart, at 08:10 in India on 30 December. This reading is six minutes younger.
  const { pool } = await world();
  assert.ok(Math.abs(earns(dollars(pool(OPEN)), pool(OPEN)) - 0.0476) < 0.0004);
  const asleep = earns(dollars(pool(CLOSED)), pool(CLOSED));
  assert.ok(asleep > 0 && asleep < 0.00001);
});

test("the rate follows Blend's three slopes", () => {
  const config = { decimals: 7, util: 8_000_000, r_base: 300_000, r_one: 400_000, r_two: 1_200_000, r_three: 50_000_000 };
  const at = (used) => {
    const data = { b_rate: 10n ** 12n, d_rate: 10n ** 12n, b_supply: 10n ** 13n, d_supply: BigInt(Math.round(used * 1e13)), ir_mod: 10_000_000n };
    return earns({ config, data }, { config: { bstop_rate: 2_000_000 } });
  };
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  near(at(0), 0);
  near(at(0.4), (0.03 + 0.02) * 0.4 * 0.8);
  near(at(0.8), 0.07 * 0.8 * 0.8);
  near(at(0.95), 0.19 * 0.95 * 0.8);
  near(at(1), (0.19 + 5) * 0.8);
});

const SOMEBODY = "CA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUWDA"; // made up for these tests
/** One made-up entry in the ledger of a pool. */
function entry(pool, key, val, { how = "persistent", until } = {}) {
  const contract = nativeToScVal(pool, { type: "address" }).value;
  const durability = xdr.ContractDataDurability[how];
  const where = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({ contract, key, durability }));
  const ext = xdr.ExtensionPoint.fromXdr("AAAAAA==", "base64");
  const what = xdr.LedgerEntryData.contractData(new xdr.ContractDataEntry({ ext, contract, key, durability, val }));
  return { [where.toXdr("base64")]: [what.toXdr("base64"), 1, until] };
}
function positions(pool, { supply = {}, collateral = {}, liabilities = {} }) {
  const map = (held) => xdr.ScVal.scvMap(Object.entries(held).map(([index, amount]) => new xdr.ScMapEntry({ key: nativeToScVal(Number(index), { type: "u32" }), val: nativeToScVal(amount, { type: "i128" }) })));
  const field = (name, held) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(name), val: map(held) });
  const key = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Positions"), nativeToScVal(SOMEBODY, { type: "address" })]);
  return entry(pool, key, xdr.ScVal.scvMap([field("collateral", collateral), field("liabilities", liabilities), field("supply", supply)]));
}
/** A change of rules for a coin that waits at a pool's door since late December. */
function atTheDoor(pool, coin, until) {
  const key = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("ResInit"), nativeToScVal(coin, { type: "address" })]);
  const from = new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("unlock_time"), val: nativeToScVal(1_799_000_000n, { type: "u64" }) });
  return entry(pool, key, xdr.ScVal.scvMap([from]), { how: "temporary", until });
}

test("it finds somebody's savings, and says what they are worth now", async () => {
  const extra = positions(CLOSED, { supply: { 1: 1_000n * 10n ** 7n }, collateral: { 1: 500n * 10n ** 7n } });
  const { ledger, pools } = await world({ extra });
  const [saving, ...others] = await readSavings(ledger, SOMEBODY, pools);
  assert.equal(others.length, 0);
  assert.equal(saving.pool.id, CLOSED);
  assert.equal(saving.borrows, false);
  assert.ok(Math.abs(saving.amount - 1_500 * reserve(dollars(saving.pool)).worth) < 1e-6);
});

test("it says when somebody has borrowed too, and finds nothing where there is nothing", async () => {
  const extra = positions(OPEN, { collateral: { 1: 10n ** 9n }, liabilities: { 0: 5n } });
  const { ledger, pools } = await world({ extra });
  assert.equal((await readSavings(ledger, SOMEBODY, pools))[0].borrows, true);
  const empty = await world();
  assert.deepEqual(await readSavings(empty.ledger, SOMEBODY, empty.pools), []);
});

test("when one public server is busy, the next one is asked", async () => {
  const [busy, fine] = [server({ busy: true }), server()];
  const pools = await readPools(new Ledger([busy, fine]), ids);
  assert.equal(pools.length, 11);
  assert.ok(fine.asked > 0);
  await assert.rejects(readPools(new Ledger([server({ busy: true })]), ids), /too many requests/);
});

test("a change that waits at the door is seen, and one that ran out is not", async () => {
  const AQUA = "CAUIKL3IYGMERDRUN6YSCLWVAKIFG5Q4YJHUKM4S4NJZQIA3BAS6OJPK";
  const { pool, first } = await world({ extra: atTheDoor(OPEN, AQUA, kept.ledger + 1) });
  const [ok, why] = judge(pool(OPEN), true, first)[4];
  assert.equal(ok, false);
  assert.match(why, /A change is planned: AQUA, from 3 January/);
  const old = await world({ extra: atTheDoor(OPEN, AQUA, kept.ledger - 1) });
  assert.equal(goodOf(old.pool(OPEN), old.first), "yyyyyy");
});

test("a new boss at the door is seen", async () => {
  const extra = entry(OPEN, xdr.ScVal.scvSymbol("PropAdmin"), nativeToScVal(SOMEBODY, { type: "address" }), { how: "temporary" });
  const { pool, first } = await world({ extra });
  assert.match(judge(pool(OPEN), true, first)[4][1], /planned that somebody else will control the pool \(CA7Q…UWDA\)/);
  // Fixed v2.1 has its own boss standing there, since the day he came in.
  const same = entry(OPEN, xdr.ScVal.scvSymbol("PropAdmin"), nativeToScVal(pool(OPEN).boss, { type: "address" }), { how: "temporary" });
  const calm = await world({ extra: same });
  assert.equal(goodOf(calm.pool(OPEN), calm.first), "yyyyyy");
});

test("a pool that nobody has used for long is archived, and still readable", async () => {
  const [id] = ids.slice(-1);
  const key = new Contract(id).getFootprint().toXdr("base64");
  const extra = { [key]: [kept.entries[key][0], 1, kept.ledger - 1] };
  const { pool } = await world({ extra });
  assert.equal(STATES[pool(id).config.status], "never opened");
});

test("new pools are found, page after page", async () => {
  const latest = 50_000;
  const made = { 12_000: ids[3], 47_000: SOMEBODY };
  const asked = [];
  const network = {
    getHealth: async () => ({ oldestLedger: 20_000 - 10_000 }),
    getEvents: async ({ startLedger, cursor, filters }) => {
      assert.deepEqual(filters[0].contractIds, MAKERS);
      const from = startLedger ?? Number(BigInt(cursor.split("-")[0]) >> 32n) + 1;
      asked.push(from);
      const to = Math.min(from + 9_999, latest);
      const events = Object.entries(made).filter(([at]) => at >= from && at <= to).map(([, id]) => ({ value: nativeToScVal(id, { type: "address" }) }));
      return { events, latestLedger: latest, cursor: `${BigInt(to) << 32n}-0000000000` };
    },
  };
  assert.deepEqual(await newPools(new Ledger([network])), { ids: [ids[3], SOMEBODY], until: latest });
  assert.ok(asked.length > 3);
  asked.length = 0;
  assert.deepEqual(await newPools(new Ledger([network]), 49_000), { ids: [], until: latest });
  assert.deepEqual(asked, [49_000]);
});

// ------------------------------------------------------------------------------------------- the alarm

const twice = async (change) => {
  const { pools } = await world();
  const before = reading(pools, POOLS, 1, "2026-12-30T02:00:00.000Z");
  const later = (await world()).pools;
  change(later.find(({ id }) => id === OPEN));
  return changes(before, reading(later, POOLS, 2, "2026-12-30T03:00:00.000Z"));
};

test("the alarm stays quiet when nothing happens, and when savings only grow", async () => {
  assert.deepEqual(await twice(() => {}), []);
  assert.deepEqual(await twice((pool) => (dollars(pool).data.b_rate += 10n ** 6n)), []);
});

test("the alarm rings when a pool closes", async () => {
  const news = await twice((pool) => (pool.config.status = 3));
  assert.deepEqual(news, ["Fixed v2.1 was open. Now it is closed to new loans.", "Fixed v2.1 no longer passes all six safety questions."]);
});

test("the alarm rings for a new boss, new prices, a new coin and a loss", async () => {
  const boss = await twice((pool) => Object.assign(pool, { boss: SOMEBODY, bossCode: "00" }));
  assert.match(boss.join(" "), /somebody else controls the pool now \(CA7Q…UWDA\)/);
  assert.match((await twice((pool) => (pool.config.oracle = SOMEBODY))).join(" "), /uses another price source now/);
  assert.match((await twice((pool) => (pool.nextBoss = SOMEBODY))).join(" "), /planned that somebody else will control the pool \(CA7Q…UWDA\)/);
  assert.match((await twice((pool) => pool.waiting.push({ coin: DOLLAR, from: 1 }))).join(" "), /a change is planned for USDC/);
  assert.match((await twice((pool) => pool.coins.push({ ...pool.coins[0], coin: SOMEBODY }))).join(" "), /accepts a new coin: CA7Q…UWDA/);
  const loss = await twice((pool) => (dollars(pool).data.b_rate = (dollars(pool).data.b_rate * 9n) / 10n));
  assert.deepEqual(loss, ["Fixed v2.1 lost money. Savings in USDC are worth 10.0% less than at the last check."]);
});

test("the feed is well formed, whatever a pool calls itself", () => {
  const text = feed([{ time: "2026-12-30T03:00:00.000Z", text: 'A pool <b>"&' }]);
  assert.match(text, /<title>A pool &#60;b&#62;&#34;&#38;<\/title>/);
  assert.equal(text.match(/<item>/g).length, 1);
});

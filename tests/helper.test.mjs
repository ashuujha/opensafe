// Does the helper see a coin that waits at a pool's door? `node --test tests/helper.test.mjs`
//
// The safe, the pools and the network here only answer what the real ones would. The real safe's side of it is
// in tests/tests/bell.rs: there the money comes home when somebody names such a coin.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Address, Contract, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Refused } from "../web/chain.mjs";
import { announcements, doorOf, doorman, watcher } from "../scripts/helper.mjs";

const address = (n) => StrKey.encodeContract(Buffer.alloc(32, n));
const [POOL, OTHER, USD, XLM, FAKE] = [1, 2, 3, 4, 5].map(address);
const [ME, SOMEBODY] = ["GMINE", "GSOMEBODY"];
const RULES_CAN_CHANGE = 5;
const LATEST = 60_000;
// What Blend's own code announced on testnet on 30 December 2026, when a coin was put at a pool's door.
const REAL_COIN = "CAB3PMTGPORHB7BKKJ34KP2KQXXCJMYPBMJLIBAIZ5KJXN3DZWJK7DWV";
const REAL_ANNOUNCEMENT =
  "AAAAEAAAAAEAAAACAAAAEgAAAAEDt7Jme6Jw/CpSd8U/SoXuJLMPCxK0BAjPVJu3Y82SrwAAABEAAAABAAAADQAAAA8AAAAIY19mYWN0b3IAAAADAHJw4AAAAA8AAAAIZGVjaW1hbHMAAAADAAAABwAAAA8AAAAHZW5hYmxlZAAAAAAAAAAAAQAAAA8AAAAFaW5kZXgAAAAAAAADAAAAAQAAAA8AAAAIbF9mYWN0b3IAAAADAHJw4AAAAA8AAAAIbWF4X3V0aWwAAAADAIlUQAAAAA8AAAAGcl9iYXNlAAAAAAADAAST4AAAAA8AAAAFcl9vbmUAAAAAAAADAAYagAAAAA8AAAAHcl90aHJlZQAAAAADAvrwgAAAAA8AAAAFcl90d28AAAAAAAADABJPgAAAAA8AAAAKcmVhY3Rpdml0eQAAAAAAAwAAABQAAAAPAAAACnN1cHBseV9jYXAAAAAAAAoAAAAAAAAAAA3gtrOnZAAAAAAADwAAAAR1dGlsAAAAAwB6EgA=";

/** A server that remembers 25,000 ledgers and searches 10,000 in one go, as Stellar's do. */
function network(announced, { broken = false } = {}) {
  const asked = [];
  const cursorAt = (ledger) => `${(BigInt(ledger) << 32n).toString().padStart(19, "0")}-0000000000`;
  return {
    asked,
    getHealth: async () => ({ oldestLedger: LATEST - 25_000 }),
    getEvents: async ({ startLedger, cursor, filters }) => {
      if (broken) throw new Error("the server is busy");
      asked.push(startLedger ?? cursor);
      const from = startLedger ?? Number(BigInt(cursor.split("-")[0]) >> 32n) + 1;
      const to = Math.min(from + 9_999, LATEST);
      const [{ contractIds, topics }] = filters;
      assert.equal(topics[0][0], nativeToScVal("queue_set_reserve", { type: "symbol" }).toXdr("base64"));
      const events = announced
        .filter(([pool, , ledger]) => contractIds.includes(pool) && ledger >= from && ledger <= to)
        .map(([pool, coin]) => ({
          contractId: new Contract(pool),
          value: xdr.ScVal.scvVec([Address.fromString(coin).toScVal(), nativeToScVal({ c_factor: 9_500_000 })]),
        }));
      return { events, cursor: cursorAt(to), latestLedger: LATEST };
    },
  };
}

const poolThatTakes = (id, ...coins) => ({
  id,
  look: async (_, name) => (assert.equal(name, "get_reserve_list"), coins),
});

/** The safe, with its money in `place`. `waiting` are the coins at each pool's door. */
function safeWith(place, waiting = {}, answers = {}) {
  const calls = [];
  const wrong = (pool, hint) => answers[pool] ?? (waiting[pool]?.includes(hint) ? RULES_CAN_CHANGE : 0);
  return {
    calls,
    look: async (_, name, args) => {
      if (name === "books") return { place, helper: SOMEBODY, loose: 20n };
      if (name === "worth") return 100n;
      if (name === "ask") return wrong(args.place, args.hint);
      if (name === "paid") return args.place === POOL ? 440_000n : 110_000n;
      if (name === "free") return 0n;
      throw new Error(`nobody should ask for ${name}`);
    },
    call: async (_, name, args) => {
      calls.push([name, args]);
      if (name === "ring" && !wrong(args.place, args.hint)) throw new Refused("Error(Contract, #13)");
      return { hash: "00" };
    },
  };
}

function helperFor(safe, net, listed = [], inside = [USD, XLM]) {
  const log = [];
  const pools = [["Better", POOL], ["Steady", OTHER]].map(([name, id]) => {
    return [name, id, doorOf(net, ME, poolThatTakes(id, ...inside), listed)];
  });
  return { log, round: watcher({ me: ME, id: ME, safe, pools, say: (text) => log.push(text) }) };
}
const rings = (safe) => safe.calls.filter(([name]) => name === "ring").map(([, args]) => args);
const pointedAt = (safe) => safe.calls.filter(([name]) => name === "carry").map(([, { to }]) => to);

const HONEST = [[POOL, USD, 40_000], [POOL, XLM, 40_001], [OTHER, USD, 40_002], [OTHER, XLM, 40_003]];

test("he rings for a coin that waits at the door of the safe's pool, and names it", async () => {
  const safe = safeWith(POOL, { [POOL]: [FAKE] });
  const { round, log } = helperFor(safe, network([...HONEST, [POOL, FAKE, 41_000]]));
  await round();
  assert.deepEqual(rings(safe), [{ who: ME, place: POOL, hint: FAKE }]);
  assert.match(log.join("\n"), /Better has the coin .* waiting at its door, ringing the bell/);
});

test("he does not point the safe back at that pool", async () => {
  const waiting = { [POOL]: [FAKE] };
  const net = network([...HONEST, [POOL, FAKE, 41_000]]);
  const home = safeWith(undefined, waiting);
  const { round } = helperFor(home, net);
  for (let i = 0; i < 3; i++) await round();
  assert.deepEqual(rings(home), []); // nothing of ours is there
  assert.deepEqual(pointedAt(home), [OTHER, OTHER, OTHER]);
});

test("he stays quiet for a normal pool, round after round", async () => {
  const safe = safeWith(POOL);
  const { round, log } = helperFor(safe, network(HONEST));
  for (let i = 0; i < 5; i++) await round();
  assert.deepEqual(rings(safe), []);
  assert.doesNotMatch(log.join("\n"), /ringing|door/);
});

test("he stays quiet when a coin was announced but no longer waits", async () => {
  const safe = safeWith(POOL); // the boss took it back
  const { round } = helperFor(safe, network([...HONEST, [POOL, FAKE, 41_000]]));
  await round();
  assert.deepEqual(rings(safe), []);
});

test("a coin at the door of another pool is no reason to ring for ours", async () => {
  const safe = safeWith(POOL, { [OTHER]: [FAKE] });
  const { round } = helperFor(safe, network([...HONEST, [OTHER, FAKE, 41_000]]));
  await round();
  assert.deepEqual(rings(safe), []);
});

test("a coin older than the network's memory is found through the price list", async () => {
  const waiting = { [POOL]: [FAKE] };
  const forgotten = network([[POOL, FAKE, 1_000]]);
  const blind = safeWith(POOL, waiting);
  await helperFor(blind, forgotten).round();
  assert.deepEqual(rings(blind), []); // this is what he misses when the list cannot say what is on it
  const safe = safeWith(POOL, waiting);
  await helperFor(safe, forgotten, [USD, XLM, FAKE]).round();
  assert.deepEqual(rings(safe), [{ who: ME, place: POOL, hint: FAKE }]);
});

test("when he cannot look at the door, he still rings for every other wrong answer", async () => {
  const net = network([], { broken: true });
  const fine = safeWith(POOL);
  const { round, log } = helperFor(fine, net);
  await round();
  assert.deepEqual(rings(fine), []);
  assert.match(log.join("\n"), /could not look at the door of Better: the server is busy/);
  const closed = safeWith(POOL, {}, { [POOL]: 6 });
  await helperFor(closed, net).round();
  assert.deepEqual(rings(closed), [{ who: ME, place: POOL, hint: undefined }]);
});

test("he can read a real announcement of Blend", async () => {
  const net = network([]);
  net.getEvents = async () => ({
    events: [{ value: xdr.ScVal.fromXdr(REAL_ANNOUNCEMENT, "base64") }],
    cursor: `${BigInt(LATEST) << 32n}-0000000000`,
    latestLedger: LATEST,
  });
  assert.deepEqual(await announcements(net, POOL)(), [REAL_COIN]);
});

test("the first look goes back as far as the network remembers, and later ones only read what is new", async () => {
  const net = network([[POOL, FAKE, LATEST - 3]]);
  const look = announcements(net, POOL);
  assert.deepEqual(await look(), [FAKE]);
  assert.equal(net.asked.length, 3);
  assert.deepEqual(await look(), [FAKE]);
  assert.equal(net.asked.length, 4);
});

test("a Sunny that stays closed for two rounds is opened again", async () => {
  let status = 0;
  const calls = [];
  const find = async () => ({
    look: async () => ({ status }),
    call: async (key, name, args) => (calls.push([name, args.status]), (status = args.status), { hash: "abc" }),
  });
  const sunny = { id: POOL, boss: OTHER, phrase: "everybody may have this" };
  const look = await doorman(sunny, ME, () => {}, find);
  await look();
  status = 2; // somebody plays right now: that is no reason to open it
  await look();
  assert.deepEqual(calls, []);
  await look();
  assert.deepEqual(calls, [["set_status", 0]]);
  await look();
  assert.equal(calls.length, 1);
});

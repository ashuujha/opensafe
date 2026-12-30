// The show without a network: does every step cope with other people who play at the same time?
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Refused } from "../web/chain.mjs";
import { Drill, ROBOTS } from "../web/drill.mjs";

const record = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const no = (code) => new Refused(`HostError: Error(Contract, #${code})`);

/** A drill whose contracts answer from here. `calls` remembers what was sent. */
function stand({ status = 0, refuse = {} } = {}) {
  const state = { status, place: record.pools.sunny.id };
  const calls = [];
  const drill = new Drill(record);
  drill.robot = { publicKey: () => "GROBOT" };
  drill.pool = { look: async () => ({ status: state.status }) };
  drill.boss = { call: async (key, name, args) => (calls.push(`${name} ${args.status}`), (state.status = args.status), { hash: "h", at: 100 }) };
  drill.safe = {
    look: async (asker, name) => (name === "ask" ? (state.status > 1 ? 6 : 0) : { place: state.place }),
    call: async (key, name, args) => {
      calls.push(name);
      const code = refuse[name]?.shift();
      if (code) throw no(code);
      if (name === "ring") state.place = undefined;
      return { hash: name, at: 105 };
    },
  };
  return { drill, state, calls };
}

test("the names of the robots fit the pools in the record", () => {
  for (const [, pool] of ROBOTS) assert.ok(record.pools[pool].id);
});

test("the robot rings only after the pool has closed", async () => {
  const { drill, calls } = stand();
  const guarding = drill.guard("sunny");
  await new Promise((done) => setTimeout(done, 1500));
  assert.deepEqual(calls, []);
  const closed = await drill.close();
  const rang = await guarding;
  assert.deepEqual(calls, ["set_status 2", "ring"]);
  assert.equal(rang.at - closed.at, 5);
  let seen = 0;
  await stand({ status: 2 }).drill.guard("sunny", () => seen++);
  assert.equal(seen, 1);
});

test("another helper may be faster at the bell", async () => {
  const { drill, state } = stand({ status: 2, refuse: { ring: [14] } });
  state.place = undefined;
  assert.deepEqual(await drill.guard("sunny"), {});
});

test("a bell that fails while the money is still in the closed pool is not called a success", async () => {
  const { drill } = stand({ status: 2, refuse: { ring: [18] } });
  await assert.rejects(drill.guard("sunny"), { code: 18 });
});

test("if somebody else has just closed Sunny, the robot opens it and tries again", async () => {
  const { drill, calls } = stand({ status: 2, refuse: { carry: [6] } });
  assert.equal((await drill.carry("sunny")).hash, "carry");
  assert.deepEqual(calls, ["carry", "set_status 0", "carry"]);
});

test("no other no is argued with", async () => {
  const { drill, calls } = stand({ refuse: { carry: [11] } });
  await assert.rejects(drill.carry("better"), { code: 11 });
  assert.deepEqual(calls, ["carry"]);
});

test("the public key of Sunny is the one that its boss obeys", () => {
  assert.equal(new Drill(record).keeper.publicKey(), "GAZBXYFZFZ6BILPXIVZJSWTQ3M7S4SQEWFGF4RIZOHYGFSDCU4IOOECX");
});

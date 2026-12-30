// The link of a pot, the pass that is made with it, and which failed calls count as a theft.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Address, Keypair, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { Pots, readTicket, ticket } from "../web/pots.mjs";

const record = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const pots = new Pots(record);
pots.contract = { id: record.pots.id };
const seed = Uint8Array.from({ length: 32 }, (_, i) => (i * 41 + 250) % 256);
const { anna, boris } = record.people;

test("a link says which pot it is, and holds the key to its door", () => {
  const { id, seed: back } = readTicket(`#${ticket(12, seed)}`);
  assert.equal(id, 12);
  assert.deepEqual([...back], [...seed]);
  assert.match(ticket(12, seed), /^12\.[\w-]{43}$/); // nothing in it that a chat would break
});

test("anything else is not a link to a pot", () => {
  for (const text of ["", "#", "#pools", "#12", "#12.short", `#x.${"a".repeat(43)}`, `#12.${"a".repeat(44)}`, `#12.${"<".repeat(43)}`]) {
    assert.equal(readTicket(text), undefined, text);
  }
});

test("a pass is good for one person in one pot", () => {
  const door = Keypair.fromRawEd25519Seed(seed);
  const words = (id, who) => xdr.ScVal.scvVec([new Address(record.pots.id).toScVal(), nativeToScVal(id, { type: "u32" }), new Address(who).toScVal()]).toXDR();
  const pass = pots.pass(3, seed, anna);
  assert.equal(door.verify(words(3, anna), pass), true);
  assert.equal(door.verify(words(4, anna), pass), false);
  assert.equal(door.verify(words(3, boris), pass), false);
});

test("only a real theft is called one", async () => {
  const call = (id, ok, ...words) => ({
    id,
    type: "invoke_host_function",
    transaction_successful: ok,
    transaction_hash: `hash${id}`,
    created_at: "2026-12-30T07:00:00Z",
    parameters: words.map((word) => ({ type: "x", value: word.toXDR("base64") })),
  });
  const [here, safe, me] = [record.pots.id, record.opensafe.id, anna].map((id) => new Address(id).toScVal());
  const word = (text) => nativeToScVal(text, { type: "symbol" });
  const pot = (id) => nativeToScVal(id, { type: "u32" });
  const shares = (amount) => nativeToScVal(amount, { type: "i128" });
  const all = 1_000_000_000_000_000n;
  const records = [
    call(1, false, here, word("take"), pot(3), me, shares(all)), // the theft
    call(2, false, safe, word("leave"), here, shares(5n)), // around the back
    call(3, false, here, word("take"), pot(3), me, shares(9_000_000_000n)), // his own $900, and two calls met
    call(4, false, here, word("take"), pot(8), me, shares(all)), // another pot
    call(5, true, here, word("take"), pot(3), me, shares(20n)),
    call(6, false, here, word("yes"), pot(3), me, pot(1)),
    { id: 7, type: "payment", transaction_successful: false },
  ];
  const real = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ _embedded: { records } }) });
  try {
    assert.deepEqual((await pots.tries(3, anna)).map(({ hash }) => hash), ["hash1", "hash2"]);
  } finally {
    globalThis.fetch = real;
  }
});

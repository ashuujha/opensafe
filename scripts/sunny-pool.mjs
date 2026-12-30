// Adds one more pool to what is live on testnet: Sunny. It is honest, insured and pays the most, and everybody holds
// its key: the phrase below. So a visitor of the page can really close it, and see what the safe does. Its boss is a
// contract with tied hands, so the key can open and close the pool, and nothing else.
//
// No new contract, and the safe is not touched. The pool comes from the same factory as the others, and the money comes
// from the page's own faucet, $1,000 at a time. `npm run sunny-pool`
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { Asset } from "@stellar/stellar-sdk";
import { Deployed, keyOf, newAccount, patience, pay, randomBytes, server, trust, sleep } from "../web/chain.mjs";

const PHRASE = "OpenSafe: this key is public. Anybody may close Sunny, and anybody may open it again.";
const USD = 10_000_000n;
const PEOPLE = 10; // who fetch play money, side by side
const TRIPS = 10; // how often each of them goes
const INSURANCE = [15_000n, 15_000n, 8_000n]; // dollars that buy the insurance. It takes no more than a third at once
const LOANS = 80n; // percent of the savings that are lent out

patience.withRefusals = true; // a server can be a ledger behind
const file = (path) => new URL(`../${path}`, import.meta.url);
const blends = (name) => readFileSync(file(`vendor/blend/wasm/${name}.wasm`));
const record = JSON.parse(readFileSync(file("deployments/testnet.json")));
const began = Date.now();
const say = (text) => console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)}s  ${text}`);

const usd = { id: record.coins.usd, asset: new Asset("TUSD", record.people.issuer) };
const keeper = keyOf(PHRASE);
await server.fundAddress(keeper.publicKey()).catch(() => say("the keeper has an account already"));
const [boss, bank] = [await newAccount(), await newAccount()];
await trust(bank, usd);
const bankId = bank.publicKey();

const faucet = await Deployed.find(record.faucet);
await Promise.all(
  Array.from({ length: PEOPLE }, async (_, i) => {
    await sleep(i * 0.7);
    const who = await newAccount();
    await trust(who, usd);
    for (let trip = 0; trip < TRIPS; trip++) await faucet.call(who, "give", { to: who.publicKey() });
    await pay(who, bank, usd, TRIPS * 1_000);
  }),
);
let cash = BigInt(PEOPLE * TRIPS * 1_000);
say(`the bank has $${cash}`);

// Insurance: dollars buy shares of the coin that Blend's insurance is made of.
const comet = new Deployed(record.blend.comet, blends("comet"));
for (const amount of INSURANCE) {
  const args = { token_in: usd.id, token_amount_in: amount * USD, min_pool_amount_out: 0n, user: bankId };
  await comet.call(bank, "dep_tokn_amt_in_get_lp_tokns_out", args);
  cash -= amount;
}
const shares = await comet.look(bankId, "balance", { id: bankId });
say(`insurance: ${Number(shares) / 1e7} shares`);

const factory = new Deployed(record.blend.poolFactory, blends("pool_factory"));
const made = await factory.call(boss, "deploy", {
  admin: boss.publicKey(),
  name: "Sunny",
  salt: randomBytes(32),
  oracle: record.priceLists.common,
  backstop_take_rate: 2_000_000,
  max_positions: 10,
  min_collateral: 0n,
});
const pool = new Deployed(made.value, blends("pool"));
const dollars = {
  index: 0,
  decimals: 7,
  c_factor: 9_500_000,
  l_factor: 9_500_000,
  util: 8_000_000,
  max_util: 9_000_000,
  r_base: 500_000, // pays more than Better
  r_one: 500_000,
  r_two: 1_200_000,
  r_three: 50_000_000,
  reactivity: 0, // the rate stays where it is
  supply_cap: 10n ** 18n,
  enabled: true,
};
await pool.call(boss, "queue_set_reserve", { asset: usd.id, metadata: dollars });
await pool.call(boss, "set_reserve", { asset: usd.id });
const backstop = new Deployed(record.blend.backstop, blends("backstop"));
await backstop.call(bank, "deposit", { from: bankId, pool_address: pool.id, amount: shares });
await pool.call(boss, "set_status", { pool_status: 3 });
await pool.call(boss, "update_status");
say(`Sunny ${pool.id}, status ${(await pool.look(bankId, "get_config")).status}`);

// The bank saves and borrows in turns, until four fifths of the savings are lent out.
let [saved, borrowed] = [0n, 0n];
while (cash >= 1_000n) {
  saved += cash;
  const more = (saved * LOANS) / 100n - borrowed;
  const requests = [
    { request_type: 2, address: usd.id, amount: cash * USD },
    { request_type: 4, address: usd.id, amount: more * USD },
  ];
  await pool.call(bank, "submit", { from: bankId, spender: bankId, to: bankId, requests });
  borrowed += more;
  cash = more;
}
say(`$${saved} saved, $${borrowed} borrowed`);

const bosses = await Deployed.find(record.bossMaker.id);
const args = { owner: keeper.publicKey(), pool: pool.id, salt: randomBytes(32) };
const tied = await Deployed.find((await bosses.call(boss, "make", args)).value);
await pool.call(boss, "propose_admin", { new_admin: tied.id });
await tied.call(boss, "take");
const safe = await Deployed.find(record.opensafe.id);
const answer = await safe.look(bankId, "ask", { place: pool.id, hint: undefined });
say(`the safe's six questions: ${answer === 0 ? "all good" : `no at ${answer}`}`);
if (answer !== 0) throw new Error("the safe does not like Sunny");
await safe.call(boss, "note", { place: pool.id });
for (const [name, { id }] of Object.entries(record.pools)) {
  if (name === "steady" || name === "better") say(`${name} is still insured: ${(await safe.look(bankId, "ask", { place: id, hint: undefined })) === 0}`);
}

record.pools.sunny = { id: pool.id, boss: tied.id, phrase: PHRASE, made: made.hash };
writeFileSync(file("deployments/testnet.json"), `${JSON.stringify(record, null, 2)}\n`);
const explorer = "https://stellar.expert/explorer/testnet";
appendFileSync(
  file("docs/TESTNET.md"),
  `
Added for the demo page: Sunny, [${pool.id}](${explorer}/contract/${pool.id})
([transaction](${explorer}/tx/${made.hash})). It is honest, insured and pays the most. Its key is public on purpose: anybody may
close it and open it again, and nothing else, because its boss is a [contract with tied hands](${explorer}/contract/${tied.id}).
`,
);
console.log(`OUT sunny ${pool.id} boss ${tied.id} keeper ${keeper.publicKey()}`);

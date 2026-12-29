// Adds one more pool to what is live on testnet: Old Pool. It is closed to new loans, nobody borrows there,
// and savings in it earn nothing, like Blend's old main pool. The demo page puts a visitor's play money
// there, so that "Move my savings in" has something to move. `npm run testnet` runs this after the story.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { Deployed, newAccount, randomBytes } from "../web/chain.mjs";

const ON_ICE = 2; // Blend's word for: no new loans. Savings can still come and go

const file = (path) => new URL(`../${path}`, import.meta.url);
const blends = (name) => readFileSync(file(`vendor/blend/wasm/${name}.wasm`));
const record = JSON.parse(readFileSync(file("deployments/testnet.json")));

const boss = await newAccount();
const factory = new Deployed(record.blend.poolFactory, blends("pool_factory"));
const made = await factory.call(boss, "deploy", {
  admin: boss.publicKey(),
  name: "Old Pool",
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
  r_base: 300_000,
  r_one: 400_000,
  r_two: 1_200_000,
  r_three: 50_000_000,
  reactivity: 20,
  supply_cap: 10n ** 18n,
  enabled: true,
};
await pool.call(boss, "queue_set_reserve", { asset: record.coins.usd, metadata: dollars });
await pool.call(boss, "set_reserve", { asset: record.coins.usd });
const closed = await pool.call(boss, "set_status", { pool_status: ON_ICE });

record.pools.old = { id: pool.id, boss: boss.publicKey(), closed: closed.hash };
writeFileSync(file("deployments/testnet.json"), `${JSON.stringify(record, null, 2)}\n`);
const explorer = "https://stellar.expert/explorer/testnet";
appendFileSync(
  file("docs/TESTNET.md"),
  `
Added for the demo page: Old Pool, [${pool.id}](${explorer}/contract/${pool.id}). It is closed to new loans
([transaction](${explorer}/tx/${closed.hash})), nobody borrows there, and savings in it earn nothing. "Move my savings
in" on the page takes a visitor's play money out of it and into the safe with one signature.
`,
);
console.log(`Old Pool ${pool.id}`);

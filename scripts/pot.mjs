// Adds the contract for the pots to what is live on testnet. The safe is not touched: to it, the pots are one more saver.
// Build the contracts first. `npm run pot`
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { Asset, hash } from "@stellar/stellar-sdk";
import { deploy, newAccount, patience, trust, upload } from "../web/chain.mjs";

patience.withRefusals = true; // a server can be a ledger behind
const file = (path) => new URL(`../${path}`, import.meta.url);
const record = JSON.parse(readFileSync(file("deployments/testnet.json")));
const wasm = readFileSync(file("target/wasm32v1-none/release/pot.wasm"));

const [maker, hotel] = [await newAccount(), await newAccount()];
await trust(hotel, { asset: new Asset("TUSD", record.people.issuer) }); // it can be paid. Its key ends with this program
await upload(maker, wasm);
const pots = await deploy(maker, wasm, { safe: record.opensafe.id, cash: record.coins.usd });
const setup = await pots.look(maker.publicKey(), "setup");
if (setup.safe !== record.opensafe.id || setup.cash !== record.coins.usd) throw new Error("the pots do not know their safe");

record.pots = { id: pots.id, codeHash: Buffer.from(hash(wasm)).toString("hex") };
record.people.hotel = hotel.publicKey();
writeFileSync(file("deployments/testnet.json"), `${JSON.stringify(record, null, 2)}\n`);
const explorer = "https://stellar.expert/explorer/testnet";
appendFileSync(
  file("docs/TESTNET.md"),
  `
Added on 30 December 2026: the pots, [${pots.id}](${explorer}/contract/${pots.id}). They keep their money in the same safe as
everybody else. The safe did not change. The "hotel" that gets paid in the demo is an account of ours,
[${record.people.hotel}](${explorer}/account/${record.people.hotel}).
`,
);
console.log(`OUT pots ${pots.id} code ${record.pots.codeHash} hotel ${record.people.hotel}`);

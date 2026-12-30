// Does the README tell the truth? This looks up every step of the story on Stellar's test network again, and
// compares the safe's code there with the code that is built here (after `stellar contract build`).
import { existsSync, readFileSync } from "node:fs";
import { hash } from "@stellar/stellar-sdk";
import { server } from "../web/chain.mjs";

const HORIZON = "https://horizon-testnet.stellar.org";
const file = (path) => new URL(`../${path}`, import.meta.url);
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const record = JSON.parse(readFileSync(file("deployments/testnet.json")));
let wrong = 0;
const check = (ok, text) => {
  console.log(`${ok ? "yes" : "NO "}  ${text}`);
  if (!ok) wrong++;
};

for (const { who, what, transaction } of record.story) {
  const answer = await fetch(`${HORIZON}/transactions/${transaction}`);
  const { successful } = await answer.json();
  const shouldFail = what.startsWith("tries to");
  const how = successful === undefined ? "not found" : successful ? "succeeded" : "failed";
  check(successful === !shouldFail, `${who} ${what}: ${how}  ${transaction.slice(0, 10)}…`);
}

const live = hex(hash(await server.getContractWasmByContractId(record.opensafe.id)));
check(live === record.opensafe.codeHash, `the safe runs the code in the record: ${live}`);
const built = file("target/wasm32v1-none/release/opensafe.wasm");
if (existsSync(built)) check(hex(hash(readFileSync(built))) === live, "and that is the code built here");
else console.log("     (build the contracts to compare the code too)");
const pots = hex(hash(await server.getContractWasmByContractId(record.pots.id)));
check(pots === record.pots.codeHash, `the pots run the code in the record: ${pots}`);
const pot = file("target/wasm32v1-none/release/pot.wasm");
if (existsSync(pot)) check(hex(hash(readFileSync(pot))) === pots, "and that is the code built here");

console.log(wrong ? `\n${wrong} of these are not as written.` : "\nEverything is as written.");
process.exit(wrong ? 1 : 0);

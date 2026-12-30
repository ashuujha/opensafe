// Plays the whole show without a page, on the live test network, and says how long everything took. `npm run drill`
import { readFileSync } from "node:fs";
import { Drill, ROBOTS } from "../web/drill.mjs";
import { newAccount, server } from "../web/chain.mjs";

const record = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const drill = new Drill(record);
let began = Date.now();
const say = (text) => (console.log(`OUT ${((Date.now() - began) / 1000).toFixed(1).padStart(5)}s  ${text}`), (began = Date.now()));
const away = async () => {
  const [worth, books] = [await drill.look("worth"), await drill.look("books")];
  const name = Object.keys(record.pools).find((key) => record.pools[key].id === books.place) ?? "nowhere";
  return `$${(Number(worth) / 1e7).toFixed(2)} in the safe, $${(Number(worth - books.loose) / 1e7).toFixed(2)} away, in ${name}`;
};

const [me] = await Promise.all([newAccount(), drill.prepare()]);
say(`ready. ${await away()}`);
const asleep = await drill.sleep(me);
say(`asleep ${asleep.hash}`);
const awake = await drill.wake(me);
say(`awake ${awake.hash}`);
const answers = [];
for (const [robot, pool] of ROBOTS) answers.push([robot, await drill.ask(pool)]);
say(`the robots: ${answers.map(([robot, answer]) => `${robot} ${answer === 0 ? "yes" : `no at ${answer}`}`).join(", ")}`);
if (answers.map(([, answer]) => answer).join() !== "2,5,0") throw new Error("the safe did not answer 2, 5 and 0");
const carried = await drill.carry("sunny", say);
say(`Careful carried ${carried.hash}. ${await away()}`);
const { sequence } = await server.getLatestLedger();
const [closed, rang] = await Promise.all([drill.close(), drill.guard("sunny")]);
say(`closed ${closed.hash}, rang ${rang.hash}, home ${await drill.seconds("sunny", sequence)} seconds later by the ledger's events (${rang.at - closed.at} by our calls). ${await away()}`);
if ((await drill.look("books")).place === record.pools.sunny.id) throw new Error("the money is still in the closed pool");
const again = await drill.carry("better", say);
say(`working again ${again.hash}. ${await away()}`);
await drill.reopen();
say("Sunny is open again");
const { value, hash, parcel } = await drill.leave(me, (await newAccount()).publicKey());
say(`took out $${(Number(value) / 1e7).toFixed(7)} and sent it to another wallet${parcel ? " as a parcel" : ""} ${hash}`);
if (value < 9_999_000_000n) throw new Error("some of the money is missing");

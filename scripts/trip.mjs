// Three friends, one pot, on the live test network and without a page: they fill it, two of them try to run away with it,
// and the hotel is paid. `npm run trip`
import { readFileSync } from "node:fs";
import { Pots } from "../web/pots.mjs";
import { balance, newAccount } from "../web/chain.mjs";

const record = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const pots = await new Pots(record).find();
let began = Date.now();
const say = (text) => (console.log(`OUT ${((Date.now() - began) / 1000).toFixed(1).padStart(5)}s  ${text}`), (began = Date.now()));
const must = (fine, what) => {
  if (!fine) throw new Error(`this went wrong: ${what}`);
};
const usd = (dollars) => BigInt(dollars) * 10_000_000n;
const told = (stroops) => `$${(Number(stroops) / 1e7).toFixed(2)}`;
const no = (call) => call.then(() => 0, (error) => error.code || error.message);

const [ashu, riya, sam, eve] = await Promise.all([1, 2, 3, 4].map(newAccount));
await Promise.all([ashu, riya, sam, eve].map((who) => pots.allowance(who)));
say("four people with $1,000 each");
const { id, seed, hash } = await pots.make(ashu, "Ashu", "Goa trip", usd(300));
say(`Ashu made pot ${id} with $300 ${hash}`);
await Promise.all([pots.enter(id, seed, riya, "Riya", usd(200)), pots.enter(id, seed, sam, "Sam", usd(100))]);
const full = await pots.read(id);
say(`Riya and Sam came in with the link. ${full.members.map((member) => `${member.nick} ${told(member.has)}`).join(", ")}. All: ${told(full.worth)}`);
must(full.worth > usd(600) - 100n && full.members.length === 3, "the pot is not full");

const wrong = await no(pots.enter(id, new Uint8Array(32).fill(1), eve, "Eve", usd(1)));
must(wrong !== 0, "Eve came in without the link");
say(`Eve has no link: ${String(wrong).slice(0, 90)}`);
await pots.lock(id, riya, true);
const late = await no(pots.enter(id, seed, eve, "Eve", usd(1)));
must(late === 111, `Eve and the locked pot: ${late}`);
say("Riya locked the pot. Now Eve has the link, and it does not help her");
const stolen = await pots.runAway(id, ashu, full.members[0].shares);
must(stolen.code === 108, `run away: ${stolen.code}`);
say(`Ashu, who made it, tried to take everything. No (${stolen.code}). ${stolen.hash}`);
const around = await pots.goAround(id, sam, full.members.find(({ nick }) => nick === "Sam").shares);
say(`Sam asked the safe directly, in the name of the pots. No. ${around.hash}`);
must((await pots.ask(id, sam, sam.publicKey(), usd(600) - 1_000n, "Hotel")).value === false, "Sam paid himself");
must((await no(pots.yes(id, riya, 7))) === 109, "a yes for another bill counted");
await pots.no(id, riya, 1);
say("Sam asked the pot to pay it all to himself. Riya said no");

const before = await balance(record.people.hotel, pots.dollar);
await pots.ask(id, ashu, record.people.hotel, usd(450), "Hotel, 3 nights");
must((await pots.yes(id, riya, 2)).value === false, "it was paid too early");
const last = await pots.yes(id, sam, 2);
must(last.value === true && (await balance(record.people.hotel, pots.dollar)) - before === usd(450), "the hotel did not get its money");
say(`everybody said yes, and the hotel got $450 ${last.hash}`);
const rest = await pots.read(id);
say(`left: ${rest.members.map((member) => `${member.nick} ${told(member.has)}`).join(", ")}`);
const of = (who) => rest.members.find((member) => member.who === who.publicKey()).shares;
const back = await Promise.all([ashu, riya, sam].map((who) => pots.take(id, who, of(who))));
say(`everybody took his own part back: ${back.map(({ value }) => told(value)).join(", ")}`);
must(back.reduce((sum, { value }) => sum + value, 0n) > usd(150) - 100n, "something is missing");
const { news } = await pots.news(id);
say(`the news: ${news.filter(({ what }) => what !== "rang").map(({ what, amount }) => `${what} ${told(amount)}`).join(", ")}`);
const tries = await pots.tries(id, ashu.publicKey());
tries.push(...(await pots.tries(id, sam.publicKey())));
must(tries.map(({ hash }) => hash).join() === `${stolen.hash},${around.hash}`, "the failed tries are not in the ledger");
say("and both failed tries are there for everybody to see");

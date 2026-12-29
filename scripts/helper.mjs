// A helper: a stranger who watches, for a tenth of the extra gain. It does nothing that you could not do
// too. Every minute (a "week" on testnet) it reads the meters of the pools it knows, points the safe at the
// one that pays most, and rings the bell when an answer goes wrong. `npm run helper -- 5` stops after five
// rounds. The workflow "helper" keeps one of these awake for the live safe.
import { readFileSync } from "node:fs";
import { Deployed, Refused, newAccount, sleep } from "../web/chain.mjs";

const REFUSALS = { 10: "not a week in the window yet", 11: "does not pay more", 12: "we would be too big for it" };
const WEEK = 65; // seconds, a little more than the safe's week on testnet

const record = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));
const rounds = Number(process.argv[2] ?? Infinity);
const me = await newAccount();
const id = me.publicKey();
const safe = await Deployed.find(record.opensafe.id);
const say = (text) => console.log(`${new Date().toISOString().slice(11, 19)}  ${text}`);
say(`I am ${id}, and the safe is ${safe.id}`);

/** Tries something, and says why if the safe refuses. */
async function attempt(text, name, args) {
  try {
    const { hash } = await safe.call(me, name, args);
    say(`${text}  ${hash}`);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(`${text}: no, ${REFUSALS[error.code] ?? `reason ${error.code}`}`);
  }
}

async function round() {
  const { place, helper } = await safe.look(id, "books");
  const good = [];
  for (const [name, pool] of Object.entries(record.pools)) {
    const answer = await safe.look(id, "ask", { place: pool.id, hint: undefined });
    if (answer === 0) good.push([name, pool.id]);
    else if (pool.id === place) {
      const text = `${name} fails question ${answer}, ringing the bell`;
      await attempt(text, "ring", { who: id, place, hint: undefined });
    }
  }
  const paid = [];
  for (const [name, pool] of good) {
    await attempt(`read the meter of ${name}`, "note", { place: pool });
    const rate = await safe.look(id, "paid", { place: pool }).catch(() => 0n);
    paid.push([Number(rate) / 1e5, name, pool]);
  }
  const [best] = paid.sort((a, b) => b[0] - a[0]);
  if (best?.[0]) {
    const [rate, name, to] = best;
    await attempt(`pointing at ${name}, which paid ${rate.toFixed(2)}% a year`, "carry", { to, helper: id });
  }
  // Pay is worth collecting when the safe went where this helper pointed, or when some is already free.
  if (helper === id || (await safe.look(id, "free", { helper: id })) > 0n) {
    await attempt("collecting my pay", "collect", { helper: id });
  }
}

for (let number = 1; number <= rounds; number++) {
  // The network has its moments. A round that fails is no reason to stop watching.
  await round().catch((error) => say(`round ${number} did not work: ${String(error.message).slice(0, 200)}`));
  if (number < rounds) await sleep(WEEK);
}

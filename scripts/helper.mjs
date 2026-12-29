// A helper: a stranger who watches, for a tenth of the extra gain. It does nothing that you could not do
// too. Every two minutes (two "weeks" on testnet) it reads the meters of the pools it knows, points the safe
// at the one that pays most, and rings the bell when an answer goes wrong. `npm run helper -- 5` stops after
// five rounds. The workflow "helper" keeps one of these awake for the live safe.
//
// It is gentle with the test network: about ten questions and two or three transactions in a round. It only
// asks the safe to move money when there is something to move.
import { readFileSync } from "node:fs";
import { Deployed, Refused, newAccount, sleep } from "../web/chain.mjs";

const REFUSALS = { 10: "not a week in the window yet", 11: "does not pay more", 12: "we would be too big for it" };
const PAUSE = 120; // seconds between rounds. A reading counts for five of the safe's one-minute weeks
const FULL = 0.79; // of the savings lent out: from here on there is nothing worth moving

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
  const { place, helper, loose } = await safe.look(id, "books");
  const worth = await safe.look(id, "worth");
  const lentOut = 1 - Number(loose) / Number(worth);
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
    const why = to !== place ? `which paid ${rate.toFixed(2)}% a year` : `which may hold more than ${(lentOut * 100).toFixed(0)}%`;
    if (to !== place || lentOut < FULL) await attempt(`pointing at ${name}, ${why}`, "carry", { to, helper: id });
  }
  // Pay is worth collecting when the safe went where this helper pointed, or when some is already free.
  if (helper === id || (await safe.look(id, "free", { helper: id })) > 0n) {
    await attempt("collecting my pay", "collect", { helper: id });
  }
}

for (let number = 1; number <= rounds; number++) {
  // The network has its moments. A round that fails is no reason to stop watching.
  await round().catch((error) => say(`round ${number} did not work: ${String(error.message).slice(0, 200)}`));
  if (number < rounds) await sleep(PAUSE);
}

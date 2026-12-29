// A helper: a stranger who watches, for a tenth of the extra gain. It does nothing that you could not do
// too. Every minute (a "week" on testnet) it reads the meters of the pools it knows, points the safe at the
// one that pays most, and rings the bell when an answer goes wrong. `npm run helper -- 5` stops after five rounds.
import { readFileSync } from "node:fs";
import { Deployed, Refused, newAccount, sleep } from "../web/chain.mjs";

const REFUSALS = { 10: "not a week in the window yet", 11: "does not pay more", 12: "we would be too big for it" };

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
    return true;
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    say(`${text}: no, ${REFUSALS[error.code] ?? `reason ${error.code}`}`);
    return false;
  }
}

for (let round = 1; round <= rounds; round++) {
  const { place } = await safe.look(id, "books");
  const good = [];
  for (const [name, pool] of Object.entries(record.pools)) {
    const answer = await safe.look(id, "ask", { place: pool.id, hint: undefined });
    if (answer === 0) good.push([name, pool.id]);
    else if (pool.id === place) {
      await attempt(`${name} fails question ${answer}, ringing the bell`, "ring", { who: id, place, hint: undefined });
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
  const earned = await safe.look(id, "claim", { who: id });
  say(`round ${round} done, collected so far: $${(Number(earned) / 1e7).toFixed(7)}`);
  await attempt("collecting", "collect", { helper: id });
  if (round < rounds) await sleep(65);
}

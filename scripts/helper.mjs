// A helper: a stranger who watches, for a tenth of the extra gain. It does nothing that you could not do
// too. Every two minutes (two "weeks" on testnet) it reads the meters of the pools it knows, points the safe
// at the one that pays most, and rings the bell when an answer goes wrong or a coin waits at the pool's door.
// `npm run helper -- 5` stops after five rounds. The workflow "helper" keeps one of these awake for the live
// safe.
//
// It is gentle with the test network: about fifteen questions and two or three transactions in a round. It
// only asks the safe to move money when there is something to move.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { nativeToScVal, scValToNative } from "@stellar/stellar-sdk";
import { Deployed, Refused, keyOf, newAccount, server, sleep } from "../web/chain.mjs";

const REFUSALS = { 10: "not a week in the window yet", 11: "does not pay more", 12: "we would be too big for it" };
const PAUSE = 120; // seconds between rounds. A reading counts for five of the safe's one-minute weeks
const FULL = 0.79; // of the savings lent out: from here on there is nothing worth moving
const ANNOUNCED = nativeToScVal("queue_set_reserve", { type: "symbol" }).toXdr("base64");

/**
 * Which coins were ever put at the door of a pool? In Blend a new coin waits there for a week, and then until
 * somebody lets it in. No contract can see it wait, but the pool announced it when it came. The first look
 * goes back as far as the network's servers remember, about a week. Later ones only read what is new.
 */
export function announcements(network, pool) {
  const coins = new Set();
  const filters = [{ type: "contract", contractIds: [pool], topics: [[ANNOUNCED, "**"]] }];
  let cursor;
  return async () => {
    let from = cursor ? { cursor } : { startLedger: (await network.getHealth()).oldestLedger + 100 };
    for (;;) {
      const page = await network.getEvents({ ...from, filters, limit: 1000 });
      for (const event of page.events) coins.add([scValToNative(event.value)].flat()[0]);
      cursor = page.cursor;
      from = { cursor };
      // A server searches ten thousand ledgers at a time. The upper half of a cursor is its ledger.
      if (Number(BigInt(cursor.split("-")[0]) >> 32n) >= page.latestLedger - 1) return [...coins];
    }
  };
}

/**
 * A helper called `me`. `pools` are the ones it knows, as [name, id, door]: `door` lists coins that may be
 * waiting there. The answer is one round of its work.
 */
export function watcher({ me, id, safe, pools, say }) {
  const look = (name, args) => safe.look(id, name, args);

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

  /** The safe asks the pool about every coin that may be at its door, and says which one is wrong. */
  async function hidden(name, place, door) {
    try {
      for (const hint of await door()) {
        const answer = await look("ask", { place, hint });
        if (answer !== 0) return [answer, hint];
      }
    } catch (error) {
      say(`could not look at the door of ${name}: ${String(error.message).slice(0, 200)}`);
    }
    return [0, undefined];
  }

  return async function round() {
    const { place, helper, loose } = await look("books");
    const worth = await look("worth");
    const lentOut = 1 - Number(loose) / Number(worth);
    const good = [];
    for (const [name, pool, door] of pools) {
      let answer = await look("ask", { place: pool, hint: undefined });
      let hint;
      if (answer === 0) [answer, hint] = await hidden(name, pool, door);
      if (answer === 0) good.push([name, pool]);
      const wrong = hint ? `has the coin ${hint} waiting at its door` : `fails question ${answer}`;
      if (answer !== 0 && pool === place) {
        await attempt(`${name} ${wrong}, ringing the bell`, "ring", { who: id, place, hint });
      } else if (hint) say(`${name} ${wrong}, so I do not point at it`);
    }
    const paid = [];
    for (const [name, pool] of good) {
      await attempt(`read the meter of ${name}`, "note", { place: pool });
      const rate = await look("paid", { place: pool }).catch(() => 0n);
      paid.push([Number(rate) / 1e5, name, pool]);
    }
    const [best] = paid.sort((a, b) => b[0] - a[0]);
    if (best?.[0]) {
      const [rate, name, to] = best;
      const why = to !== place ? `which paid ${rate.toFixed(2)}% a year` : `which may hold more than ${(lentOut * 100).toFixed(0)}%`;
      if (to !== place || lentOut < FULL) await attempt(`pointing at ${name}, ${why}`, "carry", { to, helper: id });
    }
    // Pay is worth collecting when the safe went where this helper pointed, or when some is already free.
    if (helper === id || (await look("free", { helper: id })) > 0n) {
      await attempt("collecting my pay", "collect", { helper: id });
    }
  };
}

/**
 * The coins that may wait at a pool's door: those it announced, and those on the shared price list, if that
 * list can say what is on it. Nobody can borrow against a coin that has no price there. Coins that the pool
 * takes already are left out, because the safe asks about them by itself.
 */
export function doorOf(network, id, pool, listed) {
  const announced = announcements(network, pool.id);
  return async () => {
    const inside = await pool.look(id, "get_reserve_list");
    return [...new Set([...(await announced()), ...listed])].filter((coin) => !inside.includes(coin));
  };
}

/** Everybody may close Sunny, because its key is public. If it stays closed for two rounds, this opens it again. */
export async function doorman(sunny, id, say, find = (address) => Deployed.find(address)) {
  const [pool, boss, keeper] = [await find(sunny.id), await find(sunny.boss), keyOf(sunny.phrase)];
  let closed = 0;
  return async () => {
    const { status } = await pool.look(id, "get_config");
    closed = status > 1 ? closed + 1 : 0;
    if (closed < 2) return;
    const { hash } = await boss.call(keeper, "set_status", { status: 0 });
    say(`opened Sunny again  ${hash}`);
    closed = 0;
  };
}

async function main() {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
  const record = JSON.parse(read("deployments/testnet.json"));
  const rounds = Number(process.argv[2] ?? Infinity);
  const me = await newAccount();
  const id = me.publicKey();
  const say = (text) => console.log(`${new Date().toISOString().slice(11, 19)}  ${text}`);
  const safe = await Deployed.find(record.opensafe.id);
  say(`I am ${id}, and the safe is ${safe.id}`);

  // The list on testnet is set by hand and cannot say which coins are on it. A real price oracle can.
  const list = await Deployed.find(record.priceLists.common);
  const assets = await list.look(id, "assets").catch(() => []);
  const listed = assets.filter(({ tag }) => tag === "Stellar").map(({ values }) => values[0]);
  const code = read("vendor/blend/wasm/pool.wasm");
  const pools = Object.entries(record.pools).map(([name, { id: pool }]) => {
    return [name, pool, doorOf(server, id, new Deployed(pool, code), listed)];
  });
  const round = watcher({ me, id, safe, pools, say });
  const open = await doorman(record.pools.sunny, id, say);
  for (let number = 1; number <= rounds; number++) {
    // The network has its moments. A round that fails is no reason to stop watching.
    await open().catch((error) => say(`could not look after Sunny: ${String(error.message).slice(0, 200)}`));
    await round().catch((error) => say(`round ${number} did not work: ${String(error.message).slice(0, 200)}`));
    if (number < rounds) await sleep(PAUSE);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

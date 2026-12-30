// The alarm. Reads Blend's real pools, compares them with the last reading, and writes down what changed.
// `node scripts/watch.mjs <folder>`: the folder keeps latest.json, news.json, feed.xml and history.csv. The
// workflow "alarm" runs this about once an hour and keeps the folder on the branch "watch".
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { FIRST, Ledger, NEVER, POOLS, STATES, brief, earns, judge, nameOf, newPools, readPools, reserve } from "../web/blend.mjs";

const PAGE = "https://ashuujha.github.io/opensafe/check.html";
export const BEGAN = "The watch began."; // the first line of the news, which is no news
const UNOPENED = STATES[NEVER];
const LOSS = 0.001; // a share that lost more than a tenth of a percent since the last reading

/** One reading, small enough to keep. */
export function reading(pools, titles, ledger, time) {
  const first = pools.find(({ id }) => id === FIRST);
  return {
    time,
    ledger,
    pools: pools.map((pool) => ({
      id: pool.id,
      name: titles[pool.id],
      state: STATES[pool.config.status],
      answers: judge(pool, true, first).map(([ok]) => ok),
      boss: pool.boss,
      nextBoss: pool.nextBoss,
      waiting: pool.waiting,
      prices: pool.config.oracle,
      coins: pool.coins.map((entry) => {
        const { inside, used, worth } = reserve(entry);
        return { coin: entry.coin, name: nameOf(entry.coin), inside, used, worth, earns: earns(entry, pool) };
      }),
    })),
  };
}

/** What a saver would want to be woken up for. */
export function changes(before, after) {
  const news = [];
  for (const pool of after.pools) {
    const old = before.pools.find(({ id }) => id === pool.id);
    if (!old) {
      news.push(`New pool: ${pool.name}. ${pool.state === UNOPENED ? "It has not opened yet" : `It is ${pool.state}`}.`);
      continue;
    }
    if (old.state === UNOPENED && pool.state !== UNOPENED) news.push(`${pool.name} has left its set-up. It is ${pool.state}.`);
    else if (old.state !== pool.state) news.push(`${pool.name} was ${old.state}. Now it is ${pool.state}.`);
    if (old.boss !== pool.boss) news.push(`${pool.name}: somebody else controls the pool now (${brief(pool.boss)}).`);
    if (pool.nextBoss && old.nextBoss !== pool.nextBoss) news.push(`${pool.name}: it is planned that somebody else will control the pool (${brief(pool.nextBoss)}).`);
    for (const { coin } of pool.waiting ?? []) {
      if (!old.waiting?.some((one) => one.coin === coin)) news.push(`${pool.name}: a change is planned for ${nameOf(coin)}.`);
    }
    if (old.prices !== pool.prices) news.push(`${pool.name} uses another price source now (${brief(pool.prices)}).`);
    for (const { coin, name, worth } of pool.coins) {
      const was = old.coins.find((one) => one.coin === coin);
      if (!was) news.push(`${pool.name} accepts a new coin: ${name}.`);
      else if (worth < was.worth * (1 - LOSS)) {
        news.push(`${pool.name} lost money. Savings in ${name} are worth ${((1 - worth / was.worth) * 100).toFixed(1)}% less than at the last check.`);
      }
    }
    const [had, has] = [old, pool].map(({ answers }) => answers.filter(Boolean).length);
    if (had === 6 && has < 6) news.push(`${pool.name} no longer passes all six safety questions.`);
    if (had < 6 && has === 6) news.push(`${pool.name} passes all six safety questions now.`);
  }
  return news;
}

const safe = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
export const feed = (news) => `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>Blend's own pools: what changed</title>
<link>${PAGE}</link>
<description>Read from Stellar's ledger about once an hour. We are not part of Blend, and this is no financial advice.</description>
${news
  .map(({ time, text }, i) => `<item><title>${safe(text)}</title><link>${PAGE}</link><guid isPermaLink="false">${time}-${news.length - i}</guid><pubDate>${new Date(time).toUTCString()}</pubDate></item>`)
  .join("\n")}
</channel></rss>
`;

async function main(folder) {
  const at = (name) => `${folder}/${name}`;
  const kept = (name, empty) => (existsSync(at(name)) ? JSON.parse(readFileSync(at(name))) : empty);
  const ledger = new Ledger();
  const before = kept("latest.json");
  const { ids, until } = await newPools(ledger, before?.searched);
  const titles = { ...POOLS, ...before?.more };
  const pools = await readPools(ledger, [...new Set([...Object.keys(titles), ...ids])]);
  if (pools.some(({ unreadable }) => unreadable)) throw new Error("a pool did not answer: nothing is written");
  for (const { id, called } of pools) titles[id] ??= `${called} (${brief(id)})`;
  const more = Object.fromEntries(Object.entries(titles).filter(([id]) => !POOLS[id]));
  const time = new Date().toISOString();
  const now = { ...reading(pools, titles, ledger.number, time), searched: until, more };
  const good = now.pools.filter(({ answers }) => answers.every(Boolean)).length;
  const texts = before ? changes(before, now) : [`${BEGAN} ${good} of ${now.pools.length} pools pass all six safety questions.`];
  const news = [...texts.map((text) => ({ time, text })), ...kept("news.json", [])].slice(0, 200);
  const history = existsSync(at("history.csv")) ? readFileSync(at("history.csv"), "utf8") : "time,ledger,pool,state,coin,inside,used,earns\n";
  const rows = now.pools.flatMap(({ name, state, coins }) =>
    coins
      .filter(({ inside }) => inside > 0)
      .map((c) => [time, ledger.number, `"${name}"`, state, c.name, c.inside.toFixed(2), c.used.toFixed(5), c.earns.toFixed(7)].join()),
  );
  writeFileSync(at("latest.json"), `${JSON.stringify(now, null, 1)}\n`);
  writeFileSync(at("news.json"), `${JSON.stringify(news, null, 1)}\n`);
  writeFileSync(at("feed.xml"), feed(news));
  writeFileSync(at("history.csv"), `${history}${rows.join("\n")}\n`);
  console.log(`ledger ${ledger.number}: ${texts.length ? texts.join(" ") : "nothing changed."}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv[2]);

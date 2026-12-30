// Plays the whole story on Stellar's test network, from nothing: our own copy of Blend from its published
// code, four pools, the safe, savers, a helper and a thief. It takes about ten minutes, because a week
// lasts one minute here. What happened is written to deployments/testnet.json and docs/TESTNET.md.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hash } from "@stellar/stellar-sdk";
import {
  Deployed,
  NETWORK,
  RPC_URL,
  balance,
  deploy,
  foresee,
  networkSeconds,
  newAccount,
  newCoin,
  patience,
  pay,
  plain,
  print,
  randomBytes,
  send,
  sendRefused,
  server,
  trust,
  upload,
} from "../web/chain.mjs";

const USD = 10_000_000n;
const PERCENT = 100_000n;
const WEEK = 60; // seconds. In real use: 604,800

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const ours = (name) => read(`target/wasm32v1-none/release/${name}.wasm`);
const blends = (name) => read(`vendor/blend/wasm/${name}.wasm`);
const hex = (bytes) => Buffer.from(bytes).toString("hex");
const CODE = {
  opensafe: ours("opensafe"),
  tiedBoss: ours("tied_boss"),
  bossMaker: ours("boss_maker"),
  priceList: ours("price_list"),
  faucet: ours("faucet"),
  pool: blends("pool"),
  poolFactory: blends("pool_factory"),
  backstop: blends("backstop"),
  emitter: blends("emitter"),
  comet: blends("comet"),
};

const REFUSALS = {
  1: "unknown maker",
  2: "another price list",
  3: "a strange coin",
  4: "looser lending rules",
  5: "a boss who can change the rules",
  6: "closed or uninsured",
};

patience.withRefusals = true;
const began = Date.now();
const say = (text) => console.log(`${String(Math.round((Date.now() - began) / 1000)).padStart(4)}s  ${text}`);
const dollars = (amount, digits = 7) =>
  `$${(Number(amount) / 1e7).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

// ---------------------------------------------------------------------------------- people and coins

say(`${RPC_URL}, protocol ${(await server.getNetwork()).protocolVersion}`);
const names = ["issuer", "team", "bank", "bossOne", "bossTwo", "thief", "anna", "boris", "vault", "helper", "stranger"];
const people = Object.fromEntries(
  await Promise.all(names.map(async (name) => [name, await newAccount()])),
);
const { issuer, team, bank, bossOne, bossTwo, thief, anna, boris, vault, helper, stranger } = people;
say(`${names.length} accounts`);

const usd = await newCoin(issuer, "TUSD"); // test dollars
const xlm = await newCoin(issuer, "TXLM"); // stands in for XLM, so that nobody needs a million of them
const blnd = await newCoin(issuer, "TBLND"); // stands in for Blend's own coin
const fake = await newCoin(thief, "FAKE");
await Promise.all([
  trust(team, usd, blnd),
  trust(bank, usd, xlm),
  ...[anna, boris, vault].map((who) => trust(who, usd)),
]);
await pay(issuer, team, blnd, 2_001_000);
await pay(issuer, team, usd, 50_100);
await pay(issuer, bank, usd, 10_000_000);
await pay(issuer, bank, xlm, 200_000_000);
await pay(issuer, anna, usd, 10_000);
await pay(issuer, boris, usd, 2_500);
say("coins");

// ------------------------------------------------------------------- Blend, from its published code

const porters = [team, bank, bossOne, bossTwo, thief, anna, boris, helper, stranger];
await Promise.all(Object.values(CODE).map((wasm, i) => upload(porters[i % porters.length], wasm)));
say("code uploaded");

const comet = await deploy(team, CODE.comet);
await comet.call(team, "init", {
  controller: team.publicKey(),
  tokens: [blnd.id, usd.id],
  weights: [8_000_000n, 2_000_000n],
  balances: [1_000n * USD, 25n * USD],
  swap_fee: 30_000n,
});
await comet.call(team, "join_pool", {
  pool_amount_out: 199_900n * USD,
  max_amounts_in: [2_000_000n * USD, 50_000n * USD],
  user: team.publicKey(),
});
const emitter = await deploy(team, CODE.emitter);
const factorySalt = randomBytes(32);
const factoryArgs = (backstop) => ({
  pool_init_meta: { backstop, blnd_id: blnd.id, pool_hash: hash(CODE.pool) },
});
const factoryId = await foresee(team, CODE.poolFactory, factoryArgs(comet.id), factorySalt);
const backstop = await deploy(team, CODE.backstop, {
  backstop_token: comet.id,
  emitter: emitter.id,
  blnd_token: blnd.id,
  usdc_token: usd.id,
  pool_factory: factoryId,
  drop_list: [],
});
const insurance = { blnd_token: blnd.id, backstop: backstop.id, backstop_token: comet.id };
await emitter.call(team, "initialize", insurance);
const factory = await deploy(team, CODE.poolFactory, factoryArgs(backstop.id), factorySalt);
if (factory.id !== factoryId) throw new Error("the factory is not where we expected it");
say(`Blend stands: factory ${factory.id}`);

// ------------------------------------------------------------------------------------- four pools

const REAL = { base: 300_000, one: 400_000, two: 1_200_000, three: 50_000_000, util: 8_000_000, full: 9_000_000 };
const LOW = { ...REAL, base: 100_000, one: 100_000, util: 7_000_000 };
const GREEDY = { ...REAL, full: 10_000_000 };

const reserve = (index, factor, curve) => ({
  index,
  decimals: 7,
  c_factor: factor,
  l_factor: factor,
  util: curve.util,
  max_util: curve.full,
  r_base: curve.base,
  r_one: curve.one,
  r_two: curve.two,
  r_three: curve.three,
  reactivity: 20,
  supply_cap: 10n ** 18n,
  enabled: true,
});

const newPriceList = async (owner, prices) => {
  const list = await deploy(owner, CODE.priceList, { owner: owner.publicKey() });
  for (const [coin, price] of prices) await list.call(owner, "set", { asset: coin.id, price });
  return list;
};

/** A pool from Blend's factory, open and insured. `coins` is a list of [coin, how much it may carry]. */
async function newPool(name, boss, list, coins, curve) {
  const made = await factory.call(boss, "deploy", {
    admin: boss.publicKey(),
    name,
    salt: randomBytes(32),
    oracle: list.id,
    backstop_take_rate: 2_000_000,
    max_positions: 10,
    min_collateral: 0n,
  });
  const pool = new Deployed(made.value, CODE.pool);
  for (const [index, [coin, factor]] of coins.entries()) {
    await pool.call(boss, "queue_set_reserve", { asset: coin.id, metadata: reserve(index, factor, curve) });
    await pool.call(boss, "set_reserve", { asset: coin.id });
  }
  await backstop.call(team, "deposit", { from: team.publicKey(), pool_address: pool.id, amount: 22_000n * USD });
  await pool.call(boss, "set_status", { pool_status: 3 });
  await pool.call(boss, "update_status");
  say(`pool "${name}" ${pool.id}`);
  return pool;
}

/** The bank brings savings and borrows some of them, so that the pool pays something. */
async function lend(pool, savings, loans) {
  const bankId = bank.publicKey();
  const requests = [
    { request_type: 0, address: usd.id, amount: savings * USD },
    { request_type: 2, address: xlm.id, amount: loans * 20n * USD },
    { request_type: 4, address: usd.id, amount: loans * USD },
  ];
  await pool.call(bank, "submit", { from: bankId, spender: bankId, to: bankId, requests });
}

const prices = await newPriceList(team, [[usd, USD], [xlm, 1_150_000n]]);
const thiefsPrices = await newPriceList(thief, [[usd, USD], [fake, 1_000_000n * USD]]);
const bosses = await deploy(team, CODE.bossMaker, { code: hash(CODE.tiedBoss) });

/** The boss gives his pool away to a contract that can open and close it, and nothing else. */
async function tie(pool, boss) {
  const args = { owner: boss.publicKey(), pool: pool.id, salt: randomBytes(32) };
  const tied = new Deployed((await bosses.call(boss, "make", args)).value, CODE.tiedBoss);
  await pool.call(boss, "propose_admin", { new_admin: tied.id });
  await tied.call(boss, "take");
  return tied;
}

const honestCoins = [[xlm, 7_500_000], [usd, 9_500_000]];
const steady = newPool("Steady", bossOne, prices, honestCoins, LOW).then(async (pool) => {
  await lend(pool, 1_000_000n, 700_000n);
  return { pool, boss: await tie(pool, bossOne) };
});
const better = newPool("Better", bossTwo, prices, honestCoins, REAL).then(async (pool) => {
  await lend(pool, 1_000_000n, 800_000n);
  return { pool, boss: await tie(pool, bossTwo) };
});
const worthless = newPool("Free Money", thief, thiefsPrices, [[fake, 9_500_000], [usd, 9_500_000]], GREEDY);
const freeHands = worthless.then(() => newPool("Trust Me", thief, prices, honestCoins, REAL));
const pools = {
  steady: await steady,
  better: await better,
  worthless: { pool: await worthless },
  freeHands: { pool: await freeHands },
};
say("four pools");

// ---------------------------------------------------------------------------------------- the safe

const limits = {
  most: 80n * PERCENT,
  step: 25n * PERCENT, // in real use: 10
  room: 25n * PERCENT,
  margin: PERCENT / 2n,
  floor: PERCENT / 2n,
  fee: 10n * PERCENT,
  dear: 10_000_000,
  full: 9_500_000,
  cut: 3_000_000,
  week: BigInt(WEEK),
  pay_lock: BigInt(2 * WEEK), // in real use: 30 days
  roof: 100_000n * USD, // in real use: a few thousand dollars, until somebody has audited it
  rise: 10_000n * USD,
};
await pay(issuer, team, usd, 1);
const safe = await deploy(team, CODE.opensafe, {
  creator: team.publicKey(),
  first: pools.steady.pool.id,
  cash: usd.id,
  trusted: { makers: [factory.id], bosses: [], boss_makers: [bosses.id] },
  limits,
});
say(`OPENSAFE ${safe.id}`);
const faucet = await deploy(team, CODE.faucet, { coin: usd.id });
await print(issuer, faucet.id, usd, 10_000_000n * USD);

// --------------------------------------------------------------------------------------- the story

const story = [];
/** Does one step of the story, and remembers what happened and where to look it up. */
async function step(who, text, job) {
  const done = await job();
  const result = done.result ?? "";
  story.push({ who, what: text, result, transaction: done.hash });
  say(`${who} ${text}${result && `: ${result}`}  ${done.hash}`);
  return done;
}
const id = (key) => key.publicKey();
const away = async () => {
  const [all, books] = [await safe.look(id(stranger), "worth"), await safe.look(id(stranger), "books")];
  return `${Math.round(Number(((all - books.loose) * 1000n) / all) / 10)}% of ${dollars(all, 2)} is away`;
};
const join = (who, amount, exit) => () => safe.call(who, "join", { who: id(who), amount, exit });

await step("Anna", "puts in $10,000", join(anna, 10_000n * USD, id(anna)));
await step("Boris", "puts in $2,500, which can only ever leave to his vault", join(boris, 2_500n * USD, id(vault)));

for (const [name, text] of [["worthless", "a worthless coin"], ["freeHands", "a boss who can still change the rules"]]) {
  const place = pools[name].pool.id;
  const question = safe.operation("ask", { place, hint: undefined });
  await step("The thief", `shows the safe a pool with ${text}`, async () => {
    const done = await safe.call(thief, "ask", { place, hint: undefined });
    return { ...done, result: `no: ${REFUSALS[done.value]}` };
  });
  await step("The thief", `tries to send the savings there`, async () => {
    const order = safe.operation("carry", { to: place, helper: id(thief) });
    const done = await sendRefused(thief, order, question);
    return { ...done, result: "the transaction fails, and nothing moves" };
  });
}

const note = (who, place) => safe.call(who, "note", { place });
const places = [pools.steady.pool.id, pools.better.pool.id];
await step("A stranger", "puts Steady in the window", () => note(stranger, places[0]));
await step("The helper", "puts Better in the window", () => note(helper, places[1]));
let clock = Number((await server.getLatestLedger()).closeTime);

const carry = (who, place) => async () => {
  const done = await safe.call(who, "carry", { to: place, helper: id(who) });
  return { ...done, result: await away() };
};
await networkSeconds(WEEK + 3, clock);
await step("A stranger", "points at Steady, a week later", carry(stranger, places[0]));
for (const [week, text] of [
  [2, "points at Better, which pays more"],
  [3, "says that Better may hold more by now"],
  [4, "says it again, up to the limit"],
]) {
  await Promise.all([note(stranger, places[0]), note(helper, places[1])]);
  clock = Number((await server.getLatestLedger()).closeTime);
  await networkSeconds(WEEK + 3, clock);
  await step("The helper", `${text} (week ${week})`, carry(helper, places[1]));
}
const rate = async (place) => Number(await safe.look(id(stranger), "paid", { place })) / 1e5;
const rates = { steady: await rate(places[0]), better: await rate(places[1]) };
say(`Steady really paid ${rates.steady.toFixed(2)}% a year, Better ${rates.better.toFixed(2)}%`);

await step("The boss of Better", "closes the pool", () => pools.better.boss.call(bossTwo, "set_status", { status: 2 }));
await step("A stranger", "rings the bell", async () => {
  const done = await safe.call(stranger, "ring", { who: id(stranger), place: places[1], hint: undefined });
  return { ...done, result: await away() };
});
await step("The helper", "collects the pay", async () => {
  const done = await safe.call(helper, "collect", { helper: id(helper) });
  const claim = await safe.look(id(helper), "claim", { who: id(helper) });
  return { ...done, result: `${dollars(claim)}, a tenth of what the savers earned above Steady` };
});
await step("Boris", "leaves with everything", async () => {
  const shares = await safe.look(id(boris), "shares", { who: id(boris) });
  const done = await safe.call(boris, "leave", { who: id(boris), shares });
  const got = await balance(id(vault), usd);
  if (got <= 2_500n * USD) throw new Error("Boris got less than he brought");
  return { ...done, result: `${dollars(got)} arrive in his vault, more than he put in` };
});

// The pool opens again, and Anna's money goes back to work, so that visitors find a safe that is alive.
await pools.better.boss.call(bossTwo, "set_status", { status: 3 });
await pools.better.pool.call(stranger, "update_status");
await note(helper, places[1]);
await networkSeconds(WEEK + 3);
await step("The helper", "points at Better again, now that it is open", carry(helper, places[1]));
await note(helper, places[1]);

// --------------------------------------------------------------------------------- writing it down

const poolInfo = Object.fromEntries(
  Object.entries(pools).map(([name, { pool, boss }]) => [name, { id: pool.id, boss: boss?.id }]),
);
const record = {
  network: { name: "testnet", passphrase: NETWORK, rpc: RPC_URL },
  played: new Date().toISOString(),
  opensafe: { id: safe.id, codeHash: hex(hash(CODE.opensafe)) },
  faucet: faucet.id,
  bossMaker: { id: bosses.id, codeHash: hex(hash(CODE.bossMaker)), makes: hex(hash(CODE.tiedBoss)) },
  blend: { poolFactory: factory.id, backstop: backstop.id, emitter: emitter.id, comet: comet.id },
  priceLists: { common: prices.id, thiefs: thiefsPrices.id },
  coins: { usd: usd.id, xlm: xlm.id, blnd: blnd.id, fake: fake.id },
  pools: poolInfo,
  people: Object.fromEntries(Object.entries(people).map(([name, key]) => [name, id(key)])),
  limits,
  rates,
  story,
};
const link = (kind, what) => `https://stellar.expert/explorer/testnet/${kind}/${what}`;
const short = (what) => `${what.slice(0, 6)}…${what.slice(-4)}`;
const contracts = [
  ["**OpenSafe**", safe.id],
  ["Maker of tied bosses", bosses.id],
  ["Blend pool factory (our copy)", factory.id],
  ["Blend insurance (our copy)", backstop.id],
  ["Pool Steady, the yardstick", pools.steady.pool.id],
  ["Pool Better, which pays more", pools.better.pool.id],
  ["Pool Free Money, the thief's own coin", pools.worthless.pool.id],
  ["Pool Trust Me, a boss with free hands", pools.freeHands.pool.id],
  ["Test dollar", usd.id],
];
const page = `# What happened on testnet

Written by \`scripts/testnet.mjs\` on ${record.played.slice(0, 16).replace("T", " ")} UTC. A week lasts one minute here, and a
place may hold a quarter more after each one. Everything is play money, and every row can be looked up.

| Contract | Address |
| --- | --- |
${contracts.map(([name, address]) => `| ${name} | [${address}](${link("contract", address)}) |`).join("\n")}

The safe runs the code with the fingerprint \`${record.opensafe.codeHash}\`.

| Who | What | What came of it | Transaction |
| --- | --- | --- | --- |
${story.map((row) => `| ${row.who} | ${row.what} | ${row.result} | [${short(row.transaction)}](${link("tx", row.transaction)}) |`).join("\n")}

By its own meter, Steady paid ${rates.steady.toFixed(2)}% a year and Better ${rates.better.toFixed(2)}%.
`;
for (const folder of ["deployments", "docs"]) {
  mkdirSync(new URL(`../${folder}`, import.meta.url), { recursive: true });
}
writeFileSync(new URL("../deployments/testnet.json", import.meta.url), `${JSON.stringify(record, plain, 2)}\n`);
writeFileSync(new URL("../docs/TESTNET.md", import.meta.url), page);
say("written down in deployments/testnet.json and docs/TESTNET.md");

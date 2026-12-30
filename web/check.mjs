// The page "Is your money asleep?". It shows what web/blend.mjs reads on Stellar's main network.
import { StrKey } from "@stellar/stellar-sdk";
import {
  COINS,
  DOLLAR,
  FIRST,
  Ledger,
  POOLS,
  STATES,
  brief,
  earns,
  judge,
  madeByBlend,
  nameOf,
  readPools,
  readSavings,
  reserve,
} from "./blend.mjs";

const QUESTIONS = [
  "Who made it?",
  "Whose prices does it use?",
  "Which coins does it lend against?",
  "Are its rules strict?",
  "Can anybody change its rules?",
  "Is it open and insured?",
];
const ALARM = "https://raw.githubusercontent.com/ashuujha/opensafe/watch/";

// What the ledger of a pool cannot tell.
const AFTERWARDS = {
  CCCCIQSDILITHMM7PBSLVDT5MISSY7R26MNZXCX4H7J5JQ5FPIYOGYFS: () => [
    "This was the price attack of February 2026. Stellar's foundation ",
    make("a", { href: "https://stellar.org/blog/ecosystem/what-the-defi-is-happening-on-stellar", text: "writes" }),
    " that several teams gave all of the lost money back. That happened outside the pool, so the numbers here do not show it.",
  ],
};

const $ = (id) => document.getElementById(id);
const make = (tag, attributes = {}, ...inside) => {
  const { text, ...rest } = attributes;
  const element = Object.assign(document.createElement(tag), rest);
  if (text !== undefined) element.textContent = text;
  element.append(...inside);
  return element;
};
const number = (amount, digits) =>
  amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const money = (amount) => `$${number(amount, amount > 0 && amount < 1000 ? 2 : 0)}`;
const large = (amount) => (amount >= 1e6 ? `$${number(amount / 1e6, 1)} million` : money(amount));
const percent = (part) => {
  if (part >= 0.0005) return `${number(part * 100, 1)}%`;
  return part > 0 ? `${(part * 100).toFixed(5).replace(/0+$/, "")}%` : "nothing";
};
const amountOf = (amount, coin) => `${number(amount, amount < 1000 ? 2 : 0)} ${nameOf(coin)}`;

const ledger = new Ledger();
let world; // { pools: [{ id, title, answers, ... }], first }

/** The pools that the alarm has found since the census. Without the alarm, the page still knows the first eleven. */
async function foundSince() {
  try {
    const { more = {} } = await (await fetch(`${ALARM}latest.json`)).json();
    return Object.fromEntries(Object.entries(more).filter(([id]) => StrKey.isValidContract(id)));
  } catch {
    return {};
  }
}

async function readAll() {
  const titles = { ...(await foundSince()), ...POOLS };
  const pools = (await readPools(ledger, Object.keys(titles))).filter(({ unreadable }) => !unreadable);
  const first = pools.find(({ id }) => id === FIRST);
  // Blend's factories made all of these. A factory never forgets a pool, so that needs no asking again.
  for (const pool of pools) Object.assign(pool, { title: titles[pool.id], answers: judge(pool, true, first) });
  return { pools, first };
}

// ------------------------------------------------------------------------------------------ the pools

const passes = (pool) => pool.answers.every(([ok]) => ok);
const dollarsIn = (pool) => pool.coins.find(({ coin }) => coin === DOLLAR);
const losses = (pool) => pool.coins.map(reserve).filter(({ worth, inside, coin }) => worth < 0.999 && (inside > 1 || worth === 0) && COINS[coin]);

function card(pool, open = false) {
  const dollars = dollarsIn(pool);
  const { status } = pool.config;
  const facts = !dollars
    ? "no USDC"
    : status === 6
      ? "empty"
      : `${large(reserve(dollars).inside)} in USDC, earning ${percent(earns(dollars, pool))} a year`;
  const lost = losses(pool);
  const lamps = make("span", { className: "lamps" });
  lamps.setAttribute("role", "img");
  lamps.setAttribute("aria-label", `${pool.answers.filter(([ok]) => ok).length} of 6 answers are good`);
  lamps.append(...pool.answers.map(([ok]) => make("i", { className: ok ? "yes" : "" })));
  const head = make(
    "summary",
    {},
    make("span", { className: "who", text: pool.title }),
    make("span", { className: `state ${status <= 1 ? "good" : "bad"}`, text: STATES[status] }),
    make("span", { className: "facts", text: lost.length ? `${facts}. It lost savers' money once` : facts }),
    lamps,
  );
  const list = make("ol", { className: "questions" });
  pool.answers.forEach(([ok, text], i) => {
    const line = make("li", { className: ok ? "yes" : "no" }, make("b", { text: QUESTIONS[i] }), make("em", { text: ok ? "good" : "no" }));
    line.append(make("span", { text }));
    list.append(line);
  });
  const more = make("div", { className: "more" }, list);
  for (const { coin, worth } of lost) {
    const name = nameOf(coin);
    const left = worth ? `A share that began as 1.00 ${name} is worth ${worth.toFixed(2)} ${name} now.` : `Shares of ${name} are worth nothing now.`;
    more.append(make("p", { className: "loss", text: left }));
  }
  if (AFTERWARDS[pool.id]) more.append(make("p", { className: "small" }, ...AFTERWARDS[pool.id]()));
  const where = make("a", { href: `https://stellar.expert/explorer/public/contract/${pool.id}`, text: pool.id });
  more.append(make("p", { className: "small" }, "The pool's contract: ", where));
  const box = make("details", { open }, head, more);
  box.dataset.pool = pool.id;
  return box;
}

function showPools() {
  const order = (pool) => [passes(pool) ? 0 : 1, Math.floor(pool.config.status / 2), -(dollarsIn(pool) ? reserve(dollarsIn(pool)).inside : 0)];
  const compare = (a, b) => order(a).reduce((sum, value, i) => sum || value - order(b)[i], 0);
  $("list").replaceChildren(...[...world.pools].sort(compare).map((pool) => card(pool)));
  const good = world.pools.filter(passes).length;
  $("read").textContent =
    `${good} of ${world.pools.length} pass all six questions. Read from ledger ${number(ledger.number, 0)} ` +
    `at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}. Tap a pool to see why.`;
}

// ------------------------------------------------------------------------------------- your own money

/** The pool that passes and pays most for a coin. */
function betterFor(coin) {
  const places = world.pools
    .filter(passes)
    .flatMap((pool) => pool.coins.filter((entry) => entry.coin === coin).map((entry) => ({ pool, rate: earns(entry, pool) })));
  return places.sort((a, b) => b.rate - a.rate)[0];
}

function slip(title, sum, lines, bad) {
  const paragraphs = lines.filter(Boolean).map((text) => make("p", { text }));
  return make("div", { className: `slipcard${bad ? " bad" : ""}` }, make("h3", { text: title }), make("p", { className: "sum", text: sum }), ...paragraphs);
}

function aboutSavings({ pool, entry, amount, borrows }) {
  const { coin } = entry;
  const rate = earns(entry, pool);
  const best = betterFor(coin);
  const closed = pool.config.status > 1;
  const dollars = coin === DOLLAR;
  const say = (value) => (dollars ? `$${number(value, 2)}` : amountOf(value, coin));
  const more = best && best.pool !== pool ? (best.rate - rate) * amount : 0;
  const asleep = closed && more > 0.005 * amount;
  const { worth } = reserve(entry);
  const title = asleep ? "Your money is asleep" : closed ? "This pool is not open" : "Your money is awake";
  const here = amountOf(amount, coin);
  return slip(
    title,
    `${here} in ${pool.title}`,
    [
      `The pool is ${STATES[pool.config.status]}. At today's rate this earns ${rate * amount < 0.005 ? "less than a cent" : say(rate * amount)} a year (${percent(rate)}).`,
      worth < 0.999 && `This pool lost money once: a share that began as 1.00 ${nameOf(coin)} is worth ${worth.toFixed(2)} now.`,
      more > 0.005 * amount && `In ${best.pool.title}, which passes all six questions, the same coins earn ${percent(best.rate)} today. That is ${say(more)} more in a year, if the rate stays.`,
      asleep && !borrows && "To move them, you withdraw here and supply there, in Blend's own app. We take no part in that and earn nothing from it.",
      borrows && "You have also borrowed in this pool. That comes first: without savings behind it, a loan can be sold off.",
    ],
    asleep,
  );
}

const say = (...cards) => $("answer").replaceChildren(...cards);
const note = (title, text, bad) => say(slip(title, text, [], bad));

async function lookAt(text) {
  if (/^S[A-Z2-7]{55}$/.test(text)) {
    $("address").value = "";
    return note("Stop: that is a secret key", "Whoever has it has your money. We did not send it anywhere. Never paste it into a web page.", true);
  }
  const person = StrKey.isValidEd25519PublicKey(text);
  if (!person && !StrKey.isValidContract(text)) {
    return note("That is not a Stellar address", "It begins with G or C and has 56 letters and numbers.", true);
  }
  note("Looking…", brief(text));
  world ??= await readAll();
  const known = world.pools.find(({ id }) => id === text);
  if (known) return showPool(known);
  const savings = await readSavings(ledger, text, world.pools);
  if (savings.length) return say(...savings.sort((a, b) => b.amount - a.amount).map(aboutSavings));
  if (!person) {
    const [pool] = await readPools(ledger, [text]);
    if (!pool.unreadable && (await madeByBlend(ledger, text))) {
      Object.assign(pool, { title: pool.called ?? brief(text), answers: judge(pool, true, world.first) });
      return showPool(pool);
    }
  }
  note("Nothing in Blend here", `${brief(text)} has no savings in these ${world.pools.length} pools.`);
}

function showPool(pool) {
  const good = pool.answers.filter(([ok]) => ok).length;
  const list = make("div", { id: "one" }, card(pool, true));
  list.className = "slipcard";
  say(slip(passes(pool) ? "It passes" : "It does not pass", `${pool.title}: ${good} of 6`, []), list);
}

async function during(button, job) {
  button.disabled = true;
  try {
    await job();
  } catch (error) {
    console.error(error);
    note("No answer from Stellar", "The public servers are busy. Try again in a minute.", true);
  } finally {
    button.disabled = false;
  }
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  during($("look"), () => lookAt($("address").value.trim()));
});
$("example").addEventListener("click", () =>
  during($("example"), async () => {
    world ??= await readAll();
    const entry = dollarsIn(world.first);
    const shown = aboutSavings({ pool: world.first, entry, amount: 2000, borrows: false });
    shown.prepend(make("p", { className: "small", text: "An example with today's real rates. This money is made up." }));
    say(shown);
  }),
);
$("copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(document.querySelector("link[rel=alternate]").href);
  $("copy").textContent = "Copied";
});

// -------------------------------------------------------------------------------------------- the start

readAll()
  .then((read) => {
    world = read;
    showPools();
  })
  .catch((error) => {
    console.error(error);
    $("read").textContent = "Stellar's public servers did not answer. Load the page again in a minute.";
  });

fetch(`${ALARM}news.json`)
  .then((answer) => (answer.ok ? answer.json() : []))
  .then((news) => {
    const lines = news.slice(0, 6).map(({ time, text }) => {
      const when = new Date(time).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
      return make("li", {}, make("time", { dateTime: time, text: when }), text);
    });
    $("news").replaceChildren(...lines);
  })
  .catch(() => {});

// The page "Is your money asleep?". It shows what web/blend.mjs reads on Stellar's main network.
import { StrKey } from "@stellar/stellar-sdk";
import {
  COINS,
  DOLLAR,
  FIRST,
  Ledger,
  NEVER,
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
  seen,
} from "./blend.mjs";

const QUESTIONS = [
  "Who made the pool?",
  "Which price source does it use?",
  "Which coins does it accept?",
  "Are its lending rules strict?",
  "Can somebody change its rules?",
  "Is it open and insured?",
];
const BLEND = "https://mainnet.blend.capital"; // from Blend's own FAQ: docs.blend.capital/users/general-faq
const TELEGRAM = "https://t.me/opensafealert"; // tried with a real message on 30 December 2026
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
  element.append(...inside.filter(Boolean));
  return element;
};
const number = (amount, digits) =>
  amount.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
const money = (amount) => `$${number(amount, amount > 0 && amount < 1000 ? 2 : 0)}`;
const large = (amount) => (amount >= 1e6 ? `$${number(amount / 1e6, 1)} million` : money(amount));
const TINY = 0.0001; // the smallest rate that two decimals can show: 0.01%
/** Two decimals, so that everybody can check the dollars: the rate times the amount. */
const percent = (rate) => (rate > 0 && seen(rate) < TINY ? "less than 0.01%" : `${number(seen(rate) * 100, 2)}%`);
const cents = (amount) => Math.round(amount * 100) / 100;
const amountOf = (amount, coin) => `${amount < 0.01 ? "less than 0.01" : number(amount, 2)} ${nameOf(coin)}`;
/** What an amount earns in a year at the rate that is shown. */
function yearly(rate, amount, coin) {
  const small = rate > 0 && seen(rate) < TINY;
  const earned = cents(amount) * (small ? TINY : seen(rate));
  const less = rate > 0 && (small || earned < 0.005);
  const sum = number(less ? Math.max(earned, 0.01) : earned, 2);
  return `${less ? "less than " : ""}${coin === DOLLAR ? `$${sum}` : `${sum} ${nameOf(coin)}`}`;
}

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
  const all = await readPools(ledger, Object.keys(titles));
  const pools = all.filter(({ unreadable }) => !unreadable);
  const first = pools.find(({ id }) => id === FIRST);
  // Blend's factories made all of these. A factory never forgets a pool, so that needs no asking again.
  for (const pool of pools) Object.assign(pool, { title: titles[pool.id], answers: judge(pool, true, first) });
  return { pools, first, missed: all.length - pools.length };
}
const missedNow = () => world.missed && `We could not read ${world.missed} of them just now.`;

// ------------------------------------------------------------------------------------------ the pools

const UNOPENED = "Somebody made this pool, but it never opened. Nobody can save in it, so it has no score.";
const passes = (pool) => pool.answers.every(([ok]) => ok);
const dollarsIn = (pool) => pool.coins.find(({ coin }) => coin === DOLLAR);
const opened = (pool) => pool.config.status !== NEVER;
const losses = (pool) => pool.coins.map(reserve).filter(({ worth, inside, coin }) => worth < 0.999 && (inside > 1 || worth === 0) && COINS[coin]);

function card(pool, open = false) {
  const dollars = dollarsIn(pool);
  const { status } = pool.config;
  const facts = !opened(pool)
    ? "" // its badge says it
    : !dollars
      ? "No USDC"
      : `${large(reserve(dollars).inside)} in USDC, earning ${percent(earns(dollars, pool))} a year`;
  const lost = losses(pool);
  const lamps = opened(pool) && make("span", { className: "lamps" });
  if (lamps) {
    lamps.setAttribute("role", "img");
    lamps.setAttribute("aria-label", `${pool.answers.filter(([ok]) => ok).length} of 6 answers are good`);
    lamps.append(...pool.answers.map(([ok]) => make("i", { className: ok ? "yes" : "" })));
  }
  const head = make(
    "summary",
    {},
    make("span", { className: "who", text: pool.title }),
    make("span", { className: `state ${status <= 1 ? "good" : "bad"}`, text: STATES[status] }),
    facts && make("span", { className: "facts", text: lost.length ? `${facts}. It lost savers' money once` : facts }),
    lamps,
  );
  const list = make("ol", { className: "questions" });
  pool.answers.forEach(([ok, text], i) => {
    const line = make("li", { className: ok ? "yes" : "no" }, make("b", { text: QUESTIONS[i] }), make("em", { text: ok ? "good" : "no" }));
    line.append(make("span", { text }));
    list.append(line);
  });
  const more = make("div", { className: "more" }, opened(pool) ? list : make("p", { text: UNOPENED }));
  for (const { coin, worth } of lost) {
    const name = nameOf(coin);
    const left = worth ? `1.00 ${name} from the first day is worth ${worth.toFixed(2)} ${name} now.` : `Savings in ${name} are worth nothing here now.`;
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
  const sorted = [...world.pools].sort(compare);
  const [open, never] = [sorted.filter(opened), sorted.filter((pool) => !opened(pool))];
  $("list").replaceChildren(...open.map((pool) => card(pool)));
  $("neverlist").replaceChildren(...never.map((pool) => card(pool)));
  const good = open.filter(passes).length;
  const pools = (count) => `${count} pool${count === 1 ? "" : "s"}`;
  $("count").textContent = `${pools(open.length)} ha${open.length === 1 ? "s" : "ve"} opened, ${good} pass${good === 1 ? "es" : ""} today`;
  $("nevercount").textContent = `${pools(never.length)} never opened`;
  $("never").hidden = !never.length;
  $("read").textContent =
    `Blend's own pools on Stellar. "Passes" means that all six answers are good. Read at ` +
    `${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} from ledger ${number(ledger.number, 0)}. ${missedNow() ? `${missedNow()} ` : ""}Tap a pool to see why.`;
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
  return make("div", { className: `slipcard${bad ? " bad" : ""}` }, make("h3", { text: title }), sum && make("p", { className: "sum", text: sum }), ...paragraphs);
}

/** The way to Blend's own app, and what to look out for there. */
function nextStep(best) {
  const button = make("a", { className: "button", href: BLEND, target: "_blank", rel: "noopener noreferrer", text: "Open Blend's app" });
  return [
    make("p", {}, `To move them, withdraw here and supply in ${best.pool.title}. You do that yourself, in Blend's own app.`),
    make("p", { className: "go" }, button),
    make("p", { className: "small", text: `Check the address bar before you connect a wallet. It must say ${new URL(BLEND).host}. OpenSafe never asks for a wallet or a key.` }),
  ];
}

function aboutSavings({ pool, entry, amount, borrows }) {
  const { coin } = entry;
  const rate = earns(entry, pool);
  const best = betterFor(coin);
  const other = best && best.pool !== pool;
  const better = other && seen(best.rate) - seen(rate) >= 0.005; // half a percent a year is worth a thought
  const closed = pool.config.status > 1;
  const asleep = closed && better;
  const { worth } = reserve(entry);
  const title = asleep
    ? "Your money is asleep"
    : closed
      ? `This pool is ${STATES[pool.config.status]}`
      : seen(rate) >= 0.005
        ? "Your money is awake"
        : "This pool is open, but pays almost nothing";
  const lines = [
    `This pool is ${STATES[pool.config.status]}. Your savings earn ${percent(rate)} a year today. That is ${yearly(rate, amount, coin)} in a year.`,
    worth < 0.999 && `This pool lost money once. 1.00 ${nameOf(coin)} from the first day is worth ${worth.toFixed(2)} now.`,
    better && `In ${best.pool.title} the same coins earn ${percent(best.rate)} today. That is ${yearly(best.rate, amount, coin)} in a year, if the rate stays. ${best.pool.title} passes all six safety questions.`,
    closed && !better && `We found no pool that passes our questions and pays clearly more for ${nameOf(coin)} today.`,
    borrows && "You also borrowed in this pool. Look at that first. If you take out the savings behind a loan, the loan can be sold off.",
  ];
  const box = slip(title, `${amountOf(amount, coin)} in ${pool.title}`, lines, asleep);
  if (asleep) box.append(...nextStep(best));
  return box;
}

/** Shows a result, and asks whether it helped. */
function say(...cards) {
  $("answer").replaceChildren(...cards);
  $("helped").hidden = false;
}
/** Shows a word that is no result. */
function note(title, lines, bad) {
  $("answer").replaceChildren(slip(title, "", [lines].flat(), bad));
  $("helped").hidden = true;
}

/** The box is empty after a look, so the answer says which address it is about. */
const whose = (text) => make("p", { className: "whose", text: `Address ${brief(text)}` });

async function lookAt(text) {
  if (/^S[A-Z0-9]{40,}$/i.test(text)) {
    return note("Stop: that is a secret key", "Whoever has it can take your money. We did not send it anywhere. Never paste it into a web page.", true);
  }
  const person = StrKey.isValidEd25519PublicKey(text);
  if (!person && !StrKey.isValidContract(text)) {
    return note("That is not a Stellar address", [text && `You wrote “${text.length > 12 ? brief(text) : text}”.`, "An address begins with G or C and has 56 letters and numbers."], true);
  }
  note("Looking…", brief(text));
  world ??= await readAll();
  const known = world.pools.find(({ id }) => id === text);
  if (known) return showPool(known);
  const savings = await readSavings(ledger, text, world.pools);
  const worthy = savings.filter(({ amount }) => amount >= 0.01); // leave out the crumbs, if there is more
  if (savings.length) return say(whose(text), ...(worthy.length ? worthy : savings).sort((a, b) => b.amount - a.amount).map(aboutSavings));
  if (!person) {
    const [pool] = await readPools(ledger, [text]);
    if (!pool.unreadable && (await madeByBlend(ledger, text))) {
      Object.assign(pool, { title: pool.called ?? brief(text), answers: judge(pool, true, world.first) });
      return showPool(pool);
    }
  }
  say(
    slip("No savings found", `${brief(text)} has nothing in Blend's own pools`, [
      `We looked at Blend's own pools only, the ${world.pools.length + world.missed} that we know.`,
      missedNow(),
      "Savings in copies of Blend, such as BLNT or Precept, do not show here. Savings that a vault or an app holds for you, such as DeFindex, do not show either.",
    ]),
  );
}

function showPool(pool) {
  if (!opened(pool)) return say(slip("This pool never opened", pool.title, [UNOPENED]));
  const good = pool.answers.filter(([ok]) => ok).length;
  const list = make("div", { id: "one" }, card(pool, true));
  list.className = "slipcard";
  say(slip(passes(pool) ? "This pool passes" : "This pool does not pass", `${pool.title}: ${good} of 6 answers are good`, []), list);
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
  during($("look"), async () => {
    await lookAt($("address").value.trim()); // if no server answers, the address stays for another try
    $("address").value = "";
  });
});
$("example").addEventListener("click", () =>
  during($("example"), async () => {
    world ??= await readAll();
    const entry = dollarsIn(world.first);
    const shown = aboutSavings({ pool: world.first, entry, amount: 2000, borrows: false });
    shown.prepend(make("p", { className: "small", text: "This is an example. The $2,000 are made up. The pools and the rates are real." }));
    say(shown);
  }),
);
if (TELEGRAM) {
  $("telegram").querySelector("a").href = TELEGRAM;
  $("telegram").hidden = $("telegramnote").hidden = false;
}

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
    const date = (time, how) => new Date(time).toLocaleString([], how);
    const changes = news.filter(({ text }) => !text.startsWith("The watch began."));
    const lines = changes.slice(0, 6).map(({ time, text }) =>
      make("li", {}, make("time", { dateTime: time, text: date(time, { dateStyle: "medium", timeStyle: "short" }) }), text),
    );
    if (!lines.length && news.length) lines.push(make("li", { text: `Nothing since ${date(news.at(-1).time, { dateStyle: "long" })}, when we began to look.` }));
    $("news").replaceChildren(...lines);
  })
  .catch(() => {});

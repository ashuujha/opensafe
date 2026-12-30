// The demo page. It reads the safe from Stellar's test network, lets a visitor be a saver, and lets them play
// the stranger.
import { Asset, Keypair } from "@stellar/stellar-sdk";
import { Deployed, Refused, balance, newAccount, server, trust } from "./chain.mjs";
import * as fx from "./fx.mjs";
import { show as showStory } from "./show.mjs";
import * as stage from "./stage.mjs";
import "./reel.mjs";

const $ = (id) => document.getElementById(id);
const DOLLAR = 10_000_000;
const PORTION = 1_000n * 10_000_000n; // what the faucet gives
const REFRESH = 15_000; // milliseconds
const YEAR = 31_536_000; // seconds
const QUIET = 600; // after so many seconds without a helper, the page says so
const CENT = 100_000;

const QUESTIONS = [
  ["Who made you?", "Nobody the safe knows made this pool."],
  ["Whose prices do you use?", "Its prices come from another list than the one the safe knows."],
  ["Which coins do you lend against?", "It lends against a coin that the safe does not know."],
  ["Are your rules as strict?", "Its lending rules are looser than those of the pool the safe started with."],
  ["Can anybody change your rules?", "Its boss still has free hands, and could change every rule later."],
  ["Are you open and insured right now?", "It is closed, or nobody insures it."],
];

/** The other reasons that the contract gives for a no. */
const REASONS = {
  10: "The safe needs two looks at the meter of this pool, a week apart, and the last one may not be old. A week is one minute here: press “Read its meter”, wait a minute, and read it again.",
  11: "It does not pay enough more than the place where the money is now.",
  12: "The savings would be too big a part of this pool.",
  13: "Some money was missing after the move, so everything was undone.",
  14: "All is well. The safe looked for itself and found nothing wrong, so the bell stays silent.",
  15: "There is nothing to move there yet.",
  16: "That amount is too small.",
  17: "You do not have that many shares.",
  18: "The pool has no cash right now.",
  1216: "Nothing moved: what is left to move is too little for the pool to take.", // Blend's own words for it
};
const reason = (code) => QUESTIONS[code - 1]?.[1] ?? REASONS[code] ?? `The pool answered with its own error ${code}.`;

const PLACES = [
  ["steady", "Steady", "Honest. It pays a little."],
  ["better", "Better", "Honest, and it pays more."],
  ["sunny", "Sunny", "Honest, and it pays the most. Everybody holds its key."],
  ["worthless", "Free Money", "A thief's. It takes a coin that he prints."],
  ["freeHands", "Trust Me", "A thief's. Perfect today, but he can still change the rules."],
];

const explorer = (kind, what) => `https://stellar.expert/explorer/testnet/${kind}/${what}`;
const element = (tag, text = "", props = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
const link = (text, href) => element("a", text, { href, target: "_blank", rel: "noopener" });
const money = (stroops, digits = 7) =>
  `$${(Number(stroops) / DOLLAR).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

const record = await (await fetch("testnet.json")).json();
const asker = record.people.team;
let safe;

// ------------------------------------------------------------------------------- the safe right now

const dollar = { asset: new Asset("TUSD", record.people.issuer) };
/** What the last look found. `yearly` is what a dollar in the safe earns in a year, after the helper's part. */
const now = { worth: 0, yearly: 0, at: 0, place: undefined, cash: 0, part: 0, clock: 0, looked: 0, saved: false };
const played = new Date(record.played).toLocaleString("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
/** The visitor's own savings, in ten-millionths of a dollar. */
const mine = { claim: 0 };
let fee;

async function look() {
  safe ??= await Deployed.find(record.opensafe.id);
  fee ??= Number((await safe.look(asker, "rules")).limits.fee) / DOLLAR;
  const [worth, books, ledger] = await Promise.all([
    safe.look(asker, "worth"),
    safe.look(asker, "books"),
    server.getLatestLedger(),
  ]);
  const away = worth - books.loose;
  const part = Number(away) / Number(worth);
  const place = PLACES.find(([key]) => record.pools[key].id === books.place);
  const [{ rate, saved }, looked, cash] = place
    ? await Promise.all([rateOf(place[0]), lastLook(books.place), balance(books.place, dollar).catch(() => away)])
    : [{ rate: 0 }, 0, 0];
  // The helper who brought the savings here gets a tenth of what they earn above the last place.
  const helpers = books.helper ? fee * Math.max(0, rate - Number(books.base) / DOLLAR) : 0;
  Object.assign(now, {
    worth: Number(worth),
    yearly: part * (rate - helpers),
    at: performance.now(),
    place: books.place,
    cash: Number(cash),
    part,
    clock: Number(ledger.closeTime),
    looked,
    saved,
  });
  if (visitor) mine.claim = Number(await safe.look(asker, "claim", { who: visitor.publicKey() }));
  for (const [id, tile] of Object.entries(tiles)) {
    tile.querySelector(".has").textContent = id === books.place ? `has ${money(away, 2)} of it` : "";
  }
  $("lent").textContent = money(away, 2);
  $("lentnote").textContent = place ? `by ${place[1]}, which passed all six` : "every dollar is at home";
  stage.stock(books.place === chosen().id);
  $("oldpool").hidden = !record.pools.old || Boolean(mine.claim);
  $("leave").hidden = !mine.claim;
  $("join").hidden = Boolean(mine.claim);
  $("movein").hidden = Boolean(mine.claim) || !record.pools.old;

  $("home").textContent = `${money(books.loose, 2)} at home`;
  $("out").textContent = place ? `${money(away, 2)} away` : "nothing away";
  const percent = `${(rate * 100).toFixed(2)}% a year`;
  $("where").textContent = !place
    ? "every dollar is at home"
    : saved
      ? `lent out by ${place[1]}. No fresh reading: it paid ${percent} when last measured, on ${played} UTC`
      : `lent out by ${place[1]}, at ${percent}`;
  $("split").style.setProperty("--home", `${Math.round((1 - part) * 100)}fr`);
  $("split").style.setProperty("--out", `${Math.round(part * 100)}fr`);
  const all = mine.claim ? `Everybody's savings together: ${money(worth, 2)}. ` : "";
  $("read").textContent = `${all}Read from ledger ${ledger.sequence.toLocaleString("en-US")} of Stellar's test network.`;
  show();
}

/**
 * What a pool really paid, by its own meter. If nobody has read the meter lately, the safe has no rate to give.
 * Then the page shows the rate that was saved when the story was played, and says so.
 */
async function rateOf(key) {
  try {
    return { rate: Number(await safe.look(asker, "paid", { place: record.pools[key].id })) / DOLLAR };
  } catch {
    return { rate: record.rates[key] / 100, saved: true };
  }
}

/** When somebody last read this pool's meter, on the network's clock. Helpers do that once a week. */
async function lastLook(place) {
  const seen = await safe.look(asker, "window", { place });
  return Number(seen?.new.time ?? 0);
}

const plural = (count, unit) => `${count} ${unit}${count === 1 ? "" : "s"}`;
const span = (seconds) =>
  seconds < 90 ? plural(Math.round(seconds), "second") : seconds < 5400 ? plural(Math.round(seconds / 60), "minute") : plural(Math.round(seconds / 3600), "hour");

/** The big number rolls to a new amount: it does not jump. */
const rolling = { value: 0, whose: "" };
function roll(whose, target) {
  const far = rolling.whose === whose && Math.abs(target - rolling.value) > DOLLAR / 2;
  rolling.value = far ? rolling.value + (target - rolling.value) * 0.22 : target;
  rolling.whose = whose;
  $("whose").textContent = whose;
  $("worth").textContent = money(rolling.value);
}

/** What one's savings would earn: the slider sets the amount. */
function earnings(rate) {
  const dollars = Number($("amount").value);
  const year = dollars * now.yearly;
  $("earn").textContent = `$${dollars.toLocaleString("en-US")} here would earn about $${year.toFixed(year < 10 ? 2 : 0)} a year at ${rate}.`;
}

/** Between two looks, the interest runs on. */
const grown = () => 1 + (now.yearly * (performance.now() - now.at)) / 1000 / YEAR;

/** The money first: the visitor's own once there is some, and everybody's before that. */
function show() {
  if (!now.at) return;
  const passed = (performance.now() - now.at) / 1000;
  const growth = grown();
  const quiet = now.clock - now.looked + passed;
  // As long as helpers come, there is nothing to say about them.
  $("helper").textContent = now.looked && quiet > QUIET ? `No helper has looked for ${span(quiet)}, so nobody would ring the bell now.` : "";
  const rate = now.saved ? "the last measured rate" : "today's rate";
  $("all").textContent = money(now.worth * growth, 2);
  if (!mine.claim) {
    roll("Everybody's savings", now.worth * growth);
    earnings(rate);
    return;
  }
  // A saver's part of what is away has to come out of the pool, and the pool can only pay what it has in cash.
  const free = now.part ? Math.min(mine.claim, now.cash / now.part) : mine.claim;
  const out = free >= mine.claim ? "all of it" : money(free, 2);
  roll("Your savings", mine.claim * growth);
  $("earn").textContent = `About $${((mine.claim / DOLLAR) * now.yearly).toFixed(2)} a year at ${rate}. You can take out ${out} today.`;
}

// -------------------------------------------------------------------------------- the visitor saves

const tell = (text) => ($("mine").textContent = text);

/** A throwaway account with 1,000 test dollars from the faucet. */
async function withPlayMoney() {
  tell("Making a throwaway account for you…");
  const who = await account();
  tell("Getting $1,000 of play money…");
  await trust(who, dollar);
  const faucet = await Deployed.find(record.faucet);
  await faucet.call(who, "give", { to: who.publicKey() });
  return who;
}

async function nowASaver(text, hash, from) {
  $("mine").replaceChildren(`${text} `, link("Look it up", explorer("tx", hash)));
  await Promise.all([fx.fly(from, $("worth"), 14).then(() => fx.pop($("worth"))), look()]);
}

/** The whole story in one tap: savings sit in a pool that closed, and one signature brings them here. */
async function moveIn() {
  const who = await withPlayMoney();
  const id = who.publicKey();
  tell("Setting the scene: your $1,000 goes into Old Pool, which is closed and pays nothing…");
  const old = await Deployed.find(record.pools.old.id);
  const supply = { request_type: 0, address: record.coins.usd, amount: PORTION };
  await old.call(who, "submit", { from: id, spender: id, to: id, requests: [supply] });
  $("oldpool").classList.add("full");
  $("oldhas").textContent = "holds your $1,000, and pays 0.00%";
  fx.fly($("movein"), $("oldpool"), 8);
  tell("Now the one signature: out of Old Pool, straight into the safe…");
  const { hash } = await safe.call(who, "move_in", { who: id, from: old.id, exit: id });
  $("oldpool").classList.remove("full");
  $("oldhas").textContent = "closed to new loans, pays 0.00%";
  await nowASaver("One signature took your $1,000 out of the closed pool and into the safe.", hash, $("oldpool"));
}

async function join() {
  const who = await withPlayMoney();
  const id = who.publicKey();
  tell("Putting it in the safe…");
  const { hash } = await safe.call(who, "join", { who: id, amount: PORTION, exit: id });
  await nowASaver("Your $1,000 is in the safe.", hash, $("join"));
}

async function leave() {
  tell("Counting your part and paying it out…");
  const id = visitor.publicKey();
  const shares = await safe.look(asker, "shares", { who: id });
  const { value, hash } = await safe.call(visitor, "leave", { who: id, shares });
  mine.claim = 0;
  $("mine").replaceChildren(`You put in $1,000 and got ${money(value)} back. `, link("Look it up", explorer("tx", hash)));
  await Promise.all([fx.fly($("worth"), $("mine"), 14), look()]);
}

// --------------------------------------------------------------------------------- the stranger

/** The tile of each pool on the board, by the pool's address. */
const tiles = {};

function showPlaces() {
  for (const [key, name, text] of PLACES) {
    const { id } = record.pools[key];
    const label = element("label", "", { className: "place" });
    label.append(
      element("input", "", { type: "radio", name: "place", value: id, checked: key === "worthless" }),
      element("b", name),
      element("span", text),
      element("i", "", { className: "has" }),
    );
    tiles[id] = label;
    $("places").append(label);
  }
  const label = element("label", "", { className: "place" });
  const address = element("input", "", { type: "text", placeholder: "Paste any address: C…", ariaLabel: "Address of another contract" });
  const radio = element("input", "", { type: "radio", name: "place", value: "" });
  address.addEventListener("input", () => {
    radio.checked = true;
    radio.value = address.value.trim();
    blank();
  });
  label.append(radio, element("b", "Another contract"), address);
  $("places").append(label);
  $("places").addEventListener("change", blank);
}

/** The pool that is chosen right now. A press reads it once, because a call takes a while. */
function chosen() {
  const radio = document.querySelector("input[name=place]:checked");
  return { id: radio.value, name: radio.parentElement.querySelector("b").textContent };
}

function blank() {
  const { id, name } = chosen();
  const known = PLACES.find(([key]) => record.pools[key].id === id);
  stage.stall(known ? known[0] : "other", known ? name : "Your pool");
  stage.stock(Boolean(id) && id === now.place);
  $("chosen").textContent = `Six questions to ${name}`;
  showQuestions(-1);
  $("verdict").textContent = `Drag the money onto the stall of ${name}, or press the black button.`;
}

/** `answer` is what the contract said: 0 for a pass, or the number of the first question that went wrong. */
function showQuestions(answer, asked = 6) {
  const rows = QUESTIONS.map(([question], index) => {
    const number = index + 1;
    const known = answer !== -1 && number <= asked;
    const state = !known ? "" : answer === 0 || number < answer ? "yes" : number === answer ? "no" : "unasked";
    const row = element("li", "", { className: state });
    row.append(element("span", question), element("em", { yes: "good", no: "no", unasked: "not asked" }[state] ?? ""));
    return row;
  });
  $("questions").replaceChildren(...rows);
}

/** What the safe said about a pool stays stamped on its tile. */
function stamp(pool, answer) {
  const tile = tiles[pool.id];
  if (!tile) return;
  tile.dataset.state = answer ? "bad" : "good";
  tile.dataset.question = answer;
}

/** The contract has answered all at once. The page shows the questions going out one by one. */
async function playQuestions(answer, quick) {
  for (let number = 1; number <= (answer || 6); number++) {
    await stage.question(number, QUESTIONS[number - 1][0], number !== answer, quick);
    showQuestions(answer, number);
  }
  showQuestions(answer);
}

async function ask(pool) {
  const answer = await safe.look(asker, "ask", { place: pool.id, hint: undefined });
  await playQuestions(answer);
  stamp(pool, answer);
  $("verdict").textContent = answer
    ? `Stopped at question ${answer}. ${reason(answer)}`
    : "Six good answers. This pool may hold savings, a little more every week.";
  if (answer) fx.shake(tiles[pool.id]);
  await (answer ? stage.failed() : stage.passed());
}

// The visitor's throwaway account. Its secret key is kept in this tab's session storage, so that a reload does
// not lose sight of the play money. It is a key for Stellar's test network only, where nothing has any value.
const KEPT = "opensafe-testnet-visitor";
let visitor;

function greet() {
  const id = visitor.publicKey();
  const who = link(`${id.slice(0, 6)}…${id.slice(-4)}`, explorer("account", id));
  $("visitor").replaceChildren("You are ", who, ", a throwaway account that this page made in your browser. It has no rights over the safe. Neither has anybody else.");
}

/** After a reload: the account from before, if this tab had one and the network knows it. */
async function comeBack() {
  try {
    const key = Keypair.fromSecret(sessionStorage.getItem(KEPT));
    await server.getAccount(key.publicKey());
    visitor = key;
    greet();
  } catch {
    // No account yet, or this browser keeps nothing.
  }
}

async function account() {
  if (!visitor) await comeBack();
  if (!visitor) {
    visitor = await newAccount();
    try {
      sessionStorage.setItem(KEPT, visitor.secret());
    } catch {
      // Then a reload starts afresh.
    }
    greet();
  }
  return visitor;
}

/** Where the savings are lent out, and how much. */
async function lentOut() {
  const [worth, books] = await Promise.all([safe.look(asker, "worth"), safe.look(asker, "books")]);
  return { place: books.place, away: Number(worth - books.loose) };
}

/**
 * A real call to the contract, signed by the visitor's own account. A call that goes through may still have
 * changed nothing, so `done` gets what was lent out before and after, and says what really came of it.
 */
const act = (name, args, done, effect = () => {}) => async (pool) => {
  const pointing = name === "carry";
  if (pointing) stage.pointing();
  let before, hash, after;
  try {
    if (!visitor) $("verdict").textContent = "Making a throwaway account with free test XLM…";
    const who = await account();
    $("verdict").textContent = "Waiting for the next ledger, about five seconds…";
    before = await lentOut();
    ({ hash } = await safe.call(who, name, args(pool.id, who.publicKey())));
    after = await lentOut();
    if (pointing) $("tries").textContent = ++tries;
  } catch (error) {
    // A nonsense address or a silent network is no answer from the contract, and does not count as a try.
    if (pointing && error instanceof Refused && error.code) $("tries").textContent = ++tries;
    throw error;
  } finally {
    if (pointing) stage.answered();
  }
  const text = done(pool, before, after);
  effect(pool, before, after);
  $("verdict").textContent = text;
  write(`${text} `, hash);
  await look();
};

function write(text, hash) {
  const line = element("li", text, { className: hash ? "" : "bad" });
  if (hash) line.append(link("Look it up", explorer("tx", hash)));
  $("log").prepend(line);
}

/** How often this visitor has tried to send the savings somewhere, and how often the contract said no. */
let tries = 0;
let stopped = 0;

/** While a job runs, nothing can be pressed or chosen. `failed` hears about an error. */
async function locked(job, failed) {
  const controls = document.querySelectorAll("button, #places input, #d-address");
  controls.forEach((one) => (one.disabled = true));
  try {
    await job();
  } catch (error) {
    await failed(error);
  } finally {
    controls.forEach((one) => (one.disabled = false));
  }
}

/** Runs a job for the pool that is chosen at the press. */
function button(id, job, failed) {
  $(id).addEventListener("click", () => {
    const pool = chosen();
    return locked(
      () => job(pool),
      (error) => {
        const known = error instanceof Refused && error.code;
        const text = known ? reason(error.code) : explain(error);
        return failed(known && !text.startsWith("Nothing moved") ? `The safe says no. ${text}` : text, error, pool, id);
      },
    );
  });
}

async function refused(text, { code }, pool, id) {
  const question = code > 0 && code <= 6;
  if (question) await playQuestions(code, true);
  if (question) stamp(pool, code);
  if (question && id === "carry") {
    // The thief grabs the money and runs. The savings are still where they were: the contract saw to that.
    await stage.caught();
    stopped++;
    $("tricks").textContent = `stopped ${stopped === 1 ? "once" : `${stopped} times`} by the contract`;
    fx.pop($("stolen"));
  } else if (code === 14) await stage.silent();
  $("verdict").textContent = text;
  write(`${pool.name}: ${text}`);
}

const explain = (error) =>
  /address|contract id|checksum|invalid/i.test(error.message)
    ? "That is not the address of a contract on the test network."
    : `The test network did not answer. Try again in a moment. (${String(error.message).slice(0, 90)})`;

// ------------------------------------------------------------------------------------ what happened

/** The story in three lines. Each one leads to the transaction that it is about. The whole list is in docs/TESTNET.md. */
const STORY = [
  [/tries to send the savings there/, "A thief tried to move the savings to a bad pool. The safe said no, and nothing moved."],
  [/up to the limit/, "A helper moved the savings to a pool that paid more, a little at a time."],
  [/rings the bell/, "That pool closed. A stranger rang the bell, and all of the savings came home."],
];
function whatHappened() {
  const lines = STORY.map(([what, text]) => {
    const { transaction } = record.story.find((step) => what.test(step.what));
    const line = element("li", `${text} `);
    line.append(link("Look it up", explorer("tx", transaction)));
    return line;
  });
  $("story").replaceChildren(...lines);
  $("ids").replaceChildren("The safe lives at ", link(record.opensafe.id, explorer("contract", record.opensafe.id)));
}

showPlaces();
blank();
whatHappened();
button("movein", moveIn, tell);
button("join", join, tell);
button("leave", leave, tell);
button("ask", ask, refused);

function moved(pool, before, after) {
  const more = after.away - (before.place === pool.id ? before.away : 0);
  return after.place !== pool.id || more < CENT
    ? `Nothing moved: ${pool.name} already holds all it may hold for now.`
    : `The safe moved ${money(more, 2)} to ${pool.name}, and counted every dollar.`;
}
const noted = (pool) => `Read the meter of ${pool.name}.`;
function rang(pool, before, after) {
  if (before.place !== pool.id) {
    return `The bell rang for ${pool.name}. None of our money was there, and its week in the window starts again.`;
  }
  const home = `The bell rang for ${pool.name}, and ${money(before.away - after.away, 2)} came home.`;
  return after.place ? `${home} The rest follows when the pool has cash again.` : home;
}
function acted(pool, before, after) {
  const more = after.away - (before.place === pool.id ? before.away : 0);
  if (after.place === pool.id && more >= CENT) stage.sent();
  else stage.full();
}
const cameHome = (pool, before) => void stage.home(before.place === pool.id);
button("carry", act("carry", (to, helper) => ({ to, helper }), moved, acted), refused);
button("note", act("note", (place) => ({ place }), noted, () => void stage.nod()), refused);
button("ring", act("ring", (place, who) => ({ who, place, hint: undefined }), rang, cameHome), refused);
setInterval(show, 100);
$("amount").addEventListener("input", () => {
  fx.pile(Number($("amount").value));
  show();
});
fx.pile(1000);
const refresh = () => look().catch((error) => ($("read").textContent = explain(error)));
await comeBack();
await refresh();
if (mine.claim) tell("Welcome back. Your play money is still in the safe.");
showStory(record, {
  account,
  look,
  locked,
  link: (text, hash) => link(text, explorer("tx", hash)),
  reason: (code) => reason(code),
  questions: async (answer, quick) => playQuestions(answer, quick),
  has: () => mine.claim > 0,
  ledger: () => server.getLatestLedger(),
  mine: () => money(mine.claim * grown()),
  /** What a dollar in the safe earns in a year, in percent. */
  rate: () => now.yearly * 100,
});
for (const mode of ["show", "steal"]) {
  $(`tab-${mode}`).addEventListener("click", () => {
    $("stranger").dataset.mode = mode;
    for (const other of ["show", "steal"]) $(`tab-${other}`).setAttribute("aria-pressed", other === mode);
    stage.cleared();
    if (mode === "steal") blank();
  });
}
setInterval(refresh, REFRESH);

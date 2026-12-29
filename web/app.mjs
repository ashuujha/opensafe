// The demo page. It reads the safe from Stellar's test network and lets a visitor play the stranger.
import { Asset } from "@stellar/stellar-sdk";
import { Deployed, Refused, newAccount, server, trust } from "./chain.mjs";

const $ = (id) => document.getElementById(id);
const DOLLAR = 10_000_000;
const PORTION = 1_000n * 10_000_000n; // what the faucet gives
const REFRESH = 15_000; // milliseconds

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
  18: "The pool has no cash right now.",
};
const reason = (code) => QUESTIONS[code - 1]?.[1] ?? REASONS[code];

const PLACES = [
  ["steady", "Steady", "Built by the rules. It pays a little, and the safe took it as its yardstick."],
  ["better", "Better", "Built by the same rules, and it pays more."],
  ["worthless", "Free Money", "A thief's. It lends dollars against a coin that the thief prints."],
  ["freeHands", "Trust Me", "A thief's. Every rule is perfect today, and the thief can still change them."],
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

const now = { worth: 0, perSecond: 0, at: 0, place: undefined };

async function look() {
  safe ??= await Deployed.find(record.opensafe.id);
  const [worth, books, ledger] = await Promise.all([
    safe.look(asker, "worth"),
    safe.look(asker, "books"),
    server.getLatestLedger(),
  ]);
  const away = worth - books.loose;
  const part = Number(away) / Number(worth);
  const place = PLACES.find(([key]) => record.pools[key].id === books.place);
  const rate = place ? await rateOf(place[0]) : 0;
  Object.assign(now, { worth: Number(worth), perSecond: (Number(away) * rate) / 31_536_000, at: performance.now(), place: books.place });
  $("home").textContent = `${money(books.loose, 2)} at home`;
  $("out").textContent = place ? `${money(away, 2)} away` : "nothing away";
  $("where").textContent = place ? `lent out by ${place[1]}, at ${(rate * 100).toFixed(2)}% a year` : "every dollar is at home";
  $("split").style.setProperty("--home", `${Math.round((1 - part) * 100)}fr`);
  $("split").style.setProperty("--out", `${Math.round(part * 100)}fr`);
  $("read").textContent = `in the safe, read from ledger ${ledger.sequence.toLocaleString("en-US")}`;
  if (mine.claim) mine.claim = Number(await safe.look(asker, "claim", { who: visitor.publicKey() }));
}

/** What a pool really paid, by its own meter. Without a fresh reading we show what it paid in the story. */
async function rateOf(key) {
  try {
    return Number(await safe.look(asker, "paid", { place: record.pools[key].id })) / DOLLAR;
  } catch {
    return record.rates[key] / 100;
  }
}

/** Between two looks, the interest runs on. */
function tick() {
  if (!now.at) return;
  const grown = (now.perSecond * (performance.now() - now.at)) / 1000;
  $("worth").textContent = money(now.worth + grown);
  if (mine.claim) $("mine").textContent = `Yours: ${money(mine.claim + (grown * mine.claim) / now.worth)}`;
}

// -------------------------------------------------------------------------------- the visitor saves

const mine = { claim: 0 };

async function join() {
  const tell = (text) => ($("mine").textContent = text);
  tell("Making a throwaway account for you…");
  const who = await account();
  const id = who.publicKey();
  tell("Getting 1,000 test dollars…");
  await trust(who, { asset: new Asset("TUSD", record.people.issuer) });
  const faucet = await Deployed.find(record.faucet);
  await faucet.call(who, "give", { to: id });
  tell("Putting them in the safe…");
  await safe.call(who, "join", { who: id, amount: PORTION, exit: id });
  mine.claim = Number(await safe.look(asker, "claim", { who: id }));
  $("join").hidden = true;
  $("leave").hidden = false;
  await look();
}

async function leave() {
  mine.claim = 0;
  $("mine").textContent = "Counting your part and paying it out…";
  const who = await account();
  const id = who.publicKey();
  const shares = await safe.look(asker, "shares", { who: id });
  const { value, hash } = await safe.call(who, "leave", { who: id, shares });
  $("mine").replaceChildren(`You put in $1,000 and got ${money(value)} back. `, link("Look it up", explorer("tx", hash)));
  $("join").hidden = false;
  $("leave").hidden = true;
  await look();
}

// --------------------------------------------------------------------------------- the stranger

function showPlaces() {
  for (const [key, name, text] of PLACES) {
    const label = element("label", "", { className: "place" });
    label.append(
      element("input", "", { type: "radio", name: "place", value: record.pools[key].id, checked: key === "worthless" }),
      element("b", name),
      element("span", text),
    );
    $("places").append(label);
  }
  const label = element("label", "", { className: "place" });
  const address = element("input", "", { type: "text", placeholder: "C…", ariaLabel: "Address of another contract" });
  const radio = element("input", "", { type: "radio", name: "place", value: "" });
  address.addEventListener("input", () => {
    radio.checked = true;
    radio.value = address.value.trim();
    blank();
  });
  label.append(radio, element("b", "Another contract"), element("span", "Paste any address on the test network."), address);
  $("places").append(label);
  $("places").addEventListener("change", blank);
}

const chosen = () => document.querySelector("input[name=place]:checked");
const chosenName = () => chosen().parentElement.querySelector("b").textContent;

function blank() {
  $("chosen").textContent = `Six questions to ${chosenName()}`;
  showQuestions(-1);
  $("verdict").textContent = "Press “Ask the six questions”.";
}

/** `answer` is what the contract said: 0 for a pass, or the number of the first question that went wrong. */
function showQuestions(answer) {
  const rows = QUESTIONS.map(([question], index) => {
    const number = index + 1;
    const state = answer === -1 ? "" : answer === 0 || number < answer ? "yes" : number === answer ? "no" : "unasked";
    const row = element("li", "", { className: state });
    row.append(element("span", question), element("em", { yes: "good", no: "no", unasked: "not asked" }[state] ?? ""));
    return row;
  });
  $("questions").replaceChildren(...rows);
}

async function ask() {
  const answer = await safe.look(asker, "ask", { place: chosen().value, hint: undefined });
  showQuestions(answer);
  $("verdict").textContent = answer
    ? `Stopped at question ${answer}. ${reason(answer)}`
    : "Six good answers. This pool may hold savings, a little more every week.";
}

let visitor;
async function account() {
  if (!visitor) {
    visitor = await newAccount();
    const id = visitor.publicKey();
    $("visitor").replaceChildren("You are ", link(`${id.slice(0, 6)}…${id.slice(-4)}`, explorer("account", id)), ", a throwaway account that this page made in your browser. It has no rights over the safe. Neither has anybody else.");
  }
  return visitor;
}

/** A real call to the contract, signed by the visitor's own account. */
const act = (name, args, done) => async () => {
  const ours = now.place === chosen().value;
  $("verdict").textContent = "Making a throwaway account with free test XLM…";
  const who = await account();
  $("verdict").textContent = "Waiting for the next ledger, about five seconds…";
  const { hash } = await safe.call(who, name, args(chosen().value, who.publicKey()));
  $("verdict").textContent = done(ours);
  write(`${done(ours)} `, hash);
  await look();
};

function write(text, hash) {
  const line = element("li", text, { className: hash ? "" : "bad" });
  if (hash) line.append(link("Look it up", explorer("tx", hash)));
  $("log").prepend(line);
}

function button(id, job, failed) {
  $(id).addEventListener("click", async () => {
    const buttons = document.querySelectorAll("button");
    buttons.forEach((one) => (one.disabled = true));
    try {
      await job();
    } catch (error) {
      const known = error instanceof Refused && error.code;
      failed(known ? `The safe says no. ${reason(error.code)}` : explain(error), error);
    } finally {
      buttons.forEach((one) => (one.disabled = false));
    }
  });
}

function refused(text, { code }) {
  if (code > 0 && code <= 6) showQuestions(code);
  $("verdict").textContent = text;
  write(`${chosenName()}: ${text}`);
}

const explain = (error) =>
  /address|contract id|checksum|invalid/i.test(error.message)
    ? "That is not the address of a contract on the test network."
    : `The test network did not answer. Try again in a moment. (${String(error.message).slice(0, 90)})`;

// ------------------------------------------------------------------------------------ the passbook

function showStory() {
  const rows = record.story.map((step) => {
    const row = element("tr");
    const cell = element("td");
    cell.append(link(`${step.transaction.slice(0, 8)}…`, explorer("tx", step.transaction)));
    row.append(element("td", `${step.who} `), element("td", step.what), element("td", step.result || "done"), cell);
    return row;
  });
  $("story").replaceChildren(...rows);
  const day = new Date(record.played).toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" });
  $("played").textContent = `The first ten minutes of this safe, on ${day} UTC. Every line is a transaction that you can look up.`;
  $("ids").replaceChildren("The safe lives at ", link(record.opensafe.id, explorer("contract", record.opensafe.id)));
}

$("join").hidden = !record.faucet;
showPlaces();
blank();
showStory();
button("join", join, (text) => ($("mine").textContent = text));
button("leave", leave, (text) => ($("mine").textContent = text));
button("ask", ask, refused);
const moved = () => `The safe moved what may go to ${chosenName()}, and counted it.`;
const noted = () => `Read the meter of ${chosenName()}.`;
const rang = (ours) =>
  ours
    ? `The bell rang for ${chosenName()}, and the money came home.`
    : `The bell rang for ${chosenName()}. None of our money was there, and its week in the window starts again.`;
button("carry", act("carry", (to, helper) => ({ to, helper }), moved), refused);
button("note", act("note", (place) => ({ place }), noted), refused);
button("ring", act("ring", (place, who) => ({ who, place, hint: undefined }), rang), refused);
setInterval(tick, 100);
const refresh = () => look().catch((error) => ($("read").textContent = explain(error)));
await refresh();
setInterval(refresh, REFRESH);

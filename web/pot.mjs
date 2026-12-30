// The page of the pots: make one, let friends in with a link, try to steal it, pay a bill. What really happens is in
// pots.mjs, the picture is in jar.mjs, and every line under "What happened" is on Stellar's test network.
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { Refused, balance, newAccount, server, sleep } from "./chain.mjs";
import { Drill } from "./drill.mjs";
import * as fx from "./fx.mjs";
import { Jar } from "./jar.mjs";
import { DOLLAR, NO, Pots, readTicket, ticket } from "./pots.mjs";
import qrcode from "./vendor/qrcode.mjs";

const $ = (id) => document.getElementById(id);
const LOOK_AGAIN = 4; // seconds
const YEAR = 31_536_000;
const CHIPS = [50, 100, 200, 500];
const MOST = 1_000; // dollars in one go: what the faucet gives
const NAMES = { steady: "Steady", better: "Better", sunny: "Sunny", worthless: "Free Money", freeHands: "Trust Me", old: "Old Pool" };

const record = await (await fetch("testnet.json")).json();
const pots = new Pots(record);
const drill = new Drill(record);
const jar = new Jar($("jar"));

const explorer = (kind, what) => `https://stellar.expert/explorer/testnet/${kind}/${what}`;
const link = (text, href) => Object.assign(document.createElement("a"), { textContent: text, href, target: "_blank", rel: "noopener" });
const proof = (hash) => link("Look it up", explorer("tx", hash));
const money = (stroops, digits = 2) =>
  `$${(Number(stroops) / DOLLAR).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
const stroops = (dollars) => BigInt(Math.round(Number(dollars) * DOLLAR));
const say = (...parts) => $("said").replaceChildren(...parts);

// ------------------------------------------------------------------------------- what this browser remembers

/** The key of a throwaway account with play money, a name, and the links of the pots. Nothing of it leaves the browser. */
const memory = (() => {
  try {
    return JSON.parse(localStorage.getItem("opensafe-pots")) ?? {};
  } catch {
    return {};
  }
})();
memory.pots ??= {};
function remember(more) {
  Object.assign(memory, more);
  try {
    localStorage.setItem("opensafe-pots", JSON.stringify(memory));
  } catch {
    // Then it lasts only as long as this page is open.
  }
}

const exists = (id) =>
  server.getAccount(id).then(
    () => true,
    (error) => {
      if (/not found/i.test(error.message)) return false; // the test network starts afresh from time to time
      throw error;
    },
  );

let purse;
/** The visitor's own throwaway account. It is made once, and early, so that nobody has to wait for it. */
function wallet() {
  const open = async () => {
    const old = memory.secret && Keypair.fromSecret(memory.secret);
    if (old && (await exists(old.publicKey()))) return old;
    const key = await newAccount();
    remember({ secret: key.secret(), pots: old ? {} : memory.pots });
    return key;
  };
  purse ??= open().catch((error) => {
    purse = undefined;
    throw error;
  });
  return purse;
}
/** The account, with at least so much play money in it. */
async function afford(amount) {
  const who = await wallet();
  if ((await balance(who.publicKey(), pots.dollar).catch(() => 0n)) < amount) await pots.allowance(who);
  return who;
}
let early;
const prepare = () => (early ??= afford(stroops(1_000)).catch(() => (early = undefined)));

// --------------------------------------------------------------------------------------------- the pot

/** `now` is what we last saw. `pass` is the link: which pot, and the key to its door. */
let pass;
let now;
let place = {};
let names = {};
let seen = new Set();
let feed = [];
let from;
let turn = 0;
let shut = 0; // when this visitor closed the pool, on the clock of the ledger

const myself = () => memory.secret && Keypair.fromSecret(memory.secret).publicKey();
const me = () => now?.members.find((member) => member.who === myself());
const nameOf = (who) => (who === myself() ? "You" : (names[who] ?? `${who.slice(0, 4)}…${who.slice(-4)}`));
const payee = (to) => (to === record.people.hotel ? "Hotel" : (names[to] ?? "Someone"));

function show(state) {
  document.body.dataset.state = state;
  for (const id of ["start", "door", "in"]) $(id).hidden = id !== state;
  $("feed").hidden = state !== "in";
}

/** Which pool works with the money now, and what a dollar earns in a year. */
async function whereabouts() {
  await drill.find();
  const [worth, books, rules] = await Promise.all([drill.look("worth"), drill.look("books"), (place.rules ??= drill.look("rules"))]);
  const key = Object.keys(record.pools).find((name) => record.pools[name].id === books.place);
  const rate = key ? await drill.look("paid", { place: books.place }).then((paid) => Number(paid) / DOLLAR, () => (record.rates[key] ?? 0) / 100) : 0;
  const helpers = books.helper ? (Number(rules.limits.fee) / DOLLAR) * Math.max(0, rate - Number(books.base) / DOLLAR) : 0;
  const away = Number(worth - books.loose) / Number(worth);
  place = { rules: place.rules, key, name: key && NAMES[key], yearly: away * (rate - helpers) };
}

function draw() {
  if (!now) return;
  const bill = now.bill;
  const last = now.paid.at(-1);
  const recent = last && Date.now() / 1000 - last.time < 600;
  jar.draw({ ...now, me: myself(), place: place.name, payee: bill ? payee(bill.to) : recent ? payee(last.to) : undefined });
  if (!me()) return drawDoor();
  show("in");
  $("p-name").textContent = `${now.name}, ${now.members.length === 1 ? "only you so far" : `${now.members.length} friends`}${now.locked ? ", locked" : ""}`;
  $("i-open").hidden = now.locked;
  $("i-lock").textContent = now.locked ? "This pot is locked. Nobody else can come in, even with the code." : "Everybody here? Lock the pot. Then nobody else can come in, even with the code.";
  $("t-lock").textContent = now.locked ? "Open it again" : "Lock the pot";
  $("t-invite").textContent = now.locked ? "The pot is locked" : "Invite friends";
  $("p-earns").textContent = place.name
    ? `Yours: ${money(me().has)}. It earns ${(place.yearly * 100).toFixed(2)}% a year while you wait.`
    : `Yours: ${money(me().has)}. All of it is at home in the safe.`;
  drawBill(bill);
}

function drawDoor() {
  show("door");
  $("e-title").textContent = now.members.length ? `Come into “${now.name}”` : `“${now.name}” is empty now`;
  const list = now.members.map((member) => member.nick).join(", ");
  $("e-who").textContent = now.members.length ? `In it: ${list}. Together ${money(now.worth)}.` : "Everybody took their part back. You can fill it again.";
  if (now.locked) $("e-who").textContent += " It is locked, so nobody else can come in. Ask a friend who is in it to open it.";
  $("e-go").hidden = now.locked;
}

function drawBill(bill) {
  $("bill").hidden = !bill;
  if (!bill) return;
  const himself = names[bill.to] !== undefined;
  const who = nameOf(bill.who);
  const to = bill.to === record.people.hotel ? "our test hotel" : himself ? (bill.to === myself() ? "you" : names[bill.to]) : `${bill.to.slice(0, 6)}…${bill.to.slice(-6)}`;
  $("bill").classList.toggle("himself", himself);
  $("b-text").textContent = `${who} ${who === "You" ? "want" : "wants"} to pay ${money(bill.amount)} to ${to}, for “${bill.what}”`;
  const part = now.worth ? (bill.amount * me().has) / now.worth : 0n;
  const warning = himself && bill.to === bill.who ? `Careful: this money goes to ${who === "You" ? "yourself" : `${who}, and nobody else`}. ` : "";
  $("b-yours").textContent = `${warning}Your part of it: ${money(part)}.`;
  const [yes, open] = [true, false].map((wanted) => now.members.filter((member) => member.yes === wanted).map((member) => nameOf(member.who)));
  $("b-votes").textContent = `Yes from: ${yes.join(", ") || "nobody"}. Still to answer: ${open.join(", ")}.`;
  $("b-yes").hidden = me().yes;
  $("b-no").textContent = bill.who === myself() ? "Never mind" : "No";
}

/** Between two looks, the interest runs on. */
setInterval(() => {
  if (!now || !me()) return;
  const grown = 1 + ((place.yearly ?? 0) * (performance.now() - now.at)) / 1000 / YEAR;
  $("p-worth").textContent = money(Number(now.worth) * grown, 7);
}, 80);

async function look() {
  const { id } = pass;
  const pot = await pots.read(id);
  if (pass?.id !== id) return; // another pot in the meantime
  now = { ...pot, at: performance.now() };
  for (const member of now.members) names[member.who] = member.nick;
  const kept = memory.pots[id];
  if (kept && Object.keys(kept.names ?? {}).length !== Object.keys(names).length) remember({ pots: { ...memory.pots, [id]: { ...kept, names: { ...names } } } });
  draw();
}

const WORDS = {
  put: (item) => `${nameOf(item.who)} put in ${money(item.amount)}.`,
  took: (item) => `${nameOf(item.who)} took back ${money(item.amount)}.`,
  paid: (item) => `Everybody said yes. ${money(item.amount)} went to ${item.who === record.people.hotel ? "the hotel" : nameOf(item.who)}.`,
  door: (item) => `${nameOf(item.who)} ${item.locked ? "locked the pot. Nobody else can come in." : "opened the pot again."}`,
  tried: (item) => `${nameOf(item.who)} tried to run away with all the money. The contract said no.`,
  rang: () => "The pool closed. The safe brought the money home by itself.",
};

/** Adds what is new to the list, and acts it out, unless it is old. */
function tell(items, quietly) {
  const fresh = items.filter((item) => !seen.has(item.id) && !seen.has(item.hash));
  if (!fresh.length) return;
  for (const item of fresh) {
    seen.add(item.id);
    // Whoever tries it, tries both ways. That is one try.
    const same = (other) => other.what === "tried" && other.who === item.who && Math.abs(other.at - item.at) < 60;
    if (item.what === "tried" && feed.some(same)) continue;
    feed.push(item);
    // Whoever closed the pool has seen the rescue already, also if another helper was faster than ours.
    if (quietly || (item.what === "rang" && Math.abs(item.at - shut) < 60)) continue;
    if (item.what === "put") jar.put(item.who);
    if (item.what === "took") jar.took(item.who);
    if (item.what === "paid") jar.paid(payee(item.who));
    if (item.what === "rang") {
      jar.closed();
      whereabouts().then(draw, () => {});
    }
    if (item.what === "tried") jar.thief(item.who);
    if (item.who !== myself()) say(WORDS[item.what](item), " ", proof(item.hash));
  }
  list();
}
function list() {
  feed.sort((a, b) => b.at - a.at);
  const began = Math.min(...feed.filter((item) => item.what === "put").map((item) => item.at));
  $("news").replaceChildren(
    ...feed
      .filter((item) => item.what !== "rang" || item.at >= began) // the safe is older than this pot
      .slice(0, 40)
      .map((item) => {
        const line = document.createElement("li");
        line.className = item.what === "tried" ? "bad" : "";
        const time = new Date(item.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        line.append(Object.assign(document.createElement("time"), { textContent: time }), WORDS[item.what](item), " ", proof(item.hash));
        return line;
      }),
  );
}

async function hear(first) {
  const { id } = pass;
  const { news, next } = await pots.news(id, from);
  // A failed try leaves no event, so this asks about one friend after the other.
  const others = now.members.filter((member) => member.who !== myself());
  const asked = first ? now.members : others.length ? [others[turn++ % others.length]] : [];
  const tries = await Promise.all(asked.map((member) => pots.tries(id, member.who).catch(() => [])));
  // Somebody came in after our last look at the pot, so we do not know the name yet.
  if (news.some((item) => item.what === "put" && !seen.has(item.id) && !names[item.who])) await look();
  if (pass?.id !== id) return;
  from = next;
  tell([...news, ...tries.flat()].sort((a, b) => a.at - b.at), first);
}

let watching = 0;
/** Looks again and again, as long as somebody is looking at the page. */
async function watch() {
  const mine = ++watching;
  for (let round = 0; mine === watching && pass; round++) {
    try {
      if (!document.hidden) {
        if (round % 4 === 0) await whereabouts();
        await look();
        await hear(round === 0);
      }
    } catch (error) {
      if (error instanceof Refused && error.code === 101) return lost();
      console.warn(error);
      if (round === 0) round--; // the first look has to work
    }
    await sleep(LOOK_AGAIN);
  }
}
function lost() {
  pass = undefined;
  begin();
  say("We cannot find that pot. Stellar's test network starts afresh from time to time. Make a new one.");
}

// ------------------------------------------------------------------------------------------- what a visitor does

const why = (error) =>
  error instanceof Refused
    ? (NO[error.code] ?? (/Crypto/.test(error.message) ? "This link does not fit this pot. Ask for a new one." : `The contract says no. (${error.code || error.message.slice(0, 80)})`))
    : "The test network did not answer. Try again in a moment.";

let busy = false;
/** One thing at a time: everything that can be pressed waits until the call is in the ledger. */
async function doing(text, job) {
  if (busy) return;
  busy = true;
  const buttons = [...document.querySelectorAll(".panel button")];
  buttons.forEach((button) => (button.disabled = true));
  say(text);
  if ($("jar").getBoundingClientRect().top < 0) document.querySelector(".arena").scrollIntoView({ behavior: "smooth" }); // the picture shows what happens
  try {
    await job();
  } catch (error) {
    console.error(error);
    say(why(error));
    fx.shake($("said"));
  }
  buttons.forEach((button) => (button.disabled = false));
  busy = false;
}
/** What a call has changed is on the page before the next one can begin. */
async function settle() {
  await look();
  await hear(false).catch(() => {});
}

/** A few round amounts to tap, and a box for any other. Whoever uses one of them leaves the other. */
function chips(id, chosen) {
  const own = Object.assign(document.createElement("input"), { type: "number", inputMode: "decimal", min: 1, max: MOST, step: 0.01, placeholder: `Or any amount, up to $${MOST.toLocaleString("en-US")}`, ariaLabel: "Your own amount in dollars" });
  own.addEventListener("input", () => $(id).querySelectorAll("[type=radio]").forEach((radio) => (radio.checked = !own.value && Number(radio.value) === chosen)));
  $(id).addEventListener("change", (event) => event.target.type === "radio" && (own.value = ""));
  for (const dollars of CHIPS) {
    const label = document.createElement("label");
    const radio = Object.assign(document.createElement("input"), { type: "radio", name: id, value: dollars, checked: dollars === chosen });
    label.append(radio, `$${dollars}`);
    $(id).append(label);
  }
  $(id).append(own);
}
const chosen = (id) => stroops(($(id).querySelector("[type=radio]:checked") ?? $(id).querySelector("[type=number]")).value);

function enterPot(next) {
  pass = next;
  // Who has left is no longer in the pot. This browser still knows the name.
  [now, names, seen, feed, from, turn] = [undefined, { ...memory.pots[pass.id]?.names }, new Set(), [], undefined, 0];
  $("news").replaceChildren();
  $("p-worth").textContent = "$ …";
  if (location.hash.slice(1) !== ticket(pass.id, pass.seed)) history.replaceState(null, "", `#${ticket(pass.id, pass.seed)}`);
  document.querySelectorAll(".drawer").forEach((drawer) => (drawer.hidden = true));
  invitation();
}

function begin() {
  watching++;
  pass = now = undefined;
  show("start");
  jar.draw({ name: "Goa trip", worth: stroops(600), place: "Better", members: [["a", "Ashu", 300], ["f", "Riya", 200], ["k", "Sam", 100]].map(([who, nick, has]) => ({ who, nick, has: stroops(has) })) });
  const mine = Object.entries(memory.pots);
  $("mine").hidden = !mine.length;
  $("mine").replaceChildren("Your pots: ", ...mine.flatMap(([, { name, link: end }], at) => [at ? ", " : "", Object.assign(document.createElement("a"), { textContent: name, href: `#${end}` })]));
  for (const id of ["m-nick", "e-nick"]) $(id).value = memory.nick ?? "";
}

function keepPot(id, seed, name, nick) {
  remember({ nick, pots: { ...memory.pots, [id]: { ...memory.pots[id], name, link: ticket(id, seed) } } });
}

$("start").addEventListener("focusin", prepare, { once: true });
$("start").addEventListener("submit", (event) => {
  event.preventDefault();
  const [name, nick, amount] = [$("m-name").value.trim(), $("m-nick").value.trim(), chosen("m-amount")];
  doing("Making you a throwaway account with $1,000 of play money…", async () => {
    await pots.find();
    await prepare();
    const who = await afford(amount);
    say("Making the pot, with your money in it…");
    const { id, seed, hash } = await pots.make(who, nick, name, amount);
    keepPot(id, seed, name, nick);
    enterPot({ id, seed });
    await whereabouts();
    await look();
    watch();
    open("invite");
    say("Your pot is on Stellar. Now a friend scans the code. No friend here? Open the link in a private window. ", proof(hash));
  });
});

$("door").addEventListener("submit", (event) => {
  event.preventDefault();
  const [nick, amount] = [$("e-nick").value.trim(), chosen("e-amount")];
  doing("One moment, your play money is on its way…", async () => {
    await prepare();
    const who = await afford(amount);
    say(`Putting ${money(amount)} into the pot…`);
    const { hash } = await pots.enter(pass.id, pass.seed, who, nick, amount);
    keepPot(pass.id, pass.seed, now.name, nick);
    await settle();
    say("You are in. The others see it on their own phones. Now try to run away with the money. ", proof(hash));
  });
});

$("t-lock").addEventListener("click", () => {
  const locked = !now.locked;
  doing(locked ? "Locking the pot…" : "Opening the pot…", async () => {
    const { hash } = await pots.lock(pass.id, await wallet(), locked);
    await settle();
    say(locked ? "The pot is locked. Nobody else can come in now, even with the code. " : "The pot is open. Whoever has the code can come in. ", proof(hash));
  });
});

$("more").addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = chosen("p-amount");
  doing(`Putting in ${money(amount)} more…`, async () => {
    const { hash } = await pots.put(pass.id, await afford(amount), amount);
    open();
    await settle();
    say(`Your ${money(amount)} is in the pot. `, proof(hash));
  });
});

$("t-take").addEventListener("click", () =>
  doing("Taking out your part, and only yours…", async () => {
    const { value, hash } = await pots.take(pass.id, await wallet(), me().shares);
    await settle();
    say(`You have your ${money(value)} back. You needed nobody's permission. `, proof(hash));
  }),
);

$("t-run").addEventListener("click", () =>
  doing("A real call to the contract: “Give me everything.”", async () => {
    const [who, own, all] = [await wallet(), me().shares, now.worth];
    const first = pots.runAway(pass.id, who, own);
    first.then(({ hash }) => seen.add(hash), () => {});
    await jar.thief(who.publicKey(), first);
    const { hash } = await first;
    say("The contract says no: that is more than your own part. Now around the back, straight to the safe behind it…");
    const second = pots.goAround(pass.id, who, own);
    second.then((try2) => seen.add(try2.hash), () => {});
    await jar.thief(who.publicKey(), second);
    const around = await second;
    feed.push({ id: `run-${hash}`, what: "tried", who: who.publicKey(), hash, at: Date.now() / 1000 });
    list();
    await look();
    say(`No, twice. The pot gives you only your own part, and the safe wants the pot's own signature. ${money(all)} is still there. The two failed calls: `, link("first", explorer("tx", hash)), ", ", link("second", explorer("tx", around.hash)), ".");
  }),
);

$("t-close").addEventListener("click", () =>
  doing("Getting a helper ready…", async () => {
    await drill.prepare();
    const { place: at } = await drill.look("books");
    if (at !== drill.id("sunny")) {
      say("First the safe moves the money to Sunny. That is the one pool that anybody may close…");
      await drill.carry("sunny", (text) => say(text));
      await whereabouts();
      draw();
    }
    say("Closing Sunny, with your money inside…");
    const { sequence } = await server.getLatestLedger();
    const guarding = drill.guard("sunny");
    guarding.catch(() => {});
    const closed = await drill.close();
    shut = closed.at;
    const rang = await guarding;
    if (rang.hash) seen.add(rang.hash);
    const [seconds] = await Promise.all([drill.seconds("sunny", sequence).catch(() => undefined), jar.closed()]);
    await whereabouts();
    await look();
    if (rang.hash) feed.push({ id: `rang-${rang.hash}`, what: "rang", hash: rang.hash, at: rang.at });
    list();
    say(`You closed the pool. ${seconds ? `${seconds} seconds later` : "A moment later"} all the money was home, and nobody in the pot had to do anything. `, link("The closing", explorer("tx", closed.hash)), ". ", ...(rang.hash ? [link("The rescue", explorer("tx", rang.hash)), "."] : []));
    // Then it goes back to work, and Sunny opens again for the next visitor.
    drill.carry("better").catch(() => {}).then(() => drill.reopen()).then(whereabouts).then(draw).catch(() => {});
  }),
);

$("ask").addEventListener("submit", (event) => {
  event.preventDefault();
  const kind = $("a-to").value;
  const to = kind === "hotel" ? record.people.hotel : kind === "me" ? myself() : $("a-address").value.trim();
  if (!StrKey.isValidEd25519PublicKey(to) && !StrKey.isValidContract(to)) return say("That is not a Stellar address. It begins with G or C and has 56 letters and numbers.");
  const amount = stroops($("a-amount").value);
  doing("Asking everybody…", async () => {
    const { value, hash } = await pots.ask(pass.id, await wallet(), to, amount, $("a-what").value.trim());
    open();
    await settle();
    say(value ? "You are alone in this pot, so your yes was enough. It is paid. " : "Your friends see the bill now. It is paid when everybody has said yes. ", proof(hash));
  });
});
$("a-to").addEventListener("change", () => ($("a-other").hidden = $("a-to").value !== "other"));

$("b-yes").addEventListener("click", () => {
  const { number } = now.bill;
  doing("Your yes is on its way…", async () => {
    const { value, hash } = await pots.yes(pass.id, await wallet(), number);
    await settle();
    say(value ? "Yours was the last yes. The bill is paid. " : "You said yes. The others still have to. ", proof(hash));
  });
});
$("b-no").addEventListener("click", () => {
  const { number } = now.bill;
  doing("Saying no…", async () => {
    const { hash } = await pots.no(pass.id, await wallet(), number);
    await settle();
    say("The bill is gone. Nothing was paid. ", proof(hash));
  });
});

// ------------------------------------------------------------------------------------------------ the drawers

/** Opens one of them and closes the others. */
function open(id) {
  for (const [button, drawer] of [["t-invite", "invite"], ["t-bill", "ask"], ["t-put", "more"]]) {
    $(drawer).hidden = drawer !== id || !$(drawer).hidden;
    $(button).setAttribute("aria-expanded", String(!$(drawer).hidden));
  }
  if (id === "ask") $("a-amount").value = Math.max(1, Math.floor((Number(now.worth) / DOLLAR) * 0.75));
}
$("t-invite").addEventListener("click", () => open("invite"));
$("t-bill").addEventListener("click", () => open("ask"));
$("t-put").addEventListener("click", () => open("more"));

const address = () => `${location.origin}${location.pathname}#${ticket(pass.id, pass.seed)}`;
function invitation() {
  const code = qrcode(0, "M");
  code.addData(address());
  code.make();
  const size = code.getModuleCount();
  const dark = [];
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) if (code.isDark(row, column)) dark.push(`M${column + 4} ${row + 4}h1v1h-1z`);
  $("qr").innerHTML = `<svg viewBox="0 0 ${size + 8} ${size + 8}" role="img" aria-label="The link to this pot, as a QR code" shape-rendering="crispEdges"><path fill="#000" d="${dark.join("")}"/></svg>`;
  $("i-whatsapp").href = `https://wa.me/?text=${encodeURIComponent(`Come into our pot. Nobody can run away with the money (play money, just try it): ${address()}`)}`;
}
// A mouse wheel over a number box would quietly change the amount.
addEventListener("wheel", () => document.activeElement?.type === "number" && document.activeElement.blur(), { passive: true });
$("i-copy").addEventListener("click", async () => {
  await navigator.clipboard.writeText(address()).then(
    () => ($("i-copy").textContent = "Copied"),
    () => say(address()),
  );
  setTimeout(() => ($("i-copy").textContent = "Copy the link"), 2000);
});
$("another").addEventListener("click", (event) => {
  event.preventDefault();
  history.replaceState(null, "", location.pathname);
  begin();
  say("Make a pot, let a friend scan its code, and then try to steal it.");
  scrollTo({ top: 0 });
});

// ------------------------------------------------------------------------------------------------- the beginning

async function arrive() {
  // These parts of the page moved. Old links still work.
  if (["#pools", "#alerts"].includes(location.hash)) return location.replace(`check.html${location.hash}`);
  const invited = readTicket(location.hash);
  if (!invited) return begin();
  if (pass?.id === invited.id) return;
  enterPot(invited);
  show("door");
  $("e-title").textContent = "Opening the pot…";
  say("Looking the pot up on Stellar…");
  if (!memory.pots[invited.id]) prepare();
  await pots.find();
  if (!Object.hasOwn(memory.pots, invited.id)) say("A friend wants you in. Take a name, put in play money, and then try to steal the pot.");
  else say("Welcome back.");
  watch();
}

chips("m-amount", 200);
chips("e-amount", 100);
chips("p-amount", 100);
begin();
addEventListener("hashchange", arrive);
$("ids").append("The pots on Stellar's test network: ", link(record.pots.id, explorer("contract", record.pots.id)), ". The safe behind them: ", link(record.opensafe.id, explorer("contract", record.opensafe.id)), ".");
await arrive();
document.body.dataset.ready = "yes";

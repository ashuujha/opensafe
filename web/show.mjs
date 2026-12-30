// The show: your money sleeps, wakes up, three robots compete for it, you close its pool, and it saves itself. This file
// only tells the story. What really happens is in drill.mjs, and every line that has a link happened on Stellar.
import { StrKey } from "@stellar/stellar-sdk";
import { Refused } from "./chain.mjs";
import { Drill, ROBOTS } from "./drill.mjs";
import * as fx from "./fx.mjs";
import * as stage from "./stage.mjs";

const $ = (id) => document.getElementById(id);
const pause = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/**
 * `page` is what the rest of the page knows: the visitor's account, the state of the safe, a look at it, the words for
 * the contract's reasons, and a link to the explorer.
 */
export function show(record, page) {
  const drill = new Drill(record);
  let running = 0; // since when the stopwatch runs
  let mood = "still"; // or "live": then the counter shows what the contract says, and grows with it

  const say = (name, earns) => {
    $("d-mood").textContent = name;
    $("d-earns").textContent = earns;
  };
  const paint = (colour) => ($("drill").dataset.mood = colour);
  const step = (text, hash, bad) => {
    const line = document.createElement("li");
    line.className = bad ? "bad" : "";
    line.append(text);
    if (hash) line.append(" ", page.link("Look it up", hash));
    $("d-steps").append(line);
    $("d-steps").scrollTop = $("d-steps").scrollHeight; // only the list rolls, never the page
  };
  const wait = (text) => ($("d-earns").textContent = text);
  const dollars = (value) => `$${(Number(value) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const next = (label, danger) => {
    $("d-go").textContent = label;
    $("d-go").classList.toggle("danger", Boolean(danger));
  };
  const a = (percent) => `${percent.toFixed(2)}% a year`;

  function tick() {
    if (running) $("d-earns").textContent = `${((performance.now() - running) / 1000).toFixed(1)} seconds in danger`;
    if (mood === "live") $("d-count").textContent = page.mine();
  }
  setInterval(tick, 60);

  // ----------------------------------------------------------------------------------------- the acts

  async function begin() {
    $("d-steps").replaceChildren();
    $("d-wallet").hidden = true;
    mood = "still";
    $("d-count").textContent = "$1,000.0000000";
    paint("");
    say("Your money", "Making you a throwaway account…");
    stage.cleared();
    stage.dress();
    stage.stall("old", "Old Pool");
    stage.stock(false);
    const [{ hash }] = await Promise.all([page.account().then((who) => drill.sleep(who, wait)), drill.prepare()]);
    stage.stock(true);
    stage.snooze(true);
    paint("asleep");
    say("Your money is asleep", "Its pool has closed. It earns $0.00 a year.");
    step("Your $1,000 sits in a pool that has closed.", hash);
    next("Wake it up");
    return race;
  }

  async function race() {
    const who = await page.account();
    wait("One signature, about five seconds…");
    const { hash } = await drill.wake(who);
    await stage.snooze(false);
    await stage.home(true);
    stage.stock(false);
    paint("awake");
    say("Your money is awake", "It is in the safe now. Where should it work?");
    step("You signed once. The money left the closed pool.", hash);
    await page.look();
    mood = "live";

    for (const [robot, key, pool] of ROBOTS) {
      stage.dress(robot);
      await stage.stall(key, pool);
      say(`${robot} wants it`, `“Put it into ${pool}!”`);
      await stage.shout(`${pool}!`);
      const answer = await drill.ask(key);
      await page.questions(answer, answer !== 0);
      if (!answer) break;
      await stage.failed();
      step(`${robot} brought ${pool}. The safe said no at question ${answer}. ${page.reason(answer)}`, "", true);
      await pause(0.5);
    }
    say("Careful is right", "Six good answers. The safe moves the money itself…");
    const carried = await drill.carry("sunny", wait);
    await stage.sent();
    stage.dress();
    stage.stock(true);
    await page.look();
    step("Careful brought Sunny. Six good answers, and the safe moved the money there.", carried.hash);
    say("Your money is working", `The safe earns ${a(page.rate())} with it now.`);
    paint("working");
    next("Now close the pool", true);
    step("Your turn. Everybody holds the key to Sunny, also you. Close it, while your money is inside.");
    return attack;
  }

  async function attack() {
    say("You are closing the pool", "A real call, about five seconds…");
    // The robot is watching already. It may see the closed pool before our own call has come back.
    const { sequence } = await page.ledger();
    let seen;
    const noticed = new Promise((done) => (seen = done));
    const guarding = drill.guard("sunny", seen);
    guarding.catch(() => {});
    const closing = drill.close();
    await Promise.race([closing, noticed]);
    running = performance.now();
    paint("danger");
    $("d-mood").textContent = "The pool is closed!";
    await stage.slammed();
    const closed = await closing;
    step("You closed Sunny, with the money inside.", closed.hash, true);
    const [rang] = await Promise.all([guarding, pause(2.5)]); // long enough to see what is going on
    running = 0;
    const seconds = await drill.seconds("sunny", sequence).catch(() => undefined);
    const time = `${seconds ? `after ${seconds} seconds` : "in a moment"}${rang.hash ? "" : ". Another helper was faster than ours"}`;
    paint("saved");
    say("Your money is home", `All of it, ${time}. You signed nothing.`);
    await stage.saved();
    step(`Careful rang the bell. The safe looked for itself, and fetched everything home ${time}.`, rang.hash);
    fx.pop($("d-count"));
    await page.look();
    await pause(1.2);

    say("Back to work", "Careful knows another good pool…");
    stage.cleared();
    stage.dress("Careful");
    await stage.stall("better", "Better");
    try {
      const again = await drill.carry("better", wait);
      await stage.sent();
      stage.stock(true);
      step("Careful brought Better. Six good answers, and the money works again.", again.hash);
      step("Greedy and Gullible get nothing. Careful gets a tenth of what the savers earn more.");
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      step("The money stays at home for now, where nobody can touch it.");
    }
    stage.dress();
    await page.look();
    paint("working");
    say("Your money saved itself", page.rate() ? `It works again, and the safe earns ${a(page.rate())}.` : "It is safe at home.");
    drill.reopen().catch(() => {}); // for the next visitor
    $("d-wallet").hidden = false;
    next("Play it again");
    return again;
  }

  /** The money of the last round leaves first, so that every round begins with a fresh $1,000. */
  async function again() {
    if (page.has()) {
      wait("Taking your money out first…");
      await drill.leave(await page.account());
      await page.look();
    }
    return begin();
  }

  async function send(event) {
    event.preventDefault();
    const address = $("d-address").value.trim();
    if (!StrKey.isValidEd25519PublicKey(address)) return wait("That is not a wallet address. It begins with G and has 56 letters and numbers.");
    if (!page.has()) return wait("There is nothing left to send. Play it again.");
    await page.locked(async () => {
      wait("Out of the safe, and on to your wallet. Two calls, about ten seconds…");
      const { value, hash, parcel } = await drill.leave(await page.account(), address);
      mood = "still";
      const sum = dollars(value);
      $("d-count").textContent = "$0.00";
      say("It is in your wallet", `${sum} of play money, sent to ${address.slice(0, 4)}…${address.slice(-4)}.`);
      step(parcel ? `${sum} wait for you as a claimable balance in TUSD. Your wallet may ask you to accept it.` : `${sum} in TUSD arrived in your wallet.`, hash);
      $("d-address").value = "";
      await page.look();
    }, failed);
  }

  function failed(error) {
    running = 0;
    console.error(error);
    const text = error instanceof Refused && error.code ? `The safe says no. ${page.reason(error.code)}` : "The test network did not answer. Press again.";
    wait(text);
  }

  let act = page.has() ? again : begin;
  $("d-go").addEventListener("click", () => {
    const label = $("d-go").textContent;
    next("Watch…");
    return page.locked(async () => (act = await act()), (error) => (next(label, act === attack), failed(error)));
  });
  $("d-wallet").addEventListener("submit", send);
}

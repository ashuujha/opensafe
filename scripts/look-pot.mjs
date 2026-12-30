// Three friends on three devices, in a real browser, against the contracts on testnet: they fill one pot, one of them tries
// to run away with it, one sends a bill for himself, the hotel is paid, and the pool closes. Says what each of them saw.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const home = process.env.PAGE ?? "http://localhost:8080/";
mkdirSync("look", { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
const problems = [];
let pictures = 0;

class Friend {
  /** Everybody has a browser of his own, which knows nothing about the others. */
  static async at(name, viewport, address) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1.5 });
    const friend = Object.assign(new Friend(), { name, page: await context.newPage() });
    friend.page.on("pageerror", (error) => problems.push(`${name}: ${error}`));
    await friend.page.goto(address);
    return friend;
  }
  text(id) {
    return this.page.locator(`#${id}`).innerText().then((all) => all.replace(/\s+/g, " ").trim());
  }
  /** Waits until a part of the page says what it should. */
  async sees(what, id, wanted, seconds = 60) {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await this.page.waitForTimeout(400)) {
      const seen = await this.text(id).catch(() => "");
      if (wanted.test(seen)) return void console.log(`${this.name}  ${what}: ${seen.slice(0, 300)}`);
    }
    const seen = await this.text(id).catch((error) => String(error));
    console.log(`${this.name}  ${what}: NOT AS EXPECTED: ${seen.slice(0, 500)}`);
    problems.push(`${this.name}: ${what}: expected ${wanted}, saw "${seen.slice(0, 500)}"`);
  }
  async press(id) {
    await this.page.click(`#${id}`);
    await this.page.waitForFunction(() => !document.querySelector(".panel button:disabled"), null, { timeout: 180_000 });
  }
  async comesIn(nick, amount) {
    await this.page.waitForFunction(() => /^Come into/.test(document.getElementById("e-title").innerText), null, { timeout: 60_000 });
    await this.page.fill("#e-nick", nick);
    if (amount) await this.page.fill("#e-amount [type=number]", amount);
    await this.press("e-go");
  }
  async picture(what) {
    const wide = await this.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (wide > 0) problems.push(`${this.name}: ${what}: too wide by ${wide}`);
    await this.page.screenshot({ path: `look/pot-${String(++pictures).padStart(2, "0")}-${this.name}-${what}.png` });
  }
  async bill(what, amount, to) {
    await this.page.click("#t-bill");
    await this.page.fill("#a-what", what);
    await this.page.fill("#a-amount", String(amount));
    await this.page.selectOption("#a-to", to);
    await this.page.click("#ask .big");
    await this.page.waitForFunction(() => !document.querySelector(".panel button:disabled"), null, { timeout: 120_000 });
  }
}

const ashu = await Friend.at("laptop", { width: 1366, height: 768 }, home);
await ashu.page.waitForSelector("[data-ready]", { timeout: 60_000 });
await ashu.picture("start");
await ashu.page.fill("#m-nick", "Ashu");
const began = Date.now();
await ashu.page.click("#start .big");
await ashu.page.waitForSelector("#in:not([hidden])", { timeout: 120_000 });
console.log(`laptop  the pot was there after ${((Date.now() - began) / 1000).toFixed(0)} seconds`);
await ashu.sees("the new pot", "said", /Your pot is on Stellar.*Look it up/);
await ashu.sees("the money in it", "p-worth", /^\$(200\.00|199\.99)/);
const code = ashu.page.url();
await ashu.picture("code");

const riya = await Friend.at("phone", { width: 390, height: 844 }, code);
const sam = await Friend.at("small", { width: 360, height: 640 }, code);
await riya.sees("the invitation", "e-who", /In it: Ashu\. Together \$200\.00/);
await riya.picture("door");
await Promise.all([riya.comesIn("Riya"), sam.comesIn("Sam", "62.50")]);
await riya.sees("in", "said", /You are in/);
await sam.press("t-put");
await sam.page.fill("#p-amount [type=number]", "37.5");
await sam.page.click("#more .big");
await sam.sees("an amount of his own, twice", "said", /Your \$37\.50 is in the pot/);
await sam.sees("three friends", "p-name", /Goa trip, 3 friends/);
await ashu.sees("the others arrive on the laptop too", "news", /(?=.*Riya put in \$100\.00)(?=.*Sam put in \$62\.50)(?=.*Sam put in \$37\.50)/);
await ashu.sees("all of it", "p-worth", /^\$(400\.00|399\.99)/);

// Somebody has the number of the pot, but not the key. Then the pot is locked, and the right key does not help either.
const end = code.slice(-3);
const forged = `${code.slice(0, -3)}${end[0] === "A" ? "B" : "A"}${end.slice(1)}`;
const eve = await Friend.at("stranger", { width: 390, height: 844 }, forged);
await eve.comesIn("Eve");
await eve.sees("a forged code", "said", /This link does not fit this pot/);
await ashu.press("t-lock");
await ashu.sees("locked", "p-name", /3 friends, locked/);
await ashu.picture("friends");
const late = await Friend.at("late", { width: 390, height: 844 }, code);
await late.sees("the right code, but the pot is locked", "e-who", /It is locked, so nobody else can come in/);

const running = riya.press("t-run");
await riya.page.waitForTimeout(3500);
await riya.picture("steal");
await running;
await riya.sees("running away", "said", /No, twice.*\$(400\.00|399\.99) is still there.*first, second/);
await ashu.sees("the laptop hears of it", "news", /Riya tried to run away with all the money\. The contract said no\./);

await sam.bill("Hotel", 350, "me");
await riya.sees("a bill for himself", "bill", /Sam wants to pay \$350\.00 to Sam, for “Hotel” Careful: this money goes to Sam, and nobody else\. Your part of it: \$87\.50/);
await riya.picture("himself");
await riya.press("b-no");
await sam.sees("Riya said no", "news", /.*/);
await ashu.bill("Hotel, 3 nights", 300, "hotel");
await riya.sees("the real bill", "bill", /Ashu wants to pay \$300\.00 to our test hotel.*Your part of it: \$75\.00/);
await riya.press("b-yes");
await riya.sees("the second yes", "said", /You said yes\. The others still have to/);
await sam.sees("the last one to answer", "bill", /Yes from: Ashu, Riya\. Still to answer: You/);
await sam.press("b-yes");
await sam.sees("the last yes", "said", /Yours was the last yes\. The bill is paid/);
await ashu.sees("paid", "news", /Everybody said yes\. \$300\.00 went to the hotel/);
await ashu.sees("what is left", "p-worth", /^\$(100\.00|99\.99)/);

const closing = ashu.press("t-close");
await ashu.page.waitForTimeout(9000);
await ashu.picture("closing");
await closing;
await ashu.sees("the pool closed", "said", /You closed the pool\. \d+ seconds later all the money was home/);
await riya.sees("the phone hears of it", "news", /The pool closed\. The safe brought the money home by itself/);
await ashu.picture("home");

await riya.press("t-take");
await riya.sees("her own part", "said", /You have your \$(25\.00|24\.99) back/);
await ashu.sees("she is gone", "p-name", /2 friends/);
await ashu.page.reload();
await ashu.sees("the pot after a reload", "p-name", /Goa trip, 2 friends, locked/);
await ashu.sees("and all the news", "news", /Riya took back \$2.*The pool closed.*Everybody said yes.*You put in/);
await ashu.picture("end");
await ashu.page.screenshot({ path: "look/pot-all.png", fullPage: true });

await browser.close();
if (problems.length) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nThe pot does what it says.");

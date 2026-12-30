// Plays through the page of the experiment, safe.html, in a real browser, against the contracts on testnet, and says what it saw.
// The workflow "demo page works" runs it. On your own computer: npm install --no-save playwright, npm start in
// another window, and then CHANNEL=chrome npm run look.
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";

const address = `${process.env.PAGE ?? "http://localhost:8080/"}safe.html`;
mkdirSync("look", { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
const problems = [];
let pictures = 0;

const record = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url)));

async function visit(name, viewport, only) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on("pageerror", (error) => problems.push(`${name}: ${error}`));
  await page.goto(address);
  const picture = () => page.screenshot({ path: `look/${name}-${++pictures}.png` });
  const text = (id) => page.locator(`#${id}`).innerText();
  const settled = () => page.waitForFunction(() => !document.querySelector("button:disabled"), null, { timeout: 120_000 });
  const press = async (id) => {
    await page.click(`#${id}`);
    await settled();
  };
  const choose = (key) => page.locator("#places input[type=radio]").nth(["steady", "better", "sunny", "worthless", "freeHands"].indexOf(key)).check();
  const expect = (what, seen, wanted) => {
    console.log(`${name}  ${what}: ${seen}`);
    if (!wanted.test(seen)) problems.push(`${name}: ${what}: expected ${wanted}, saw "${seen}"`);
  };

  const ready = () => page.waitForFunction(() => /ledger/.test(document.getElementById("read").innerText), null, { timeout: 60_000 });
  const radios = page.locator("#places input[type=radio]");
  const mine = async () => `${await text("whose")}: ${await text("worth")}. ${await text("earn")}`;
  const saver = /Your savings: \$(1,000|999\.99).*a year at today's rate.*take out all of it today/;

  await ready();
  expect("the safe", `${await text("worth")} ${await text("split")}. ${await text("earn")}`.replace(/\s+/g, " "), /\$\d.*would earn about \$\d+ a year at today's rate/);
  expect("the helper is on watch, so nothing is said about it", `"${await text("helper")}"`, /^""$/);
  expect("what happened so far", String(await page.locator("#story li a").count()), /^3$/);
  await picture();
  // The show, in the order that a visitor sees it. The money is really in Sunny when Sunny really closes.
  const scene = async (what, mood, story, button) => {
    await settled();
    expect(what, `${await text("d-mood")}. ${await text("d-earns")} ${(await page.locator("#d-steps li").allInnerTexts()).slice(-4).join(" ")}`.replace(/\s+/g, " "), new RegExp(`${mood.source}.*${story.source}`));
    expect("the next button", await text("d-go"), button);
    await picture();
  };
  const sum = async () => Number((await text("d-count")).replace(/[$,]/g, ""));
  await page.click("#d-go");
  await scene("asleep", /Your money is asleep\. .*\$0\.00 a year/, /in a pool that has closed\. Look it up/, /^Wake it up$/);
  expect("the money stands still", String(await sum()), /^1000$/);
  await page.click("#d-go");
  await scene("three robots", /Your money is working\. The safe earns \d\.\d\d% a year/, /Gullible brought Trust Me\. The safe said no at question 5.*Careful brought Sunny.*Look it up.*Your turn/, /^Now close the pool$/);
  const [before] = [await sum(), await page.waitForTimeout(2500)];
  expect("the money grows", String((await sum()) > before), /^true$/);
  await page.click("#d-go");
  await page.waitForFunction(() => /home/.test(document.getElementById("d-mood").innerText), null, { timeout: 60_000 });
  expect("it saved itself", await text("d-earns"), /All of it, after \d+ seconds/);
  await scene("working again", /Your money saved itself/, /You closed Sunny.*Careful rang the bell.*fetched everything home.*(works again|stays at home)/, /^Play it again$/);
  expect("nothing is missing", String((await sum()) >= 1000), /^true$/);
  await page.fill("#d-address", "hello");
  await page.click("#d-send");
  expect("a wrong wallet", await text("d-earns"), /not a wallet address/);
  await page.fill("#d-address", record.people.anna);
  await page.click("#d-send");
  await settled();
  expect("sent to a wallet", `${await text("d-mood")}. ${await text("d-earns")}`, /It is in your wallet\. \$1,000\.00 of play money, sent to G/);
  expect("too wide by", String(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)), /^0$/);
  if (only === "show") return page.close();

  await page.click("#tab-steal");
  await page.waitForTimeout(1200);
  for (const [key, wanted] of [["steady", /Six good/], ["better", /Six good/], ["sunny", /Six good/], ["worthless", /question 2/], ["freeHands", /question 5/]]) {
    await choose(key);
    await press("ask");
    expect(`asking ${key}`, await text("verdict"), wanted);
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect("too wide by", String(wide), /^0$/);

  // Somebody picks another pool while a call is on its way.
  await choose("worthless");
  await page.click("#carry");
  await page.waitForTimeout(300);
  const locked = (await radios.nth(4).isDisabled()) && (await page.locator("#places input[type=text]").isDisabled());
  await radios.nth(4).check({ force: true, timeout: 1500 }).catch(() => {});
  await settled();
  const stillChosen = await radios.nth(3).isChecked();
  const line = await page.locator("#log li").first().innerText();
  expect("switching pool during a call", `choices locked: ${locked}, Free Money still chosen: ${stillChosen}. ${line}`, /locked: true, Free Money still chosen: true\. Free Money: The safe says no\. Its prices/);
  // The same call by hand: the money is dragged out of the safe and dropped on the thief's stall.
  await page.waitForTimeout(2500);
  await page.locator("#stage").scrollIntoViewIfNeeded();
  const box = await page.locator("#stage").boundingBox();
  const spot = (x, y) => [box.x + (x / 760) * box.width, box.y + ((y + 62) / 482) * box.height];
  await page.mouse.move(...spot(319, 212));
  await page.mouse.down();
  await page.mouse.move(...spot(90, 230), { steps: 12 });
  await page.mouse.up();
  await settled();
  expect("dragging the money to the thief", `${await text("verdict")} Tries: ${await text("tries")}. Stolen: ${await text("stolen")}, ${await text("tricks")}`, /The safe says no.*Tries: 2\. Stolen: \$0\.00, stopped 2 times/);
  await choose("sunny");
  await press("ring");
  expect("ringing for no reason", await text("verdict"), /All is well/);
  await press("note");
  expect("reading a meter", await text("verdict"), /Read the meter of Sunny/);
  await picture();

  if (await page.locator("#movein").isVisible()) {
    await press("movein");
    expect("moving in from the closed pool", await text("mine"), /One signature took/);
    expect("my money", await mine(), saver);
    await picture();
    // The visitor's $1,000 came home. The first call lends most of it out, and the second has nothing left to move.
    await press("carry");
    expect("sending the savings to Sunny", await text("verdict"), /The safe moved \$\d|already holds all/);
    await press("carry");
    expect("sending them again", await text("verdict"), /Nothing moved: (Sunny already holds all it may hold for now|what is left to move is too little)/);
    await press("leave");
    expect("leaving", await text("mine"), /got \$1,000\.\d/);
  }
  await press("join");
  expect("putting in fresh money", await mine(), saver);
  await page.reload();
  await ready();
  const back = `${await text("whose")}. Take everything out: ${await page.locator("#leave").isVisible()}. Put in: ${await page.locator("#join").isVisible()}. ${await text("mine")}`;
  expect("reloading after putting in $1,000", back, /Your savings\. Take everything out: true\. Put in: false\. Welcome back/);
  await picture();
  await press("leave");
  expect("leaving after the reload", await text("mine"), /got \$/);
  // The visit was short, and the savings of the others go on earning: four fifths are still lent out.
  const dollars = async (id) => Number((await text(id)).replace(/[$,]/g, ""));
  const part = (100 * (await dollars("lent"))) / (await dollars("all"));
  expect("lent out after the visit", `${part.toFixed(1)}%`, /^([67]\d|80)\./); // less, if others put money in at the same time
  await page.screenshot({ path: `look/${name}-all.png`, fullPage: true });
  await page.close();
}

await visit("desk", { width: 1280, height: 720 });
await visit("phone", { width: 390, height: 844 });
await visit("small", { width: 360, height: 640 }, "show");
await browser.close();
if (problems.length) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nThe page does what it says.");

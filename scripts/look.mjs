// Plays through the demo page in a real browser, against the contracts on testnet, and says what it saw.
// The workflow "demo page works" runs it. On your own computer: npm install --no-save playwright, npm start in
// another window, and then CHANNEL=chrome npm run look.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const address = process.env.PAGE ?? "http://localhost:8080/";
mkdirSync("look", { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
const problems = [];
let pictures = 0;

async function visit(name, viewport) {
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
  const choose = (key) => page.locator("#places input[type=radio]").nth(["steady", "better", "worthless", "freeHands"].indexOf(key)).check();
  const expect = (what, seen, wanted) => {
    console.log(`${name}  ${what}: ${seen}`);
    if (!wanted.test(seen)) problems.push(`${name}: ${what}: expected ${wanted}, saw "${seen}"`);
  };

  await page.waitForFunction(() => /ledger/.test(document.getElementById("read").innerText), null, { timeout: 60_000 });
  expect("the safe", `${await text("worth")} ${await text("split")}`.replace(/\s+/g, " "), /\$\d/);
  await picture();
  for (const [key, wanted] of [["steady", /Six good/], ["better", /Six good/], ["worthless", /question 2/], ["freeHands", /question 5/]]) {
    await choose(key);
    await press("ask");
    expect(`asking ${key}`, await text("verdict"), wanted);
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect("too wide by", String(wide), /^0$/);
  await picture();
  if (name === "phone") return page.close();

  await press("carry");
  expect("sending the savings to a thief", await text("verdict"), /says no/);
  await choose("better");
  await press("ring");
  expect("ringing for no reason", await text("verdict"), /All is well/);
  await press("note");
  expect("reading a meter", await text("verdict"), /Read the meter/);
  await picture();
  const mine = async () => `${await text("whose")}: ${await text("worth")}. ${await text("earn")}`;
  const saver = /Your savings: \$(1,000|999\.99).*a year at today's rate.*take out all of it today/;
  if (await page.locator("#movein").isVisible()) {
    await press("movein");
    expect("moving in from the closed pool", await text("mine"), /One signature took/);
    expect("my money", await mine(), saver);
    expect("the helper", await text("helper"), /A helper last looked \d+ (second|minute)/);
    await picture();
    await page.waitForTimeout(12_000);
    await press("leave");
    expect("leaving", await text("mine"), /got \$1,000\.\d/);
    await picture();
  }
  await press("join");
  expect("putting in fresh money", await mine(), saver);
  await press("leave");
  expect("leaving again", await text("mine"), /got \$/);
  await page.screenshot({ path: `look/${name}-all.png`, fullPage: true });
  await page.close();
}

await visit("desk", { width: 1280, height: 720 });
await visit("phone", { width: 390, height: 844 });
await browser.close();
if (problems.length) {
  console.error(`\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("\nThe page does what it says.");

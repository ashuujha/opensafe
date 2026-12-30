// Opens the page about real pools in a real browser, against Stellar's main network, and says what it saw.
// The workflow "live on testnet" runs it after the game. PAGE is the folder that both pages are in.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const address = `${process.env.PAGE ?? "http://localhost:8080/"}check.html`;
mkdirSync("look", { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
const problems = [];

async function visit(name, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1.5 });
  page.on("pageerror", (error) => problems.push(`${name}: ${error}`));
  const text = (selector) => page.locator(selector).innerText().then((all) => all.replace(/\s+/g, " "));
  const expect = (what, seen, wanted) => {
    console.log(`${name}  ${what}: ${seen.slice(0, 260)}`);
    if (!wanted.test(seen)) problems.push(`${name}: ${what}: expected ${wanted}, saw "${seen}"`);
  };
  const settled = () => page.waitForFunction(() => !document.querySelector("button:disabled"), null, { timeout: 60_000 });
  const lookUp = async (what) => {
    await page.fill("#address", what);
    await page.click("#look");
    await settled();
    return text("#answer");
  };
  const began = Date.now();
  await page.goto(address);
  await page.waitForSelector("#list details", { timeout: 60_000 });
  console.log(`${name}  the pools were there after ${((Date.now() - began) / 1000).toFixed(1)} s`);
  expect("the pools", await text("#read"), /\d+ of 11 pass all six questions\. Read from ledger [\d,]{10,}/);
  expect("the best one", await text("#list details:first-child summary"), /Fixed v2\.1 open \$[\d.]+ million in USDC, earning [\d.]+% a year/);
  await page.click("#example");
  await settled();
  expect("an example", await text("#answer"), /Your money is asleep 2,000 USDC in Fixed V2 .*earn [\d.]+% today\. That is \$\d+\.\d\d more in a year/);
  await page.screenshot({ path: `look/check-${name}-1.png` });
  await page.locator("#list details", { hasText: "YieldBlox" }).first().locator("summary").click();
  await page.screenshot({ path: `look/check-${name}-2.png`, fullPage: true });
  expect("a pool's address", await lookUp("CAE7QVOMBLZ53CDRGK3UNRRHG5EZ5NQA7HHTFASEMYBWHG6MDFZTYHXC"), /It does not pass Orbit: \d of 6/);
  // A contract that lends in Fixed v2.1. No person's address belongs in a test.
  expect("a contract's savings", await lookUp("CCSPXH3TNN72F5V6N44XT3BMGH6ZO7REUEJOFLFH6AGES2HGCGESW7YF"), /Your money is awake [\d,]+(\.\d\d)? USDC in Fixed v2\.1|Nothing in Blend here/);
  expect("nonsense", await lookUp("hello"), /not a Stellar address/);
  expect("a secret key", await lookUp(`S${"A".repeat(55)}`), /Stop: that is a secret key/);
  expect("and it is gone from the field", `"${await page.inputValue("#address")}"`, /^""$/);
  expect("too wide by", String(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)), /^0$/);
  await page.close();
}

await visit("desk", { width: 1280, height: 800 });
await visit("phone", { width: 390, height: 844 });
await browser.close();
for (const problem of problems) console.log(problem);
console.log(problems.length ? `\n${problems.length} things are not as they should be.` : "\nThe page about real pools does what it says.");
process.exit(problems.length ? 1 : 0);

// Takes sharp pictures of the live pages for the pitch film, and writes down every number that it shows, with the time.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const SITE = "https://ashuujha.github.io/opensafe/";
const HOME = `${SITE}check.html`;
mkdirSync("film/stills", { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2.25, timezoneId: "Asia/Kolkata" });
const shot = (name, options = {}) => page.screenshot({ path: `film/stills/${name}.jpg`, type: "jpeg", quality: 93, ...options });
const text = async (selector) => (await page.locator(selector).first().innerText()).replace(/\s+/g, " ").trim();
const settled = () => page.waitForFunction(() => !document.querySelector("button:disabled"), null, { timeout: 60_000 });
const boxes = {};
const where = async (name, selector, nth = 0) => (boxes[name] = await page.locator(selector).nth(nth).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y + scrollY, r.width, r.height]; }));

await page.goto(HOME);
await page.waitForSelector("#list details", { timeout: 60_000 });
await page.waitForTimeout(700);
await shot("home");
await where("address", "#address"); await where("look", "#look"); await where("example", "#example");
const numbers = { read: new Date().toISOString(), headline: await text("#count"), never: await text("#nevercount"), pools: [] };
for (const row of await page.locator("#list summary").all()) numbers.pools.push((await row.innerText()).replace(/\s+/g, " "));
await page.click("#example"); await settled();
await page.addStyleTag({ content: "html{scroll-behavior:auto!important}:focus-visible{outline:0!important}" });
numbers.example = await text("#answer");
await page.waitForTimeout(500);
await shot("result", { fullPage: true });
await where("card", "#answer .slipcard"); await where("blend", "#answer .button"); await where("pools", "#pools"); await where("list", "#list"); await where("count", "#count");
for (let i = 0; i < 7; i++) await where(`pool${i}`, "#list details", i);
await where("alerts", "#alerts"); await where("telegram", "#telegram a"); await where("news", "#news");
boxes.lines = await page.evaluate(() => {
  const text = [...document.querySelectorAll("#answer .slipcard p")];
  const find = (from, to) => {
    for (const p of text) {
      const node = p.firstChild, at = node?.data?.indexOf(from) ?? -1;
      if (at < 0) continue;
      const range = document.createRange(); range.setStart(node, at); range.setEnd(node, node.data.indexOf(to, at) + to.length);
      const rows = [...range.getClientRects()]; console.log(rows.length);
      return [rows[0].x, rows[0].y + scrollY, rows[0].width, rows[0].height];
    }
  };
  return [find("Your savings earn", "a year today"), find("the same coins earn", "today")];
});
await page.goto(`${SITE}safe.html`);
await page.waitForFunction(() => /ledger/.test(document.getElementById("read").innerText), null, { timeout: 60_000 });
await page.waitForTimeout(800);
await shot("safe");
for (const width of [360, 390]) {
  const phone = await browser.newPage({ viewport: { width, height: 800 }, deviceScaleFactor: 2, timezoneId: "Asia/Kolkata" });
  await phone.goto(HOME); await phone.waitForSelector("#list details"); await phone.click("#example"); await phone.waitForSelector(".slipcard .button"); await phone.waitForTimeout(500);
  await phone.screenshot({ path: `film/stills/phone-${width}.jpg`, type: "jpeg", quality: 80, fullPage: true });
  await phone.goto(`${SITE}safe.html`); await phone.waitForFunction(() => /ledger/.test(document.getElementById("read").innerText)); await phone.waitForTimeout(500);
  await phone.screenshot({ path: `film/stills/phone-safe-${width}.jpg`, type: "jpeg", quality: 80, fullPage: true });
}
writeFileSync("film/numbers.json", `${JSON.stringify({ ...numbers, boxes }, null, 1)}\n`);
console.log(JSON.stringify(numbers, null, 1));
await browser.close();

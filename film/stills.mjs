// Takes sharp pictures of the live pages for the pitch film, and writes down every number that it shows, with the time.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const HOME = "https://ashuujha.github.io/opensafe/";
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
await page.goto(`${HOME}safe.html`);
await page.waitForFunction(() => /ledger/.test(document.getElementById("read").innerText), null, { timeout: 60_000 });
await page.waitForTimeout(800);
await shot("safe");
writeFileSync("film/numbers.json", `${JSON.stringify({ ...numbers, boxes }, null, 1)}\n`);
console.log(JSON.stringify(numbers, null, 1));
await browser.close();

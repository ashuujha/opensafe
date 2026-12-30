// Opens the savings check, check.html, in a real browser, against Stellar's main network, does what a saver would do there, and says
// what it saw. The workflow "live on testnet" runs it. PAGE is the folder that the pages are in.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const start = process.env.PAGE ?? "http://localhost:8080/";
const home = `${start}check.html`;
mkdirSync("look", { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHANNEL });
const problems = [];

// Contracts that save in Blend. No person's address belongs in a test.
const ASLEEP = "CDB2WMKQQNVZMEBY7Q7GZ5C7E7IAFSNMZ7GGVD6WKTCEWK7XOIAVZSAP";
const AWAKE = "CCSPXH3TNN72F5V6N44XT3BMGH6ZO7REUEJOFLFH6AGES2HGCGESW7YF";
const NOTHING = "GCRUSZD7TXMBJSNOLKOMDCWXYSS46BNUH2OXGZXKTVWYNWBB2XI7XXTT"; // nobody's: a fresh one, and its key was never kept
const ORBIT = "CAE7QVOMBLZ53CDRGK3UNRRHG5EZ5NQA7HHTFASEMYBWHG6MDFZTYHXC";

const NEVER_OPENED = "CBNR7PYFY775UG7W37B4OJG2OBBUKLFW6VIBHFDKKLR2HECPRMRZMDK3";
const brief = (id) => `${id.slice(0, 4)}…${id.slice(-4)}`;

const amount = (text) => Number(text.replaceAll(",", ""));

/** Rate times amount has to be the dollars that stand next to it. */
function sums(text) {
  const saved = amount(text.match(/([\d,.]+) USDC in /)[1]);
  const wrong = [];
  for (const [, less, rate, dollars] of text.matchAll(/earn (less than )?([\d.]+)% (?:a year )?today\. That is (?:less than )?\$([\d,.]+) in a year/g)) {
    if (Math.abs((saved * Number(rate)) / 100 - amount(dollars)) > 0.006 + saved * 1e-9) wrong.push(`${saved} x ${less ?? ""}${rate}% is not ${dollars}`);
  }
  return wrong.join("; ") || "right";
}

async function visit(width, height) {
  const name = String(width);
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
  page.on("pageerror", (error) => problems.push(`${name}: ${error}`));
  const text = (selector) => page.locator(selector).innerText().then((all) => all.replace(/\s+/g, " ").trim());
  const expect = (what, seen, wanted) => {
    console.log(`${name}  ${what}: ${seen.slice(0, 420)}`);
    if (!wanted.test(seen)) problems.push(`${name}: ${what}: expected ${wanted}, saw "${seen}"`);
  };
  const settled = () => page.waitForFunction(() => !document.querySelector("button:disabled"), null, { timeout: 60_000 });
  const fits = async (when) =>
    expect(`too wide by, ${when}`, String(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)), /^0$/);
  const helped = () => page.locator("#helped").isVisible().then(String);
  const lookUp = async (what) => {
    await page.fill("#address", what);
    await page.press("#address", "Enter");
    await settled();
    if (await page.inputValue("#address")) problems.push(`${name}: the box is not empty after a look at ${brief(what)}`);
    return text("#answer");
  };
  const ready = () => page.waitForSelector("#list details", { timeout: 60_000 });

  // The first thing on the screen
  const began = Date.now();
  await page.goto(home);
  const boxes = await Promise.all(["#address", "#example"].map((id) => page.locator(id).boundingBox()));
  expect("the address box and the example are on the first screen", String(boxes.every(({ y, height: h }) => y + h < height)), /^true$/);
  await ready();
  console.log(`${name}  the pools were there after ${((Date.now() - began) / 1000).toFixed(1)} s`);
  await page.screenshot({ path: `look/home-${name}-first.png` });

  // The headline says what the lists say
  const headline = await text("#count");
  const [open, never] = [await page.locator("#list details").count(), await page.locator("#neverlist details").count()];
  const good = await page.locator('#list [aria-label="6 of 6 answers are good"]').count();
  expect("the headline", headline, new RegExp(`^${open} pools? ha(ve|s) opened, ${good} pass(es)? today$`));
  expect("the rest", await text("#nevercount"), new RegExp(`^${never} pools? never opened$`));
  expect("no pool that never opened is in the first list", String(await page.locator("#list details", { hasText: "never opened" }).count()), /^0$/);
  expect("the best one", await text("#list details:first-child summary"), /^Fixed v2\.1 open \$[\d.]+ million in USDC, earning [\d.]+% a year$/);

  // An example, and the way to Blend's own app
  await page.click("#example");
  await settled();
  const example = await text("#answer");
  expect("the example", example, /The \$2,000 are made up.* Your money is asleep 2,000\.00 USDC in Fixed V2 .*earn (less than )?[\d.]+% a year today.* withdraw here and supply in Fixed v2\.1\. .*Open Blend's app Check the address bar .*OpenSafe never asks for a wallet or a key\./);
  expect("its sums", sums(example), /^right$/);
  expect("did it help", await helped(), /^true$/);
  await fits("with the example");
  await page.screenshot({ path: `look/home-${name}-example.png`, fullPage: true });
  const [blend] = await Promise.all([page.context().waitForEvent("page"), page.click("#answer .button")]);
  await blend.waitForLoadState("domcontentloaded");
  await blend.getByText("Connect Wallet").first().waitFor({ timeout: 60_000 }).catch(() => {});
  expect("Blend's own app", `${blend.url()} ${(await blend.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 160)}`, /^https:\/\/mainnet\.blend\.capital\/.*(Connect Wallet|Markets)/i);
  await blend.close();

  // Addresses
  expect("a wrong address", await lookUp("hello"), /not a Stellar address You wrote “hello”/);
  expect("no question after it", await helped(), /^false$/);
  expect("an empty box", await lookUp(""), /not a Stellar address An address begins with G or C/);
  expect("one letter wrong", await lookUp(`${NOTHING.slice(0, -1)}A`), /not a Stellar address/);
  expect("a secret key", await lookUp(`S${"A".repeat(55)}`), /Stop: that is a secret key/);
  expect("a secret key with a letter missing", await lookUp(`S${"A".repeat(54)}`), /Stop: that is a secret key/);
  expect("an address with nothing", await lookUp(NOTHING), /No savings found .*Blend's own pools only.*BLNT or Precept, do not show.*DeFindex/);
  const asleep = await lookUp(ASLEEP);
  expect("real savings in a closed pool", asleep, /^Address CDB2…ZSAP Your money is asleep [\d,]+\.\d\d USDC in Fixed V2 |No savings found/);
  if (/asleep/.test(asleep)) expect("their sums", sums(asleep), /^right$/);
  await fits("with a big sum");
  const awake = await lookUp(AWAKE);
  expect("real savings in the open pool", awake, /^Address CCSP…W7YF Your money is awake [\d,]+\.\d\d USDC in Fixed v2\.1 |No savings found/);
  if (/awake/.test(awake)) expect("their sums", sums(awake), /^right$/);
  expect("a pool's address", await lookUp(ORBIT), /This pool does not pass Orbit: \d of 6 answers are good/);
  expect("a pool that never opened", await lookUp(NEVER_OPENED), /^This pool never opened YieldBlox \(CBNR…MDK3\) .*it has no score\.$/);

  // Every pool
  await page.click("#nevercount");
  for (const pool of await page.locator(".pools .list details").all()) {
    await pool.locator("summary").click();
    const [head, more] = [await pool.locator(".who").innerText(), (await pool.locator(".more").innerText()).replace(/\s+/g, " ")];
    if (await pool.locator(".state", { hasText: "never opened" }).count()) {
      expect(`${head} opens, and has no score`, `${await pool.locator(".lamps, .questions").count()} ${more}`, /^0 Somebody made this pool, but it never opened\./);
      continue;
    }
    const lamps = await pool.locator("summary .lamps").getAttribute("aria-label");
    const goods = await pool.locator(".questions em", { hasText: "good" }).count();
    expect(`${head} opens, and its answers match its dots`, `${lamps.startsWith(`${goods} of 6`)} ${more.slice(0, 90)}`, /^true Who made the pool\?/);
  }
  await fits("with every pool open");
  await page.screenshot({ path: `look/home-${name}-pools.png`, fullPage: true });

  // Alerts
  const [channel] = await Promise.all([page.context().waitForEvent("page"), page.click("#telegram a")]);
  await channel.waitForLoadState("domcontentloaded");
  expect("the Telegram button", `${channel.url()} ${(await channel.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 160)}`, /^https:\/\/t\.me\/opensafealert .*OpenSafe pool alerts/i);
  await channel.close();
  expect("what the channel is for", await text("#telegramnote"), /all pools.*not about your own address/);
  expect("the news", await text("#news"), /./);

  // Every link leads somewhere
  const links = await page.evaluate(() => [...new Set([...document.querySelectorAll("a[href]")].filter((a) => a.checkVisibility()).map((a) => a.href))]);
  for (const href of links.filter((to) => !to.includes("#"))) {
    const answer = await page.request.get(href, { timeout: 60_000 }).catch((error) => ({ status: () => error.message }));
    const status = answer.status();
    // stellar.expert turns robots away, and GitHub sends whoever is not signed in to its sign-in page. Both are there.
    if (width === 360 || status !== 200) expect(`link ${href.slice(0, 90)}`, String(status), /stellar\.expert/.test(href) ? /^(200|403|429)$/ : /^200$/);
  }
  for (const id of ["pools", "alerts"]) {
    await page.click(`nav a[href="#${id}"]`);
    expect(`the menu goes to ${id}`, `${new URL(page.url()).hash} ${await page.locator(`#${id}`).isVisible()}`, new RegExp(`^#${id} true$`));
  }

  // To the pot and back, and the page again from the start
  await page.click('footer a[href="./"]');
  await page.waitForSelector("[data-ready]");
  expect("the pot", `${page.url() === start} ${await page.locator("h1").getAttribute("aria-label")} ${await text(".pitch")}`, /^true The pot nobody can run away with .*Play money only/);
  await fits("on the page of the pot");
  await page.goBack();
  await ready();
  expect("back again", await text("h1"), /^Is your money asleep\?$/);
  await page.reload();
  await ready();
  expect("after a reload", await text("#count"), /pools have opened/);
  await page.goto(`${start}#alerts`); // this page used to be the home page
  await page.waitForURL((to) => to.pathname.endsWith("check.html"), { timeout: 20_000 });
  expect("an old link still leads here", `${new URL(page.url()).hash} ${await text("h1")}`, /^#alerts Is your money asleep\?$/);
  await page.close();
}

await visit(360, 640);
await visit(390, 844);
await visit(1366, 768);
await browser.close();
for (const problem of problems) console.log(problem);
console.log(problems.length ? `\n${problems.length} things are not as they should be.` : "\nThe savings check does what it says.");
process.exit(problems.length ? 1 : 0);

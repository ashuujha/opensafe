// Opens the live page in an ordinary Chrome window and uses it with the system's own mouse and keyboard, while
// ffmpeg records the screen, from the first letter to the last click. The home page first, and the experiment for a few seconds at the end.
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const LIVE = "ashuujha.github.io/opensafe";
const context = await chromium.launchPersistentContext("/tmp/person-profile", {
  channel: "chrome", headless: false, viewport: null, chromiumSandbox: true,
  args: ["--window-position=0,0", "--window-size=1920,1080", "--start-maximized", "--force-device-scale-factor=1.25", "--no-first-run", "--test-type", "--disable-features=Translate,OptimizationHints"],
  ignoreDefaultArgs: ["--enable-automation"],
});
const page = context.pages()[0] ?? (await context.newPage());
process.on("uncaughtException", (error) => { console.log("FAILED", error.message.slice(0, 300)); process.exit(1); });
const pause = (s) => new Promise((done) => setTimeout(done, s * 1000));
const rand = (a, b) => a + Math.random() * (b - a);
const x = (...args) => execFileSync("xdotool", args.map(String));

// Where the page is on the screen: ask the page itself where it felt the mouse.
await page.goto("data:text/html,<body style='margin:0;height:100vh'>");
await page.evaluate(() => addEventListener("mousemove", (e) => (window.felt = [e.clientX, e.clientY])));
const feel = async (sx, sy) => {
  // The window may still be opening: move until the page feels it.
  for (let i = 0; i < 80; i++) {
    await page.evaluate(() => (window.felt = undefined));
    x("mousemove", sx + (i % 2 ? 3 : -3), sy); await pause(0.12); x("mousemove", sx, sy); await pause(0.3);
    const felt = await page.evaluate(() => window.felt);
    if (felt) return felt;
  }
  throw new Error("the page never felt the mouse");
};
const a = await feel(600, 500), b = await feel(1200, 900);
const scale = 600 / (b[0] - a[0]);
const origin = [600 - a[0] * scale, 500 - a[1] * scale];
console.log("scale", scale, "origin", origin);
const screen = (px, py) => [origin[0] + px * scale, origin[1] + py * scale];

let at = [980, 620];
x("mousemove", ...at);
/** A hand does not move in straight lines, starts and stops softly, and often lands a little off first. */
async function hand(tx, ty, { hurry = 1 } = {}) {
  const [x0, y0] = at;
  const far = Math.hypot(tx - x0, ty - y0);
  if (far < 2) return;
  const leg = (gx, gy, seconds) => {
    const [sx, sy] = at;
    const d = Math.hypot(gx - sx, gy - sy);
    const bend = rand(-0.13, 0.13) * d;
    const [nx, ny] = [-(gy - sy) / (d || 1), (gx - sx) / (d || 1)];
    const mid = [sx + (gx - sx) * rand(0.35, 0.6) + nx * bend, sy + (gy - sy) * rand(0.35, 0.6) + ny * bend];
    const steps = Math.max(4, Math.round(seconds * 90));
    const chain = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps, s = t * t * t * (t * (t * 6 - 15) + 10);
      const px = (1 - s) ** 2 * sx + 2 * s * (1 - s) * mid[0] + s * s * gx + rand(-0.5, 0.5);
      const py = (1 - s) ** 2 * sy + 2 * s * (1 - s) * mid[1] + s * s * gy + rand(-0.5, 0.5);
      chain.push("mousemove", Math.round(px), Math.round(py), "sleep", (seconds / steps).toFixed(4));
    }
    x(...chain);
    at = [gx, gy];
  };
  const seconds = (0.28 + 0.14 * Math.log2(1 + far / 60)) / hurry;
  if (far > 260 && Math.random() < 0.55) {
    const over = rand(6, 16);
    leg(tx + ((tx - x0) / far) * over + rand(-5, 5), ty + ((ty - y0) / far) * over + rand(-5, 5), seconds);
    await pause(rand(0.05, 0.12));
    leg(tx, ty, rand(0.14, 0.24));
  } else leg(tx, ty, seconds);
}
const boxOf = async (selector, nth = 0) => page.locator(selector).nth(nth).boundingBox();
async function over(selector, nth = 0, fx = rand(0.35, 0.65), fy = rand(0.4, 0.62)) {
  const box = await boxOf(selector, nth);
  await hand(...screen(box.x + box.width * fx, box.y + box.height * fy));
}
/** Waits until the page has stopped rolling. */
async function still() {
  for (let last = NaN, i = 0; i < 40; i++) { const y = await page.evaluate(() => scrollY); if (y === last) return; last = y; await pause(0.12); }
}
async function press(selector, nth, fx, fy) {
  await still();
  await over(selector, nth, fx, fy);
  await pause(rand(0.18, 0.4));
  x("mousedown", 1); await pause(rand(0.07, 0.12)); x("mouseup", 1);
}
/** Rolls the wheel until the element is where the eye wants it. */
async function wheelTo(selector, top = 90) {
  for (let i = 0; i < 60; i++) {
    const y = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top, selector);
    const end = await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
    const off = y - top;
    if (Math.abs(off) < 70 || (off > 0 && end) || (off < 0 && (await page.evaluate(() => scrollY)) < 2)) break;
    const notches = Math.min(4, Math.max(1, Math.round(Math.abs(off) / 130)));
    for (let n = 0; n < notches; n++) { x("click", off > 0 ? 5 : 4); await pause(rand(0.05, 0.1)); }
    await pause(rand(0.22, 0.45));
  }
  await pause(0.35);
}
const settled = () => page.waitForFunction(() => !document.querySelector("button:disabled"), null, { timeout: 120_000 });
const spot = async (sx, sy) => {
  const box = await boxOf("#stage");
  return screen(box.x + (sx / 760) * box.width, box.y + ((sy + 62) / 482) * box.height);
};
const marks = {};
let began;
const mark = (name) => { marks[name] = (Date.now() - began) / 1000; console.log(name, marks[name].toFixed(1)); };
const waits = [];
/** The network needs a few seconds for a real call. The hand rests meanwhile, and drifts a little. */
async function wait(job) {
  const from = (Date.now() - began) / 1000;
  let done = false;
  const until = job().finally(() => (done = true));
  while (!done) { await pause(rand(0.8, 1.6)); if (!done && Math.random() < 0.5) await hand(at[0] + rand(-26, 26), at[1] + rand(-18, 18)); }
  await until;
  waits.push([from, (Date.now() - began) / 1000]);
}

await page.goto("about:blank");
await pause(1);
const recorder = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "1", "-framerate", "30", "-video_size", "1920x1080", "-i", process.env.DISPLAY, "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "film/person.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
began = Date.now();
await pause(1.6);
mark("start");
// The address bar: click it, type the address, press Enter.
await hand(620, origin[1] - 24);
await pause(0.3); x("click", 1); await pause(0.4);
x("key", "ctrl+a");
for (const letter of LIVE) { x("type", "--delay", "0", letter); await pause(rand(0.045, 0.12)); }
await pause(0.3); x("key", "Return");
const ready = () => page.waitForFunction(() => /ledger/.test(document.getElementById("read")?.innerText ?? ""), null, { timeout: 90_000 });
await wait(ready); mark("open");
await pause(0.8);
await over("h1", 0, 0.25, 0.5); await pause(0.4); await over(".pitch", 0, 0.5, 0.5); await pause(0.5);
await over("#address", 0, 0.4, 0.5); await pause(0.7);

// An example, and the way to Blend's own app.
await press("#example"); mark("example"); await wait(settled); await pause(1.4);
await wheelTo("#form", 24); mark("result"); await pause(0.4);
const line = (n) => over("#answer .slipcard p", n, rand(0.4, 0.75), 0.6);
await line(2); await pause(1.5); await line(3); await pause(1.9); await line(4); await pause(0.9);
/** One look at the whole screen, to see later what went wrong. */
const picture = (name) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-video_size", "1920x1080", "-i", process.env.DISPLAY, "-frames:v", "1", `film/debug-${name}.png`]);
/** Opens a link that goes to another tab, looks at it, and comes back. */
async function visit(name, selector, seconds) {
  const [other] = await Promise.all([context.waitForEvent("page", { timeout: 20_000 }), press(selector)]);
  mark(name);
  await wait(async () => { await other.waitForLoadState(name === "blend" ? "load" : "domcontentloaded", { timeout: 12_000 }).catch(() => {}); await pause(1.6); });
  picture(name);
  await hand(origin[0] + 330 * scale, origin[1] - 24); mark(`${name} address`); await pause(seconds);
  await hand(960 + rand(-80, 80), 520); await pause(0.8);
  x("key", "ctrl+w"); mark(`${name} closed`); await pause(0.7);
  if (!other.isClosed()) { console.log(`${name} was still open`); await other.close(); }
  picture(`${name}-closed`);
}
await visit("blend", "#answer .button", 2.2);

// The pools.
await wheelTo("#pools", 20); mark("pools"); await over("#count", 0, 0.3, 0.5); await pause(1.6);
await press("#list summary", 0, 0.3, 0.5); await pause(0.5); await over("#list .questions li", 0, 0.5, 0.5); await pause(0.5); await over("#list .questions li", 4, 0.5, 0.5); await pause(1.2);
await press("#list summary", 0, 0.3, 0.5); await pause(0.4);
await press("#list summary", 2, 0.3, 0.5); await pause(0.4); await wheelTo("#list details:nth-child(3)", 60); await over("#list details:nth-child(3) .questions li", 1, 0.5, 0.5); await pause(1.1); await over("#list .loss", 0, 0.4, 0.5); await pause(1.3);
await press("#list summary", 2, 0.3, 0.5); await pause(0.3);
await wheelTo("#never", 520); await press("#nevercount", 0, 0.5, 0.5); await pause(1.3);

// The alerts.
await wheelTo("#alerts", 20); mark("alerts"); await pause(1.2);
await visit("telegram", "#telegram a", 1.6);

// The experiment, for a few seconds.
await wheelTo("footer", 700); await pause(0.4);
picture("footer");
const there = () => page.waitForURL(/safe\.html/, { timeout: 6000 }).then(() => true, () => false);
await press('footer a[href="safe.html"]');
if (!(await there())) {
  picture("missed");
  console.log("missed the link", JSON.stringify(await boxOf('footer a[href="safe.html"]')), at, await page.evaluate(() => [scrollY, innerWidth, innerHeight]));
  await press('footer a[href="safe.html"]', 0, 0.3, 0.5);
  if (!(await there())) { console.log("missed it again"); await page.goto(`https://${LIVE}/safe.html`); }
}
await wait(async () => { await page.waitForSelector("#stage"); await ready(); }); mark("experiment"); await pause(1.0);
await over(".pitch", 0, 0.4, 0.3); await pause(0.8);
await wheelTo("#stage", 40);
await hand(...(await spot(322, 214))); await pause(0.35); x("mousedown", 1); await pause(0.15);
await hand(...(await spot(230, 60)), { hurry: 0.8 }); await hand(...(await spot(92, 232)), { hurry: 0.7 }); await pause(0.35); x("mouseup", 1); mark("drop");
await wait(settled); mark("refused"); await pause(3.4);
await press("header .name"); await ready(); mark("home"); await pause(2.4); mark("end");
recorder.stdin.write("q");
await new Promise((done) => recorder.on("close", done));
writeFileSync("film/person.json", JSON.stringify({ marks, waits }, null, 1));
await context.close();

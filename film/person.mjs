// Opens the live page in an ordinary Chrome window and uses it with the system's own mouse and keyboard, while ffmpeg
// records the screen. The narrow window on the right is a second browser that knows nothing of the first: the friend's phone.
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const LIVE = "ashuujha.github.io/opensafe";
const picture = (name) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-video_size", "1920x1080", "-i", process.env.DISPLAY, "-frames:v", "1", `film/debug-${name}.png`]);
process.on("uncaughtException", (error) => { console.log("FAILED", error.message.slice(0, 400)); picture("failed"); process.exit(1); });
const pause = (s) => new Promise((done) => setTimeout(done, s * 1000));
const rand = (a, b) => a + Math.random() * (b - a);
const x = (...args) => execFileSync("xdotool", args.map(String));
const launch = (name, place, size, more = []) => chromium.launchPersistentContext(`/tmp/${name}-profile`, {
  channel: "chrome", headless: false, viewport: null, chromiumSandbox: true,
  args: [`--window-position=${place}`, `--window-size=${size}`, "--force-device-scale-factor=1.25", "--no-first-run", "--test-type", "--disable-features=Translate,OptimizationHints", ...more],
  ignoreDefaultArgs: ["--enable-automation"],
});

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

/** One of the two browser windows, and where its page is on the screen. */
class Window {
  constructor(page, spots) {
    this.page = page;
    this.spots = spots;
  }
  /** A new browser, with its one window exactly there. */
  static async at(name, [left, top, width, height], spots, more = []) {
    const context = await launch(name, `${left},${top}`, `${width},${height}`, more);
    await pause(2);
    const pages = context.pages();
    const page = pages.find((one) => one.url().startsWith("data:")) ?? pages[0];
    console.log(name, "windows", pages.map((one) => one.url().slice(0, 40)));
    for (const other of pages) if (other !== page) await other.close();
    const cdp = await context.newCDPSession(page);
    const { windowId } = await cdp.send("Browser.getWindowForTarget");
    await cdp.send("Browser.setWindowBounds", { windowId, bounds: { left: Math.round(left / 1.25), top: Math.round(top / 1.25), width: Math.round(width / 1.25), height: Math.round(height / 1.25) } });
    await page.bringToFront();
    await pause(1);
    console.log(name, JSON.stringify((await cdp.send("Browser.getWindowForTarget")).bounds));
    return new Window(page, spots);
  }
  /** Asks the page itself where it felt the mouse. */
  async find() {
    await this.page.goto("data:text/html,<body style='margin:0;height:100vh'>");
    await this.page.evaluate(() => addEventListener("mousemove", (e) => (window.felt = [e.clientX, e.clientY])));
    const feel = async ([sx, sy]) => {
      for (let i = 0; i < 80; i++) {
        await this.page.evaluate(() => (window.felt = undefined));
        x("mousemove", sx + (i % 2 ? 3 : -3), sy); await pause(0.12); x("mousemove", sx, sy); await pause(0.3);
        const felt = await this.page.evaluate(() => window.felt);
        if (felt) return felt;
      }
      throw new Error("the page never felt the mouse");
    };
    const [one, two] = this.spots, a = await feel(one), b = await feel(two);
    this.scale = (two[0] - one[0]) / (b[0] - a[0]);
    this.origin = [one[0] - a[0] * this.scale, one[1] - a[1] * this.scale];
    console.log("scale", this.scale, "origin", this.origin);
  }
  screen(px, py) { return [this.origin[0] + px * this.scale, this.origin[1] + py * this.scale]; }
  async still() { for (let last = NaN, i = 0; i < 40; i++) { const y = await this.page.evaluate(() => scrollY); if (y === last) return; last = y; await pause(0.15); } }
  async over(selector, nth = 0, fx = rand(0.35, 0.65), fy = rand(0.4, 0.62)) {
    const box = await this.page.locator(selector).nth(nth).boundingBox();
    await hand(...this.screen(box.x + box.width * fx, box.y + box.height * fy));
  }
  async press(selector, nth, fx, fy) {
    await this.still();
    const box = await this.page.locator(selector).nth(nth ?? 0).boundingBox();
    if (box.y < 6 || box.y + box.height > (await this.page.evaluate(() => innerHeight)) - 12) { await this.wheelTo(selector, 430); await this.still(); }
    await this.over(selector, nth, fx, fy); await pause(rand(0.18, 0.4));
    x("mousedown", 1); await pause(rand(0.07, 0.12)); x("mouseup", 1);
  }
  async type(selector, text) {
    await this.press(selector, 0, 0.3, 0.5); await pause(0.25); x("key", "ctrl+a");
    for (const letter of text) { x("type", "--delay", "0", letter); await pause(rand(0.05, 0.13)); }
  }
  /** Rolls the wheel, with the mouse over this window, until the element is where the eye wants it. */
  async wheelTo(selector, top = 90) {
    const [left, right] = [this.origin[0], this.origin[0] + (await this.page.evaluate(() => innerWidth)) * this.scale];
    if (at[0] < left + 20 || at[0] > right - 30) await hand((left + right) / 2 + rand(-60, 60), rand(430, 620)); // the wheel turns the window under the mouse
    for (let i = 0; i < 60; i++) {
      const [y, end, start] = await this.page.evaluate((s) => [document.querySelector(s).getBoundingClientRect().top, scrollY + innerHeight >= document.documentElement.scrollHeight - 2, scrollY < 2], selector);
      const off = y - top;
      if (Math.abs(off) < 70 || (off > 0 && end) || (off < 0 && start)) break;
      for (let n = 0; n < Math.min(4, Math.max(1, Math.round(Math.abs(off) / 130))); n++) { x("click", off > 0 ? 5 : 4); await pause(rand(0.05, 0.1)); }
      await pause(rand(0.22, 0.45));
    }
    await pause(0.35);
  }
  settled() { return this.page.waitForFunction(() => !document.querySelector(".panel button:disabled"), null, { timeout: 180_000 }); }
  says(id, text) { return this.page.waitForFunction(([i, t]) => new RegExp(t).test(document.getElementById(i).innerText), [id, text], { timeout: 120_000 }); }
}

const marks = {}, waits = [];
let began;
const now = () => (Date.now() - began) / 1000;
const mark = (name) => { marks[name] = now(); console.log(name, marks[name].toFixed(1)); };
/** The network needs a few seconds for a real call. The hand rests meanwhile, and drifts a little. */
async function wait(job) {
  const from = now();
  let done = false;
  const until = job().finally(() => (done = true));
  while (!done) { await pause(rand(0.8, 1.6)); if (!done && Math.random() < 0.5) await hand(at[0] + rand(-26, 26), at[1] + rand(-18, 18)); }
  await until;
  waits.push([from, now()]);
}

const laptop = await Window.at("ashu", [0, 0, 1390, 1080], [[300, 500], [1000, 900]]);
const phone = await Window.at("friend", [1392, 0, 528, 1080], [[1500, 500], [1800, 900]], ["--app=data:text/html,<title>A friend's phone</title>"]);
picture("windows");
await phone.find();
await laptop.find();
await phone.page.goto("data:text/html,<title>A friend's phone</title><body style='margin:0;background:%231a1110'>");
await laptop.page.goto("about:blank");
await pause(1);
const recorder = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "1", "-framerate", "30", "-video_size", "1920x1080", "-i", process.env.DISPLAY, "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "film/person.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
began = Date.now();
const read = new Date().toISOString();
await pause(1.2); mark("start");
await hand(520, laptop.origin[1] - 24); await pause(0.3); x("click", 1); await pause(0.4); x("key", "ctrl+a");
for (const letter of LIVE) { x("type", "--delay", "0", letter); await pause(rand(0.045, 0.11)); }
await pause(0.3); x("key", "Return");
await wait(() => laptop.page.waitForSelector("[data-ready]", { timeout: 90_000 })); mark("open");
await pause(1.2); await laptop.over("h1", 0, 0.4, 0.5); await pause(1.1);

await laptop.type("#m-nick", "Ashu"); await pause(0.3); mark("make");
await laptop.press("#start .big");
await wait(async () => { await laptop.page.waitForSelector("#in:not([hidden])", { timeout: 180_000 }); await laptop.settled(); }); mark("made"); await pause(0.6);
await laptop.over("#qr", 0, 0.5, 0.5); await pause(1.8);

// The friend scans the code. Here, the second browser opens the link that is in it.
mark("scan");
await phone.page.goto(laptop.page.url());
await wait(() => phone.says("e-title", "^Come into")); mark("door"); await pause(1.2);
await phone.wheelTo("#e-title", 40); await phone.type("#e-nick", "Riya"); await pause(0.3);
await phone.press("#e-go"); await pause(1); picture("coming");
await wait(() => phone.says("said", "You are in")); mark("in");
await wait(() => laptop.says("news", "Riya put in")); mark("both"); await pause(2.6);

await phone.wheelTo("#t-run", 520); await pause(0.4);
await phone.press("#t-run"); mark("run"); await pause(3.4); mark("first no");
await wait(() => phone.says("said", "No, twice")); mark("no"); await pause(2.6);
await wait(() => laptop.says("news", "Riya tried to run away")); mark("told"); await pause(1.2);
await laptop.wheelTo("#feed", 300); await laptop.over("#news li", 0, 0.4, 0.5); await pause(1.8);

await laptop.press("#t-bill"); await pause(0.6); await laptop.type("#a-amount", "200"); await pause(0.5);
if ((await laptop.page.inputValue("#a-amount")) !== "200") throw new Error("the amount is not 200");
await laptop.press("#ask .big"); mark("ask");
await wait(async () => { await laptop.settled(); await phone.says("bill", "wants to pay"); }); mark("bill");
await phone.wheelTo("#bill", 330); await phone.over("#b-text", 0, 0.5, 0.5); await pause(1.6);
await phone.press("#b-yes"); mark("yes");
await wait(() => phone.says("said", "last yes")); mark("paid"); await pause(3.2);

await laptop.wheelTo("#t-close", 560); await pause(0.3);
await laptop.press("#t-close"); mark("close");
await wait(() => laptop.says("said", "Closing Sunny")); mark("closing");
await laptop.says("said", "You closed the pool"); mark("home"); const home = await laptop.page.locator("#said").innerText(); await laptop.over("#said", 0, 0.4, 0.5); await pause(3.4);
await phone.wheelTo("#t-take", 480); await phone.press("#t-take"); mark("take");
await wait(() => phone.says("said", "You have your")); mark("back"); await pause(2.8);
await laptop.wheelTo("#limits", 40); mark("limits"); await pause(3.4); mark("end");
recorder.stdin.write("q");
await new Promise((done) => recorder.on("close", done));
writeFileSync("film/person.json", JSON.stringify({ read, marks, waits, said: { home, take: await phone.page.locator("#said").innerText() } }, null, 1));
process.exit(0);

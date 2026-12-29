// Opens the live page in an ordinary Chrome window and uses it with the system's own mouse and keyboard, while
// ffmpeg records the screen. Recorded with the safe that is live since 30 December.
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
async function press(selector, nth, fx, fy) {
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
for (const letter of LIVE) { x("type", "--delay", "0", letter); await pause(rand(0.045, 0.13)); }
await pause(0.35); x("key", "Return");
await page.waitForFunction(() => /ledger/.test(document.getElementById("read")?.innerText ?? ""), null, { timeout: 90_000 });
mark("open");
await pause(1.2);
await over("#title", 0, 0.15, 0.5); await over("#title", 0, 0.8, 0.45); await pause(0.6);
// Pull the money, let go: it snaps back. Then drop it on the thief's stall.
await hand(...(await spot(322, 214))); await pause(0.4); x("mousedown", 1); await pause(0.15);
await hand(...(await spot(470, 40)), { hurry: 0.8 }); await hand(...(await spot(560, 20)), { hurry: 0.8 }); await pause(0.3); x("mouseup", 1); mark("snap"); await pause(1.3);
await hand(...(await spot(322, 214))); await pause(0.35); x("mousedown", 1); await pause(0.15);
await hand(...(await spot(230, 60)), { hurry: 0.8 }); await hand(...(await spot(92, 232)), { hurry: 0.7 }); await pause(0.35); x("mouseup", 1); mark("drop");
await wait(settled); mark("refused"); await pause(2.6);
await press("#places .place", 3, 0.6, 0.35); await pause(0.9);
await press("#ask"); mark("ask"); await settled(); await pause(2);
await wheelTo("#chosen", 120); mark("questions"); await pause(2.2);
await wheelTo("#saver", 40); mark("saver"); await pause(0.9);
// The slider.
{
  const box = await boxOf("#amount");
  const y = box.y + box.height / 2, thumb = box.x + 27 + ((1000 - 100) / 9900) * (box.width - 54);
  await hand(...screen(thumb, y)); await pause(0.3); x("mousedown", 1); await pause(0.12);
  await hand(...screen(box.x + box.width * 0.62, y + 3), { hurry: 0.45 }); await pause(0.4);
  await hand(...screen(box.x + box.width * 0.93, y - 2), { hurry: 0.45 }); await pause(0.7);
  await hand(...screen(box.x + box.width * 0.3, y), { hurry: 0.5 }); await pause(0.2); x("mouseup", 1); await pause(0.9);
}
await press("#movein"); mark("movein"); await wait(settled); mark("moved"); await pause(1.6);
await wheelTo("#top", 0); await pause(0.4);
await press("#places .place", 1, 0.6, 0.35); await pause(0.4);
await press("#carry"); mark("carry"); await wait(settled); mark("carried"); await pause(2.8);
await press("#ring"); await settled(); mark("rang"); await pause(2);
await wheelTo("#chosen", 120); await pause(1.2);
if (await page.locator("#log a").count()) {
  // The proof: the same call on a public explorer, which has nothing to do with this page.
  await wheelTo("#log a", 420); await pause(0.5);
  const [other] = await Promise.all([context.waitForEvent("page", { timeout: 15_000 }).catch(() => null), (async () => { const r = await page.evaluate(() => { const q = document.querySelector("#log a").getClientRects()[0]; return [q.left + q.width / 2, q.top + q.height / 2]; }); await hand(...screen(...r)); await pause(0.35); x("mousedown", 1); await pause(0.09); x("mouseup", 1); })()]);
  if (other) {
    mark("explorer");
    await wait(() => other.waitForLoadState("load", { timeout: 20_000 }).catch(() => {}).then(() => pause(3)));
    await hand(at[0] + 160, at[1] - 120); for (let i = 0; i < 4; i++) { x("click", 5); await pause(0.12); }
    await pause(3); mark("explored");
    x("key", "ctrl+w"); await pause(0.8);
  }
}
await wheelTo("#how", 30); mark("how"); await pause(1.2);
await press("#reelsteps button", 1); await pause(3.4); await press("#reelsteps button", 2); await pause(3.2); await press("#reelsteps button", 3); await pause(3.6);
await wheelTo(".holds", 20); await over(".cards li", 0); await pause(0.4); await over(".cards li", 1); await pause(0.4); await over(".cards li", 2); await pause(0.7);
await wheelTo("#passbook", 20); mark("passbook"); await pause(2.4);
await wheelTo("#saver", 40); await pause(0.4);
await press("#leave"); mark("leave"); await wait(settled); mark("left"); await pause(3);
await wheelTo("#top", 0); await pause(2.2); mark("end");
recorder.stdin.write("q");
await new Promise((done) => recorder.on("close", done));
writeFileSync("film/person.json", JSON.stringify({ marks, waits }, null, 1));
await context.close();

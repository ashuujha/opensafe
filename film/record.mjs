// Plays through the demo page in a full-screen browser while ffmpeg records the screen.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";

const context = await chromium.launchPersistentContext("/tmp/film-profile", {
  channel: "chrome",
  headless: false,
  viewport: null,
  args: ["--kiosk", "--window-position=0,0", "--window-size=1280,720", "--force-device-scale-factor=1.5", "--hide-scrollbars", "--no-first-run", "--disable-features=Translate"],
  ignoreDefaultArgs: ["--enable-automation"],
});
await context.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const dot = document.createElement("div");
    dot.id = "film-cursor";
    dot.style.cssText = "position:fixed;left:-60px;top:0;width:34px;height:34px;margin:-3px 0 0 -3px;z-index:99999;pointer-events:none;transition:transform .12s;transform-origin:3px 3px";
    dot.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M3 2l7 18 2.6-7.4L20 10z" fill="#1a1110" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.append(dot);
    addEventListener("mousemove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => (dot.style.transform = "scale(.8)"), true);
    addEventListener("mouseup", () => (dot.style.transform = ""), true);
  });
});
const page = context.pages()[0] ?? (await context.newPage());
await page.goto("http://localhost:8080/");
await page.waitForFunction(() => /ledger/.test(document.getElementById("read").innerText), null, { timeout: 60_000 });
await page.waitForTimeout(1500);
console.log(await page.evaluate(() => `${innerWidth}x${innerHeight} at ${devicePixelRatio}`));

const recorder = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0", "-framerate", "30", "-video_size", "1920x1080", "-i", process.env.DISPLAY, "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", "film/raw.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
await page.waitForTimeout(1500);
const began = Date.now();
const marks = {};
const mark = (name) => { marks[name] = (Date.now() - began) / 1000 + 1.5; console.log(name, marks[name].toFixed(1)); };
const hold = (seconds) => page.waitForTimeout(seconds * 1000);

let at = { x: 620, y: 600 };
async function glide(selector, nth = 0) {
  const box = await page.locator(selector).nth(nth).boundingBox();
  const to = { x: box.x + Math.min(box.width / 2, 120), y: box.y + box.height / 2 };
  const steps = 28;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, s = t * t * (3 - 2 * t);
    await page.mouse.move(at.x + (to.x - at.x) * s, at.y + (to.y - at.y) * s);
    await page.waitForTimeout(16);
  }
  at = to;
}
async function press(selector, nth = 0) { await glide(selector, nth); await hold(0.25); await page.mouse.down(); await hold(0.12); await page.mouse.up(); }
const settled = () => page.waitForFunction(() => !document.querySelector("button:disabled"), null, { timeout: 120_000 });
async function scrollTo(selector, offset = 24) {
  await page.evaluate(async ([selector, offset]) => {
    document.documentElement.style.scrollBehavior = "auto";
    const from = scrollY, to = document.querySelector(selector).getBoundingClientRect().top + scrollY - offset;
    const start = performance.now(), length = 900;
    await new Promise((done) => (function step(now) {
      const t = Math.min(1, (now - start) / length), s = t * t * (3 - 2 * t);
      scrollTo(0, from + (to - from) * s);
      t < 1 ? requestAnimationFrame(step) : done();
    })(start));
  }, [selector, offset]);
}
const choose = (index) => press("#places .place", index);
const shot = (name) => page.screenshot({ path: `film/${name}.png` });

const stagePoint = async (x, y) => {
  const box = await page.locator("#stage").boundingBox();
  return { x: box.x + (x / 760) * box.width, y: box.y + ((y + 62) / 482) * box.height };
};
async function glideTo(to, steps = 28) {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, s = t * t * (3 - 2 * t);
    await page.mouse.move(at.x + (to.x - at.x) * s, at.y + (to.y - at.y) * s);
    await page.waitForTimeout(16);
  }
  at = to;
}
const verdict = (pattern) => page.waitForFunction((p) => new RegExp(p).test(document.getElementById("verdict").innerText), pattern, { timeout: 120_000 });

await page.mouse.move(at.x, at.y);
mark("open"); await hold(1.5);
await glideTo({ x: 1100, y: 90 }, 40); await glideTo({ x: 300, y: 120 }, 50); await hold(0.5);
await glideTo(await stagePoint(319, 212)); await hold(0.4);
mark("grab"); await page.mouse.down(); await hold(0.2);
await glideTo(await stagePoint(430, 60), 40); await glideTo(await stagePoint(90, 230), 44); await hold(0.35);
await page.mouse.up(); mark("drop");
await page.waitForFunction(() => document.getElementById("s-signtext").textContent === "NO", null, { timeout: 120_000 }); mark("punch"); await verdict("says no"); mark("refused"); await settled(); await hold(3); await shot("refused");
await choose(3); mark("trust-me"); await hold(1.0); await press("#ask"); mark("ask-hands"); await settled(); mark("asked-hands"); await hold(2.5);
await scrollTo("#saver", 0); mark("saver"); await hold(1.2);
await page.evaluate(() => { const r = document.getElementById("amount"); let v = 1000; const t = setInterval(() => { v += 200; r.value = v; r.dispatchEvent(new Event("input")); if (v >= 8000) clearInterval(t); }, 45); });
await hold(3); mark("slid"); await shot("saver");
await page.evaluate(() => { const r = document.getElementById("amount"); r.value = 1000; r.dispatchEvent(new Event("input")); });
await hold(0.6);
await press("#movein"); mark("movein");
await page.waitForFunction(() => /one signature/.test(document.getElementById("mine").innerText), null, { timeout: 120_000 });
mark("signing"); await settled(); mark("moved"); await hold(4); await shot("joined");
await scrollTo("#stranger", 0); await hold(0.4); await choose(1); mark("better"); await hold(1.2);
await press("#ask"); mark("ask-better"); await settled(); mark("asked-better"); await hold(2);
await press("#carry"); mark("send-better"); await verdict("moved|Nothing"); mark("sent-better"); await settled(); await hold(4); await shot("sent");
await press("#ring"); mark("ring"); await settled(); mark("rang"); await hold(3);
await scrollTo("#how", 0); mark("how"); await hold(16.5);
await scrollTo("#passbook", 0); mark("passbook"); await hold(3); await shot("passbook");
await scrollTo("#top", 0); await hold(0.8); mark("back"); await hold(2.5); await shot("page");
await scrollTo("#saver", 0); await hold(0.6); await press("#leave"); mark("leave"); await settled(); mark("left"); await hold(3); await shot("left");
recorder.stdin.write("q");
await new Promise((done) => recorder.on("close", done));
writeFileSync("film/marks.json", JSON.stringify(marks, null, 1));
await context.close();

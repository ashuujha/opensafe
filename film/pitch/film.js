const T = await (await fetch("timeline.json")).json(), F = await (await fetch("numbers.json")).json(), M = await (await fetch("marks.json")).json();
const { start: S, dur: D, words: W, drop } = T;
const c = document.getElementById("c"), g = c.getContext("2d", { alpha: false });
const RED = "#ff5a36", INK = "#1a1110", SKY = "#a8dcf0", WHITE = "#fff", GOOD = "#6ee7a0";
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = (x) => 1 - (1 - cl(x)) ** 4, inn = (x) => cl(x) ** 3, io = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const back = (x) => { x = cl(x); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; };
const mix = (a, b, t) => a + (b - a) * t;
const CUT = (s) => `900 ${s}px Londrina`, SANS = (s, w = 600) => `${w} ${s}px Work`;
await Promise.all([CUT(50), SANS(50), SANS(50, 400)].map((f) => document.fonts.load(f)));

// ---- the numbers, as the live page showed them
const row = (name) => F.pools.find((text) => text.startsWith(name));
const inside = /\$[\d.]+ million/.exec(row("Fixed V2 "))[0];
const [, low, lowDollars, high, highDollars] = /earn (less than [\d.]+%) a year today\. That is (less than \$[\d.]+) in a year\..* earn ([\d.]+%) today\. That is (\$[\d.]+) in a year/.exec(F.example);
const [, open, good] = /^(\d+) pools have opened, (\d+) passes today$/.exec(F.headline);
const when = new Date(F.read);
const DAY = when.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const TIME = when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const SOURCE = `ashuujha.github.io/opensafe, ${DAY}, ${TIME} in India. Rates change.`;
window.shown = { inside, low, lowDollars, high, highDollars, open, good, SOURCE };

// ---- pictures
const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const [home, result, safe, logo] = await Promise.all(["stills/home.jpg", "stills/result.jpg", "stills/safe.jpg", "logo.svg"].map(img));
const cache = new Map();
async function frame(folder, count, seconds) {
  const n = cl(Math.round(seconds * 30), 0, count - 1), key = `${folder}/${String(n).padStart(4, "0")}.jpg`;
  if (!cache.has(key)) { if (cache.size > 24) cache.delete(cache.keys().next().value); cache.set(key, await img(key)); }
  return cache.get(key);
}
const OLD = { open: 97, point: 158, caught: 139 };

// ---- small tools
const fill = (color) => { g.fillStyle = color; g.fillRect(0, 0, 1920, 1080); };
function txt(s, x, y, font, color, o = {}) {
  const { align = "center", alpha = 1, rot = 0, scale = 1, blur = 0 } = o;
  if (alpha <= 0) return;
  g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot); g.scale(scale, scale);
  g.font = font; g.textAlign = align; g.textBaseline = "middle"; g.fillStyle = color; if (blur > 0.3) g.filter = `blur(${blur}px)`;
  g.fillText(s, 0, 0); g.restore();
}
const widthOf = (s, font) => { g.font = font; return g.measureText(s).width; };
/** Words of a line, each arriving when it is spoken. */
function spoken(id, t, x, y, font, color, o = {}) {
  const { from = 0, to = W[id].length, gap = 0.25, align = "center" } = o;
  const words = W[id].slice(from, to), size = Number(/(\d+)px/.exec(font)[1]);
  g.font = font; const widths = words.map(([w]) => g.measureText(w).width), space = size * gap;
  const all = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  let at = align === "center" ? x - all / 2 : x;
  words.forEach(([w, begin], i) => { const k = out((t - begin + 0.05) / 0.26); if (k > 0) txt(w, at, y + (1 - k) * size * 0.4, font, color, { align: "left", alpha: k }); at += widths[i] + space; });
}
function camera(zoom, rot, draw, cx = 960, cy = 540) { g.save(); g.translate(cx, cy); g.scale(zoom, zoom); g.rotate(rot); g.translate(-cx, -cy); draw(); g.restore(); }
const shake = (t, power) => (t < 0 ? [0, 0] : [Math.sin(t * 91) * power * Math.exp(-t * 8), Math.cos(t * 77) * power * Math.exp(-t * 8)]);
const source = (color = "rgba(26,17,16,.72)") => txt(SOURCE, 70, 1034, SANS(26), color, { align: "left" });
/** The spoken line on a black floor. */
function floor(id, t, size = 82) { const k = out((t - S[id] + 0.25) / 0.3); g.fillStyle = INK; g.fillRect(0, 1080 - 170 * k, 1920, 200); const wide = widthOf(W[id].map(([w]) => w).join(" "), CUT(size)); spoken(id, t, 960, 996, CUT(Math.floor(size * Math.min(1, 1740 / wide))), WHITE); }
const slam = (s, x, y, size, color, t, rot = 0) => { const k = out(t / 0.16); txt(s, x, y, CUT(size), color, { scale: mix(1.8, 1, k), alpha: cl(t / 0.05), rot }); };
function lamp(x, y, r, color) { g.fillStyle = INK; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = color; g.beginPath(); g.arc(x, y, r * 0.72, 0, 7); g.fill(); }
function note(x, y, s, rot = 0, paper = SKY) {
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.fillStyle = INK; g.beginPath(); g.moveTo(-38, -20); g.lineTo(36, -24); g.lineTo(40, 20); g.lineTo(-35, 24); g.fill();
  g.fillStyle = paper; g.beginPath(); g.moveTo(-33, -15); g.lineTo(31, -19); g.lineTo(34, 15); g.lineTo(-30, 19); g.fill();
  g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.restore();
}

/** The live page behind the window, with a camera that looks at a box of it. Boxes are [x, y, width, height] on a page 1,280 wide. */
const B = F.boxes, R = 2.25;
const view = (box, share = 0.8, dx = 0, dy = 0) => { const [x, y, w, h] = box; const z = Math.max(1.5, Math.min((1920 * share) / w, (1080 * share) / h)); return [cl(x + w / 2 + dx / z, 960 / z, 1280 - 960 / z), Math.max(540 / z, y + h / 2 + dy / z), z]; };
function page(pic, from, to, k) {
  const e = io(k), z = Math.exp(mix(Math.log(from[2]), Math.log(to[2]), e)), X = mix(from[0], to[0], e), Y = mix(from[1], to[1], e);
  fill(SKY); g.save(); g.translate(960, 540); g.scale(z, z); g.translate(-X, -Y); g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, 0, pic.width / R, pic.height / R);
  const at = (x, y) => [960 + (x - X) * z, 540 + (y - Y) * z, z]; g.restore(); return at;
}
/** A marker under words of the page. */
function mark(at, [x, y, w, h], k, color = WHITE) { const [X, Y, z] = at(x, y); g.save(); g.fillStyle = color; g.fillRect(X, Y + h * z * 1.0, w * z * io(k), 9); g.restore(); }
/** An arrow that points at something from the right. */
function pointer(x, y, t, s = 1, color = INK) { const k = back(t / 0.3), wob = Math.sin(t * 7) * 9; g.save(); g.translate(x + wob + (1 - k) * 300, y); g.scale(s, s); g.fillStyle = color; g.beginPath(); g.moveTo(0, 0); g.lineTo(95, -68); g.lineTo(88, -26); g.lineTo(230, -30); g.lineTo(226, 30); g.lineTo(88, 26); g.lineTo(95, 68); g.fill(); g.restore(); }
/** A piece of the screen recording. */
const film = async (from, seconds, zoom = 1, cx = 960, cy = 540) => { const i = await frame("rec", M.frames, seconds + from); g.save(); g.translate(960, 540); g.scale(zoom, zoom); g.translate(-cx, -cy); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, 1920, 1080); g.restore(); };

// ---- the line that stops growing
const END = W.h1[4][1]; // "stopped"
function growth(t, s, calm = 1) {
  const at = (u) => { const stop = END + 0.35, v = Math.min(u, stop); return 900 - 118 * v - 9 * Math.sin(v * 5) * calm; };
  const pen = 300 + s * 215, speed = 215; g.lineWidth = 26; g.lineJoin = g.lineCap = "round"; g.strokeStyle = INK;
  const shift = Math.max(0, pen - 1500); g.beginPath();
  for (let u = 0; u <= s; u += 1 / 60) { const X = 300 + u * speed - shift, Y = at(u); u ? g.lineTo(X, Y) : g.moveTo(X, Y); }
  g.stroke(); const stopped = s > END + 0.35; g.fillStyle = stopped ? RED : INK; g.beginPath(); g.arc(pen - shift, at(s), 40, 0, 7); g.fill();
}

const end = (id) => S[id] + D[id];
const SC = [
  [0, (t, s) => { fill(SKY); growth(t, s); spoken("h1", t, 130, 190, CUT(170), INK, { align: "left", to: 4 }); spoken("h1", t, 130, 385, CUT(230), INK, { align: "left", from: 4 }); }],
  [S.h2 - 0.12, (t, s) => { fill(SKY); growth(t, s + S.h2 - 0.12); spoken("h2", t, 130, 190, CUT(170), INK, { align: "left", to: 4 }); spoken("h2", t, 130, 385, CUT(230), INK, { align: "left", from: 4 }); }],
  [S.p1 - 0.1, (t, s) => {
    fill(WHITE); const flip = W.p1[7][1], k = cl((t - flip) / 0.34);
    spoken("p1", t, 120, 320, CUT(150), INK, { align: "left", to: 2 }); spoken("p1", t, 122, 480, CUT(112), INK, { align: "left", from: 2, to: 5 }); spoken("p1", t, 122, 600, CUT(112), INK, { align: "left", from: 5, to: 7 }); spoken("p1", t, 122, 760, CUT(112), INK, { align: "left", from: 7 });
    const swing = Math.sin(s * 3.1) * 0.05 * Math.exp(-s * 0.4) + shake(t - flip - 0.17, 0.09)[0];
    g.save(); g.translate(1440, 60); g.rotate(swing); g.strokeStyle = INK; g.lineWidth = 9; g.beginPath(); g.moveTo(0, -80); g.lineTo(-230, 330); g.moveTo(0, -80); g.lineTo(230, 330); g.stroke();
    g.translate(0, 470); g.scale(1, Math.max(0.02, Math.abs(Math.cos(k * Math.PI)))); const shut = k > 0.5; g.fillStyle = INK; g.fillRect(-345, -155, 690, 310); g.fillStyle = shut ? RED : GOOD; g.fillRect(-318, -128, 636, 256); txt(shut ? "CLOSED" : "OPEN", 0, 6, CUT(200), INK); g.restore();
  }],
  [S.p2 - 0.08, (t, s) => { fill(WHITE); const hit = W.p2[2][1], k = out((t - hit) / 0.3); camera(1 + s * 0.02, 0, () => { txt("Still inside:", 960, 210, CUT(96), INK, { alpha: cl((t - W.p2[0][1]) / 0.2) }); txt(inside, 960, 520, CUT(400), INK, { alpha: k, scale: mix(1.35, 1, k) }); txt("in USDC, in the closed pool", 960, 800, CUT(96), INK, { alpha: cl((t - W.p2[6][1] + 0.1) / 0.2) }); }); source(); }],
  [S.p3 - 0.08, (t, s) => { fill(RED); const k = out((t - W.p3[2][1]) / 0.3); camera(1 + s * 0.025, 0, () => { spoken("p3", t, 960, 230, CUT(110), INK); txt(low, 960, 540, CUT(270), INK, { alpha: k, scale: mix(1.25, 1, k) }); txt("a year", 960, 780, CUT(120), INK, { alpha: k }); }); source(); }],
  [S.p4 - 0.08, (t, s) => { const hit = W.p4[9][1] - 0.15, k = out((t - hit) / 0.35), [x, y] = shake(t - hit - 0.03, 14); fill(SKY); g.save(); g.translate(x, y); spoken("p4", t, 960, 200, CUT(110), INK, { to: 4 }); spoken("p4", t, 960, 330, CUT(110), INK, { from: 4, to: 8 }); if (k > 0) { txt(high, 960, 610, CUT(480), INK, { scale: mix(1.4, 1, k), alpha: cl(k * 2) }); txt("a year, in Fixed v2.1", 960, 890, CUT(92), INK, { alpha: cl((t - hit - 0.3) / 0.2) }); } g.restore(); source(); }],
  [S.d1 - 0.08, (t, s) => {
    fill(WHITE); const both = t >= S.d2 - 0.1, a = back((t - W.d1[7][1]) / 0.35), b = back((t - S.d2 - 0.35) / 0.35);
    txt("$2,000, for one year", 960, 105, CUT(104), INK, { alpha: cl((t - W.d1[1][1]) / 0.2) });
    g.fillStyle = INK; g.fillRect(180, 880, 1560, 14);
    for (let i = 0; i < 19; i++) { const n = back((t - W.d1[7][1] - i * 0.045) / 0.25); if (n > 0) note(610 + ((i * 37) % 23) - 11, 806 - i * 25 - (1 - n) * 300, 2.9, ((i * 53) % 9 - 4) * 0.012); }
    if (a > 0) { txt(highDollars, 960 + 20, 560, CUT(210), INK, { align: "left", alpha: both ? cl(1 - (t - S.d2 + 0.1) / 0.2) : cl(a * 2) }); if (both) txt(highDollars, 610, 232, CUT(120), INK, { alpha: cl((t - S.d2 - 0.05) / 0.2) }); txt("Fixed v2.1, open", 610, 950, CUT(64), INK, { alpha: cl(a * 2) }); }
    if (b > 0) { g.fillStyle = INK; g.beginPath(); g.arc(1310, 868, 13 * b, 0, 7); g.fill(); txt(lowDollars, 1310, 760, CUT(120), INK, { alpha: cl(b * 2), scale: mix(1.3, 1, out((t - S.d2 - 0.35) / 0.3)) }); txt("Fixed V2, closed", 1310, 950, CUT(64), INK, { alpha: cl(b * 2) }); }
    source();
  }],
  [S.w1 - 0.1, (t, s) => { fill(INK); camera(1 + s * 0.03, 0, () => { spoken("w1", t, 960, 440, CUT(230), WHITE, { to: 3 }); spoken("w1", t, 960, 690, CUT(230), WHITE, { from: 3 }); }); if (t > drop - 0.14) fill(INK); }],
  // ------------------------------------------------ the check
  [drop, (t, s) => {
    const [x, y] = shake(s, 30); fill(SKY); g.save(); g.translate(x, y);
    "OpenSafe".split("").forEach((l, i) => { const X = 960 - widthOf("OpenSafe", CUT(430)) / 2 + widthOf("OpenSafe".slice(0, i), CUT(430)), k = back((s - i * 0.028) / 0.26); txt(l, X, 470 - (1 - k) * 700, CUT(430), INK, { align: "left", rot: (((i * 37) % 7) - 3) * 0.012 }); });
    txt("Is your money asleep?", 960, 800, CUT(130), INK, { alpha: cl((s - 0.6) / 0.15), scale: mix(1.3, 1, out((s - 0.6) / 0.22)) }); g.restore();
  }],
  [S.c1 - 0.25, (t, s) => { const full = [640, 360, 1.5], near = [960 / 1.78, 540 / 1.78, 1.78]; const at = page(home, full, near, (s - 0.35) / 0.9); if (s > 1.0) { const [X, Y, z] = at(B.address[0] + B.address[2] * 0.62, B.address[1] + B.address[3] / 2); pointer(X, Y, s - 1.0, 1.0); } }],
  ...[["m1", WHITE, "No login.", -0.03], ["m2", RED, "No wallet.", 0.025], ["m3", SKY, "No key.", -0.02]].map(([id, bg, line, rot]) => [S[id] - 0.04, (t, s) => { fill(bg); const [x, y] = shake(s, 16); g.save(); g.translate(x, y); camera(1 + s * 0.03, 0, () => slam(line, 960, 540, 380, INK, s, rot)); g.restore(); }]),
  [S.c2 - 0.12, (t, s) => { const card = B.card, whole = view(card, 0.86), near = view([card[0], card[1], card[2], card[3] * 0.52], 0.93, 0, 60); const at = page(result, whole, near, (t - W.c2[4][1]) / 0.8); if (t > W.c2[8][1] - 0.1 && B.lines) mark(at, B.lines[0], (t - W.c2[8][1] + 0.1) / 0.6); floor("c2", t, 76); }],
  [S.c3 - 0.12, (t, s) => { const card = B.card, a = view([card[0], card[1], card[2], card[3] * 0.52], 0.93, 0, 60), b = view([card[0], card[1] + card[3] * 0.36, card[2], card[3] * 0.44], 0.93, 0, 60); const at = page(result, a, b, s / 0.9); if (B.lines) mark(at, B.lines[1], (t - W.c3[5][1]) / 0.8); floor("c3", t, 76); }],
  [S.c4 - 0.12, (t, s) => { const card = B.card, a = view([card[0], card[1] + card[3] * 0.36, card[2], card[3] * 0.44], 0.93, 0, 60), b = view([card[0], B.blend[1] - 120, card[2], 300], 0.93, 0, 60); const at = page(result, a, b, s / 0.8); if (s > 0.9) { const [X, Y] = at(B.blend[0] + B.blend[2] + 12, B.blend[1] + B.blend[3] / 2); pointer(X, Y, s - 0.9, 0.95, INK); } floor("c4", t); }],
  [end("c4") + 0.12, async (t, s) => { fill(INK); await film(M.blend, s * 1.2, mix(1, 1.9, io((s - 0.25) / 0.8)), mix(960, 520, io((s - 0.25) / 0.8)), mix(540, 285, io((s - 0.25) / 0.8))); }],
  [S.l1 - 0.12, (t, s) => { const a = view([B.count[0], B.count[1] - 20, 1160, 560], 0.96), b = view([B.list[0] - 20, B.list[1] - 10, B.list[2] + 40, B.list[3] + 20], 0.8, 0, 90); page(result, a, b, (t - W.l1[4][1]) / 1.2); floor("l1", t, 76); }],
  [S.l2 - 0.1, (t, s) => { const b = view([B.list[0] - 20, B.list[1] - 10, B.list[2] + 40, B.list[3] + 20], 0.8, 0, 90), p = B.pool0; const at = page(result, b, view([p[0] - 10, p[1] - 6, p[2] + 20, p[3] + 12], 0.94, 0, 90), s / 0.6); if (s > 0.65) { const [X, Y] = at(p[0] + 330, p[1] + p[3] / 2); pointer(X, Y, s - 0.65, 0.95, INK); } floor("l2", t, 100); }],
  [S.t1 - 0.12, async (t, s) => { const a = B.alerts, from = view([a[0] + 40, a[1] + 30, 1000, 560], 0.96), to = [960 / 2.05, B.telegram[1] + 40, 2.05]; const at = page(result, from, to, (t - W.t1[8][1]) / 0.8); const q = t - W.t1[10][1]; if (q > 0) { const [X, Y] = at(B.telegram[0] + B.telegram[2] + 12, B.telegram[1] + B.telegram[3] / 2); pointer(X, Y, q, 0.95, INK); } floor("t1", t, 76); }],
  [end("t1") + 0.25, async (t, s) => { fill(INK); await film(M.telegram, s * 1.1, mix(1, 1.55, io((s - 0.1) / 0.9)), 960, mix(540, 420, io((s - 0.1) / 0.9))); }],
  // ------------------------------------------------ the experiment, last
  [S.x1 - 0.12, (t, s) => { fill(RED); camera(1 + s * 0.02, 0, () => { spoken("x1", t, 960, 330, CUT(130), INK, { to: 5 }); if (t > W.x1[5][1] - 0.06) slam("Test money only", 960, 620, 260, INK, t - W.x1[5][1] + 0.06, -0.025); }); }],
  [S.x2 - 0.1, async (t, s) => { const i = s < 1.7 ? await frame("seqold/open", OLD.open, s * 1.1 + 0.1) : await frame("seqold/point", OLD.point, (s - 1.7) + 0.05); camera(1.02 + s * 0.012, 0, () => g.drawImage(i, 0, 0, 1920, 1080)); floor("x2", t, 74); }],
  [S.x3 - 0.1, (t, s) => { // it asks one after the other, and stops at the first no. This thief fails at the second question
    fill(INK); txt("Six questions", 960, 250, CUT(170), WHITE); const at = [0.55, 1.35];
    for (let i = 0; i < 6; i++) { const on = i < 2 && s > at[i]; const k = on ? 1 + 0.25 * Math.exp(-(s - at[i]) * 9) : 1; g.fillStyle = on ? [GOOD, RED][i] : "#4a3b38"; g.beginPath(); g.arc(385 + i * 230, 540, 84 * k, 0, 7); g.fill(); if (s > at[0] + 0.05 && i === 0) txt("yes", 385, 690, CUT(80), WHITE); if (s > at[1] + 0.05 && i === 1) txt("no", 615, 690, CUT(80), WHITE); }
    floor("x3", t, 82);
  }],
  [W.x3[7][1] - 0.35, async (t, s) => { const i = await frame("seqold/caught", OLD.caught, s + 0.1); g.drawImage(i, 0, 0, 1920, 1080); g.fillStyle = INK; g.fillRect(0, 910, 1920, 200); spoken("x3", t, 960, 996, CUT(82), WHITE, { from: 7 }); }],
  [S.x4 - 0.1, (t, s) => {
    fill(INK); const items = [["1. Too much in one small pool", W.x4[1][1]], ["2. A hidden coin with a wrong price", W.x4[2][1] + 0.35], ["Not checked by anybody outside the team", W.x4[6][1]]];
    txt("Still open", 130, 170, CUT(130), RED, { align: "left", alpha: cl((t - S.x4) / 0.2) });
    items.forEach(([line, at], i) => { const k = out((t - at) / 0.28); txt(line, 130 - (1 - k) * 80, 350 + i * 140, CUT(100), WHITE, { align: "left", alpha: k }); });
    const at = W.x4[13][1], k = out((t - at) / 0.25); if (k > 0) { g.fillStyle = RED; g.fillRect(0, 1080 - 290 * k, 1920, 300); txt("Keep real money away from it", 960, 1080 - 290 * k + 148, CUT(150), INK); }
  }],
  [S.e1 - 0.1, (t, s) => { fill(WHITE); camera(1 + s * 0.03, 0, () => spoken("e1", t, 960, 540, CUT(230), INK)); }],
  [S.e2 - 0.06, (t, s) => {
    fill(SKY); const [x, y] = shake(s, 26); g.save(); g.translate(x, y); const m = io((s - 1.0) / 0.4);
    slam("Check them today.", 960, mix(520, 300, m), mix(244, 230, m), INK, s, -0.012); g.restore();
    const b = out((s - 1.1) / 0.35); if (b > 0) { g.fillStyle = INK; g.fillRect(0, 1080 - 560 * b, 1920, 570); const Y = 1080 - 560 * b; txt("ashuujha.github.io/opensafe", 960, Y + 150, CUT(150), WHITE); txt("Alerts: t.me/opensafealert", 960, Y + 280, CUT(84), SKY); txt(`Numbers from the live page on ${DAY}, ${TIME} in India. Rates change. This is no financial advice.`, 960, Y + 395, SANS(31), "rgba(255,255,255,.85)"); txt("By students, for Stellar Hacks: Full Orbit. We are not part of Blend. The voice is a computer's.", 960, Y + 450, SANS(31), "rgba(255,255,255,.85)"); }
  }],
].sort((a, b) => a[0] - b[0]);
window.cuts = SC.map(([a]) => a);
window.draw = async (t) => {
  g.setTransform(1, 0, 0, 1, 0, 0); g.filter = "none"; g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  const i = SC.findLastIndex(([a]) => t >= a - 1e-6), [a, draw] = SC[i];
  await draw(t, t - a);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = "none"; g.globalCompositeOperation = "source-over";
  if (t < 0.3) { g.fillStyle = `rgba(168,220,240,${1 - t / 0.3})`; g.fillRect(0, 0, 1920, 1080); }
  if (t > T.total - 0.35) { g.fillStyle = `rgba(0,0,0,${cl((t - T.total + 0.35) / 0.33)})`; g.fillRect(0, 0, 1920, 1080); }
};
window.jpeg = async (t) => { await window.draw(t); return c.toDataURL("image/jpeg", 0.93).slice(23); };
window.ready = 1;

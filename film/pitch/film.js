const [T, M, QR] = await Promise.all(["timeline.json", "marks.json", "qr.json"].map(async (file) => (await fetch(file)).json()));
const { start: S, dur: D, words: W, drop } = T;
const c = document.getElementById("c"), g = c.getContext("2d", { alpha: false });
const RED = "#ff5a36", INK = "#1a1110", SKY = "#a8dcf0", DEEP = "#ea4522", WHITE = "#fff", GOOD = "#6ee7a0";
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = (x) => 1 - (1 - cl(x)) ** 4, inn = (x) => cl(x) ** 3, io = (x) => { x = cl(x); return x * x * (3 - 2 * x); };
const back = (x) => { x = cl(x); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2; };
const mix = (a, b, t) => a + (b - a) * t;
const CUT = (s) => `900 ${s}px Londrina`, SANS = (s, w = 600) => `${w} ${s}px Work`;
await Promise.all([CUT(50), SANS(50), SANS(50, 400)].map((f) => document.fonts.load(f)));

// ---- pictures
const img = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const cache = new Map();
async function frame(folder, count, seconds) {
  const n = cl(Math.round(seconds * 30), 0, count - 1), key = `${folder}/${String(n).padStart(4, "0")}.jpg`;
  if (!cache.has(key)) { if (cache.size > 24) cache.delete(cache.keys().next().value); cache.set(key, await img(key)); }
  return cache.get(key);
}
const CLOSE = { collect: 103, hold: 72, gone: 103, safe: 91, steal: 139, paid: 145, took: 78, closed: 157 };
/** A close-up of the page's own picture. */
const close = async (name, seconds, zoom = 1, cx = 960, cy = 420) => { const i = await frame(`close/${name}`, CLOSE[name], Math.max(0, seconds)); g.save(); g.translate(cx, cy); g.scale(zoom, zoom); g.translate(-cx, -cy); g.drawImage(i, 0, 0, 1920, 1080); g.restore(); };
/** A piece of the screen recording. */
const film = async (name, seconds, zoom = 1, cx = 960, cy = 540) => { const i = await frame(`rec/${name}`, M.frames[name], Math.max(0, seconds)); g.save(); g.translate(960, 540); g.scale(zoom, zoom); g.translate(-cl(cx, 960 / zoom, 1920 - 960 / zoom), -cl(cy, 540 / zoom, 1080 - 540 / zoom)); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, 1920, 1080); g.restore(); };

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

window.shown = { seconds: M.seconds, day: M.day };
/** The code of the live page. */
function code(x, y, size, paper = WHITE) {
  const n = QR.length + 8, s = size / n;
  g.fillStyle = INK; g.fillRect(x - size / 2 - 16, y - size / 2 - 16, size + 32, size + 32);
  g.fillStyle = paper; g.fillRect(x - size / 2, y - size / 2, size, size); g.fillStyle = "#000";
  QR.forEach((row, r) => row.forEach((dark, c) => { if (dark) g.fillRect(Math.round(x - size / 2 + (c + 4) * s), Math.round(y - size / 2 + (r + 4) * s), Math.ceil(s), Math.ceil(s)); }));
}
const end = (id) => S[id] + D[id], GRAB = W.s2[3][1] - 1.9, SHUT = W.k1[7][1] - 0.55;
const SC = [
  [0, async (t, s) => { await close("collect", s); floor("h1", t, 100); }],
  [S.h2 - 0.1, async (t, s) => { await close("hold", s, 1 + s * 0.03, 700, 880); floor("h2", t, 100); }],
  [S.h3 - 0.1, async (t, s) => { const q = t - W.h3[2][1]; await close("gone", q < 0 ? 0.02 : q + 0.1); floor("h3", t, 110); }],
  [drop, (t, s) => {
    const [x, y] = shake(s, 30); fill(SKY); g.save(); g.translate(x, y);
    "OpenSafe".split("").forEach((l, i) => { const X = 960 - widthOf("OpenSafe", CUT(430)) / 2 + widthOf("OpenSafe".slice(0, i), CUT(430)), k = back((s - i * 0.028) / 0.26); txt(l, X, 430 - (1 - k) * 700, CUT(430), INK, { align: "left", rot: (((i * 37) % 7) - 3) * 0.012 }); });
    spoken("o2", t, 960, 780, CUT(118), INK); g.restore();
  }],
  [S.c1 - 0.15, async (t, s) => { fill(INK); const e = io((s - 0.1) / 0.8); await film("make", s, mix(1, 1.75, e), mix(960, 1050, e), mix(540, 520, e)); floor("c1", t, 110); }],
  [S.c2 - 0.12, async (t, s) => { fill(INK); const e = io(s / 0.7), b = io((s - 1.45) / 0.5); if (s < 1.45) await film("made", s, mix(1.75, 2.1, e), 1058, 532); else await film("in", s - 1.45, mix(1.5, 1, b), mix(1650, 960, b), 300); floor("c2", t, 100); }],
  ...[["No app.", WHITE, -0.03, 0], ["No login.", RED, 0.025, 2]].map(([line, bg, rot, word]) => [W.c3[word][1] - 0.05, (t, s) => { fill(bg); const [x, y] = shake(s, 16); g.save(); g.translate(x, y); camera(1 + s * 0.03, 0, () => slam(line, 960, 540, 380, INK, s, rot)); g.restore(); }]),
  [S.c4 - 0.1, async (t, s) => { await close("safe", s, 1 + s * 0.03, 960, 880); floor("c4", t, 100); }],
  [S.s1 - 0.1, (t, s) => { fill(INK); camera(1 + s * 0.04, 0, () => { spoken("s1", t, 960, 400, CUT(190), WHITE, { to: 3 }); spoken("s1", t, 960, 680, CUT(330), RED, { from: 3 }); }); }],
  [GRAB, async (t, s) => { const q = s - 1.75, [x, y] = shake(q, 22); g.save(); g.translate(x, y); await close("steal", s, 1.03, 960, 880); g.restore(); floor("s2", t, 110); }],
  [S.s3 - 0.15, async (t, s) => { fill(INK); const e = io((s - 0.5) / 0.9); await film("told", s, mix(1, 1.55, e), mix(960, 620, e), mix(540, 640, e)); floor("s3", t, 100); }],
  [S.b1 - 0.1, async (t, s) => { await close("paid", s); floor("b1", t, 90); }],
  [S.b2 - 0.12, async (t, s) => { await close("took", s - 0.35); floor("b2", t, 96); }],
  [S.k1 - 0.1, async (t, s) => { const q = t - SHUT; await close("closed", q < 1.7 ? q : 1.7 + (q - 1.7) * 0.8); if (t < S.k2 - 0.25) floor("k1", t, 96); else floor("k2", t, 96); }],
  [S.k3 - 0.12, (t, s) => { fill(GOOD); camera(1 + s * 0.03, 0, () => { txt(`${M.seconds} seconds`, 960, 400, CUT(400), INK, { scale: mix(1.4, 1, out(s / 0.25)) }); spoken("k3", t, 960, 730, CUT(130), INK); }); txt(`Measured on the test network, ${M.day}`, 960, 960, SANS(34), INK); }],
  [S.x1 - 0.1, (t, s) => {
    fill(INK); const items = [["An experiment", W.x1[3][1], RED, 170], ["Test money only", W.x1[5][1], WHITE, 130], ["Two weaknesses are still open", W.x1[7][1], WHITE, 116], ["Nobody outside the team has checked it", W.x1[12][1], WHITE, 100]];
    items.forEach(([line, at, color, size], i) => { const k = out((t - at + 0.05) / 0.28); txt(line, 130 - (1 - k) * 80, 220 + i * 210, CUT(size), color, { align: "left", alpha: k }); });
  }],
  [S.e1 - 0.08, (t, s) => { fill(SKY); const [x, y] = shake(s, 20); g.save(); g.translate(x, y); const k = back(s / 0.35), m = io((t - S.e2 + 0.15) / 0.45); g.save(); g.translate(mix(960, 480, m), 470); g.scale(k, k); code(0, 0, 640); g.restore();
    txt("ashuujha.github.io/opensafe", mix(960, 480, m), 860, CUT(mix(92, 66, m)), INK, { alpha: cl((s - 0.2) / 0.2) });
    if (t > S.e2 - 0.1) { spoken("e2", t, 1400, 330, CUT(170), INK, { to: 2 }); spoken("e2", t, 1400, 530, CUT(230), INK, { from: 2, to: 5 }); }
    g.restore(); const b = out((t - S.e2 - 1.2) / 0.35);
    if (b > 0) { g.fillStyle = INK; g.fillRect(0, 1080 - 140 * b, 1920, 150); txt("Test money on Stellar's test network. By students, for Stellar Hacks: Full Orbit. We are not part of Blend. The voice is a computer's.", 960, 1080 - 140 * b + 70, SANS(28), "rgba(255,255,255,.9)"); }
  }],
].sort((a, b) => a[0] - b[0]);
window.cuts = SC.map(([a]) => a);
window.draw = async (t) => {
  g.setTransform(1, 0, 0, 1, 0, 0); g.filter = "none"; g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  const i = SC.findLastIndex(([a]) => t >= a - 1e-6), [a, draw] = SC[i];
  await draw(t, t - a);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = "none"; g.globalCompositeOperation = "source-over";
  if (t < 0.3) { g.fillStyle = `rgba(234,69,34,${1 - t / 0.3})`; g.fillRect(0, 0, 1920, 1080); }
  if (t > T.total - 0.35) { g.fillStyle = `rgba(0,0,0,${cl((t - T.total + 0.35) / 0.33)})`; g.fillRect(0, 0, 1920, 1080); }
};
window.jpeg = async (t) => { await window.draw(t); return c.toDataURL("image/jpeg", 0.93).slice(23); };
window.ready = 1;

// Motion: coins that fly, a pool that shakes, a wheel that turns. All of it is decoration. If a browser cannot do
// it, or the visitor has asked for less motion, the page works the same without.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const layer = document.getElementById("fx");

/** The middle of an element on the screen, kept near the edge of the window if the element is out of sight. */
function middle(element) {
  const box = element.getBoundingClientRect();
  const within = (value, most) => Math.min(Math.max(value, -30), most + 30);
  return [within(box.left + box.width / 2, innerWidth), within(box.top + box.height / 2, innerHeight)];
}

function flight(from, to, { count, back, kind, length, gap }) {
  if (calm || !from || !to || !layer) return Promise.resolve();
  const [x0, y0] = middle(from);
  const [x1, y1] = middle(to);
  const lift = -Math.min(140, 40 + Math.hypot(x1 - x0, y1 - y0) * 0.25);
  const coins = Array.from({ length: count }, (_, number) => {
    const coin = document.createElement("i");
    coin.className = kind;
    layer.append(coin);
    const [dx, dy] = [(Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26];
    // A point on an arc from the start to the end. `t` runs from 0 to 1.
    const at = (t) => {
      const x = x0 + (x1 - x0) * t + dx * (1 - t);
      const y = y0 + (y1 - y0) * t + dy * (1 - t) + lift * 4 * t * (1 - t);
      return `translate(${x}px, ${y}px)`;
    };
    const way = back ? [0, 0.3, 0.55, 0.68, 0.5, 0.25, 0] : [0, 0.25, 0.5, 0.75, 1];
    const frames = way.map((t, step) => ({
      transform: `${at(t)} scale(${step === 0 || step === way.length - 1 ? 0.4 : 1})`,
      opacity: step === 0 || step === way.length - 1 ? 0 : 1,
    }));
    const options = { duration: length, delay: number * gap, easing: "ease-in-out", fill: "backwards" };
    return coin.animate(frames, options).finished.catch(() => {}).then(() => coin.remove());
  });
  return Promise.all(coins);
}

/** Coins fly from one element to another. */
export const fly = (from, to, count = 10) => flight(from, to, { count, kind: "coin", length: 800, gap: 55 });
/** Coins set off, are turned away, and come back. */
export const bounce = (from, to, count = 8) => flight(from, to, { count, back: true, kind: "coin", length: 950, gap: 45 });
/** One question goes out to a pool. */
export const probe = (from, to) => flight(from, to, { count: 1, kind: "probe", length: 260, gap: 0 });
/** One coin of interest comes home. */
export const drip = (from, to) => flight(from, to, { count: 1, kind: "coin small", length: 1600, gap: 0 });

function play(element, frames, options) {
  if (!calm && element?.animate) element.animate(frames, options);
}

export function shake(element) {
  const frames = [0, -9, 8, -6, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` }));
  play(element, frames, { duration: 420, easing: "ease-out" });
}

/** The whole page flinches, and the edge of the window flashes red. */
export function alarm() {
  play(document.body, [{ boxShadow: "inset 0 0 0 0 rgba(255,93,77,0)" }, { boxShadow: "inset 0 0 0 10px rgba(255,93,77,.85)" }, { boxShadow: "inset 0 0 0 0 rgba(255,93,77,0)" }], { duration: 600 });
}

export function glow(element) {
  play(element, [{ boxShadow: "0 0 0 0 rgba(245,196,81,.9)" }, { boxShadow: "0 0 0 18px rgba(245,196,81,0)" }], { duration: 800, easing: "ease-out" });
}

export function swing(element) {
  const frames = [0, -22, 18, -14, 10, -5, 0].map((angle) => ({ transform: `rotate(${angle}deg)` }));
  play(element, frames, { duration: 900, easing: "ease-out" });
}

// ------------------------------------------------------------------------------------- the big wheel

const wheel = document.getElementById("wheel");
let turned = 0;

/** Draws the door wheel of a vault: rings, sixty ticks and five spokes. */
function drawWheel() {
  if (!wheel) return;
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const long = i % 5 === 0;
    return `<line x1="0" y1="${long ? -262 : -270}" x2="0" y2="-284" transform="rotate(${i * 6})" stroke-width="${long ? 5 : 2}" />`;
  });
  const spokes = Array.from({ length: 5 }, (_, i) => `<g transform="rotate(${i * 72})"><rect x="-14" y="-212" width="28" height="170" rx="14" /><circle cx="0" cy="-222" r="24" /></g>`);
  wheel.innerHTML = `<g id="wheelturn"><circle r="292" class="ring" /><circle r="244" class="ring thin" />${ticks.join("")}<circle r="150" class="ring" />${spokes.join("")}<circle r="62" class="hub" /><circle r="22" class="ring thin" /></g>`;
}

/** The wheel turns a little whenever something happens, and back when a thief is turned away. */
export function turn(degrees) {
  turned += degrees;
  const inner = document.getElementById("wheelturn");
  if (inner) inner.style.transform = `rotate(${turned}deg)`;
}

drawWheel();
if (!calm) addEventListener("scroll", () => turn(0.35), { passive: true });

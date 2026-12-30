// Small motion outside the stage: notes that fly, a title made of paper letters, a ticker and a pile of money.
// All of it is decoration, and none of it runs for a visitor who has asked for less motion.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);

/** The middle of an element on the screen, kept near the edge of the window if the element is out of sight. */
function middle(element) {
  const box = element.getBoundingClientRect();
  const within = (value, most) => Math.min(Math.max(value, -30), most + 30);
  return [within(box.left + box.width / 2, innerWidth), within(box.top + box.height / 2, innerHeight)];
}

/** Notes fly from one element to another, along an arc. */
export function fly(from, to, count = 10) {
  if (calm || !from || !to) return Promise.resolve();
  const [x0, y0] = middle(from);
  const [x1, y1] = middle(to);
  const lift = -Math.min(190, 60 + Math.hypot(x1 - x0, y1 - y0) * 0.3);
  const flights = Array.from({ length: count }, (_, number) => {
    const note = document.createElement("i");
    note.className = "bill";
    $("fx").append(note);
    const spin = (number % 2 ? 1 : -1) * (180 + Math.random() * 260);
    const frames = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => ({
      transform: `translate(${x0 + (x1 - x0) * t}px, ${y0 + (y1 - y0) * t + lift * 4 * t * (1 - t)}px) rotate(${spin * t}deg)`,
      opacity: t === 1 ? 0 : 1,
    }));
    const options = { duration: 850, delay: number * 60, easing: "ease-in-out", fill: "backwards" };
    return note.animate(frames, options).finished.catch(() => {}).then(() => note.remove());
  });
  return Promise.all(flights);
}

function play(element, frames, options) {
  if (!calm && element?.animate) element.animate(frames, options);
}

export const pop = (element) => play(element, [{ transform: "scale(1.16) rotate(-2deg)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.2,1.8,.4,1)" });
export function shake(element) {
  const frames = [0, -10, 9, -7, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` }));
  play(element, frames, { duration: 420, easing: "ease-out" });
}

// The title is cut from paper: every letter drops in, and hops when you touch it.
const title = $("title");
const words = title.textContent.trim().split(" ");
let count = 0;
title.replaceChildren(
  ...words.flatMap((word, index) => {
    const box = document.createElement("span");
    box.className = "word";
    box.ariaHidden = "true";
    for (const letter of word) {
      const one = document.createElement("span");
      one.textContent = letter;
      one.style.setProperty("--n", count++);
      one.style.setProperty("--tilt", `${((count * 37) % 9) - 4}deg`);
      one.addEventListener("pointerenter", () => play(one, [{ transform: "translateY(0)" }, { transform: "translateY(-26%) rotate(-9deg)" }, { transform: "translateY(0)" }], { duration: 460, easing: "ease-out" }));
      box.append(one);
    }
    return index ? [" ", box] : [box];
  }),
);

const LINE = "No owner ✶ No master key ✶ No manager ✶ Six questions before every move ✶ Every dollar counted ✶ ";
if ($("ticker")) $("ticker").textContent = LINE.repeat(4);

/** A pile of notes, one for every 250 dollars. */
const MOST = 40;
if ($("pile")) $("pile").innerHTML = Array.from({ length: MOST }, (_, i) => {
  const [x, y] = [40 + (i % 8) * 54, 154 - Math.floor(i / 8) * 30 + ((i * 7) % 5)];
  return `<g style="--i:${i}"><path fill="#1a1110" d="M${x - 30} ${y - 13}L${x + 29} ${y - 17} ${x + 32} ${y + 17} ${x - 28} ${y + 20}Z"/><path fill="#fff" d="M${x - 25} ${y - 9}L${x + 25} ${y - 12} ${x + 27} ${y + 12} ${x - 23} ${y + 15}Z"/><circle cx="${x}" cy="${y + 3}" r="7" fill="#1a1110"/></g>`;
}).join("");
const layers = [...($("pile")?.children ?? [])];
export const pile = (dollars) => layers.forEach((layer, index) => layer.classList.toggle("on", index < Math.max(1, Math.round(dollars / 250))));

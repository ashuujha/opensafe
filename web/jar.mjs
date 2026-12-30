// The picture: a jar with the money, the friends below it, the pool where the money works, and whoever gets paid. The
// page tells it what happened, and it acts that out. Nothing in here knows anything about Stellar.
const NS = "http://www.w3.org/2000/svg";
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pause = (seconds) => new Promise((done) => setTimeout(done, calm ? 0 : seconds * 1000));
const JAR = [240, 190];
const POOL = [70, 140];
const SHOP = [414, 140];
const FACES = ["#fff", "#a8dcf0", "#ffe08a", "#6ee7a0"];
const HAIR = [
  "M-26 -30C-28 -58 26 -60 26 -30 14 -42 -12 -42 -26 -30Z",
  "M-27 -6C-36 -62 34 -64 27 -4L19 -8C22 -38 -4 -42 -18 -34Z",
  "M-25 -32L-20 -56 -10 -46 -2 -62 6 -47 18 -57 25 -31C10 -42 -12 -42 -25 -32Z",
  "M-28 -28L26 -34 40 -30 27 -24C16 -34 -14 -30 -28 -28ZM-24 -34C-20 -58 20 -60 25 -36Z",
];

const cut = (text, most) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);
/** Whole dollars, or with cents if there are any. */
const money = (stroops) => {
  const cents = Math.round(Number(stroops) / 1e5);
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 })}`;
};
function make(name, props = {}, ...children) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}
/** `fill: none`, so that a picture never stays in the middle of a movement. */
function play(node, frames, seconds, easing = "ease-in-out") {
  if (calm || !node?.animate || document.hidden) return Promise.resolve();
  return node.animate(frames, { duration: seconds * 1000, easing }).finished.catch(() => {});
}
const at = (x, y, more = "") => ({ transform: `translate(${x}px, ${y}px) ${more}` });

export class Jar {
  constructor(svg) {
    this.svg = svg;
    this.busts = new Map();
    this.wide = matchMedia("(min-width: 60rem)");
    this.frame(1);
    this.wide.addEventListener("change", () => this.frame(this.rows));
    svg.innerHTML = `
      <defs><g id="j-bill"><path fill="#1a1110" d="M-26 -14L25 -17 28 14 -24 17Z"/><path fill="#a8dcf0" d="M-22 -10L21 -13 24 10 -21 13Z"/><circle r="6.5" fill="#1a1110"/></g></defs>
      <path fill="#ff7c5c" d="M150 20L330 12 392 300 92 306Z"/>
      <path fill="#1a1110" d="M-300 328L800 306V700H-300Z"/>
      <g id="j-pool">
        <path fill="none" stroke="#1a1110" stroke-width="5" stroke-dasharray="3 10" stroke-linecap="round" d="M122 150L150 156"/>
        <path fill="#1a1110" d="M22 98L118 93 121 206 24 209Z"/><path fill="#fff" d="M34 112L107 108 109 166 36 169Z"/>
        <use href="#j-bill" id="j-work" transform="translate(72 142)"/>
        <g id="j-shutter" opacity="0"><path fill="#ff5a36" stroke="#1a1110" stroke-width="4" d="M32 110L109 106 111 170 34 173Z"/><text x="71" y="147" font-size="22" transform="rotate(-3 71 147)">CLOSED</text></g>
        <path fill="#fff" d="M10 66L129 60 132 92 12 98Z"/><text id="j-place" x="71" y="88" font-size="25" transform="rotate(-3 71 88)"></text>
      </g>
      <g id="j-shop" opacity="0">
        <path fill="#1a1110" d="M362 98L460 94 462 210 360 210Z"/><path fill="#a8dcf0" d="M374 110L404 109 404 134 374 135ZM418 108L448 107 449 132 418 133ZM374 146L404 145 404 170 374 171Z"/><path fill="#fff" d="M420 146L446 145 447 208 420 209Z"/>
        <path fill="#fff" d="M348 62L472 66 470 98 350 94Z"/><text id="j-payee" x="411" y="88" font-size="25" transform="rotate(2 411 88)"></text>
      </g>
      <path fill="#1a1110" d="M118 270L366 264 368 282 120 288ZM150 284H168V322H150ZM318 280H336V320H318Z"/>
      <g id="j-jar"><g id="j-shake">
        <path fill="#fff" fill-opacity=".34" stroke="#1a1110" stroke-width="7" stroke-linejoin="round" d="M176 90L304 85C324 104 329 126 328 226 328 254 320 266 300 266L180 270C160 270 153 256 152 230 150 128 156 106 176 90Z"/>
        <g id="j-money"></g>
        <path fill="#1a1110" d="M176 60L302 54 305 86 178 92Z"/><path fill="#a8dcf0" d="M184 66L295 61 296 72 185 77Z"/>
        <path fill="#fff" stroke="#1a1110" stroke-width="5" d="M166 150L316 143 318 187 168 194Z"/><text id="j-name" x="242" y="179" font-size="29" transform="rotate(-2.6 242 179)">?</text>
      </g></g>
      <g id="j-people"></g>
      <g id="j-fly"></g>
      <g id="j-stamp" opacity="0"><path fill="#fff" stroke="#1a1110" stroke-width="8" d="M-92 -48L88 -54 94 44 -86 52Z"/><text id="j-word" y="26" font-size="84"></text></g>`;
    this.at = Object.fromEntries([...svg.querySelectorAll("[id]")].map((node) => [node.id.slice(2), node]));
    this.line = Promise.resolve();
    this.filled = this.met = 0;
  }

  /** A phone sees the middle. A big screen sees more of the room. */
  frame(rows) {
    this.rows = rows;
    const height = rows === 2 ? 588 : 456;
    this.svg.setAttribute("viewBox", this.wide.matches ? `-110 0 700 ${height}` : `0 0 480 ${height}`);
  }

  /** One act after the other, never two at once. */
  act(job) {
    return (this.line = this.line.then(job).catch((error) => console.error(error)));
  }

  /** How things are. It waits until the present act is over. `members`: who, nick, what they have, and if they said yes. */
  draw(state) {
    const waiting = Boolean(this.next);
    this.next = state;
    if (!waiting) this.act(() => this.paint());
  }
  paint() {
    this.last = this.next ?? this.last;
    this.next = undefined;
    const { name, members, worth, me, place, payee } = this.last;
    this.at.name.textContent = cut(name, 15);
    if (place) this.at.place.textContent = place;
    this.at.pool.setAttribute("opacity", place ? 1 : 0); // no pool: all of it is at home
    this.at.work.setAttribute("opacity", 1);
    this.at.shutter.setAttribute("opacity", 0);
    if (payee) this.shop(payee);
    else this.at.shop.setAttribute("opacity", 0);
    this.fill(worth);
    const rows = members.length > 6 ? 2 : 1;
    const wide = Math.max(3, Math.ceil(members.length / rows));
    const size = Math.min(1.2, 480 / wide / 78);
    this.frame(rows);
    const gone = new Set(this.busts.keys());
    members.forEach((member, index) => {
      gone.delete(member.who);
      const bust = this.busts.get(member.who) ?? this.bust(member.who);
      const inRow = rows === 1 ? members.length : index < wide ? wide : members.length - wide;
      const [x, y] = [(480 / inRow) * ((index % wide) + 0.5), 360 + 136 * Math.floor(index / wide)];
      bust.spot = [x, y];
      bust.node.setAttribute("transform", `translate(${x} ${y}) scale(${size})`);
      bust.node.classList.toggle("me", member.who === me);
      bust.tag.setAttribute("opacity", member.who === me ? 1 : 0);
      bust.name.textContent = cut(member.nick, 10);
      bust.sum.textContent = money(member.has);
      bust.yes.setAttribute("opacity", member.yes ? 1 : 0);
    });
    for (const who of gone) {
      this.busts.get(who).node.remove();
      this.busts.delete(who);
    }
  }

  bust(who) {
    const number = this.met++; // everybody looks different
    const node = make("g");
    node.innerHTML = `<g class="body">
        <path fill="${FACES[number % 4]}" stroke="#1a1110" stroke-width="4" d="M-33 28L-26 2C-14 -8 14 -8 26 2L33 28Z"/>
        <circle cy="-26" r="25" fill="${FACES[(number + 1) % 4]}" stroke="#1a1110" stroke-width="4"/><path fill="#1a1110" d="${HAIR[(number + Math.floor(number / 4)) % 4]}"/>
        <circle cx="-9" cy="-24" r="3.6"/><circle cx="9" cy="-25" r="3.6"/><path fill="none" stroke="#1a1110" stroke-width="3.5" stroke-linecap="round" d="M-8 -13Q1 -7 9 -14"/>
        <g class="mask" opacity="0"><path fill="#1a1110" d="M-29 -36L29 -38 30 -15 -28 -13Z"/><circle cx="-9" cy="-25" r="5.5" fill="#fff"/><circle cx="9" cy="-26" r="5.5" fill="#fff"/></g>
        <g class="yes" opacity="0"><circle cx="25" cy="-47" r="14" fill="#6ee7a0" stroke="#1a1110" stroke-width="4"/><path fill="none" stroke="#1a1110" stroke-width="5" d="M18 -47L24 -41 33 -54"/></g>
      </g>
      <path class="tag" opacity="0" fill="#fff" d="M-38 33L38 31 39 54 -37 56Z"/><text class="who" y="51" font-size="20"></text><text class="sum" y="73" font-size="18"></text>`;
    this.at.people.append(node);
    const find = (name) => node.querySelector(`.${name}`);
    const bust = { node, body: find("body"), mask: find("mask"), yes: find("yes"), name: find("who"), sum: find("sum"), tag: find("tag"), spot: [240, 360] };
    this.busts.set(who, bust);
    return bust;
  }

  /** One note for every 50 dollars, and never more than fit. */
  fill(worth) {
    const dollars = Number(worth) / 1e7;
    const count = dollars > 0 ? Math.min(27, Math.max(1, Math.round(dollars / 50))) : 0;
    if (count === this.filled) return;
    this.filled = count;
    this.at.money.replaceChildren(
      ...Array.from({ length: count }, (_, i) => {
        const [x, y] = [194 + (i % 3) * 46 + ((i * 5) % 7), 250 - Math.floor(i / 3) * 18 - ((i * 3) % 5)];
        return make("use", { href: "#j-bill", transform: `translate(${x} ${y}) rotate(${((i * 37) % 17) - 8}) scale(.95)` });
      }),
    );
  }

  shop(name) {
    this.at.payee.textContent = cut(name, 10);
    this.at.shop.setAttribute("opacity", 1);
  }

  /** Notes fly from one place to another. */
  async fly([x0, y0], [x1, y1], count = 6) {
    if (calm || document.hidden) return;
    await Promise.all(
      Array.from({ length: count }, async (_, i) => {
        const note = make("use", { href: "#j-bill", opacity: 0 });
        this.at.fly.append(note);
        await pause(i * 0.09);
        note.setAttribute("opacity", 1);
        const spin = (i % 2 ? 1 : -1) * 260;
        const way = (t) => at(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 90 * 4 * t * (1 - t) * 0.6, `rotate(${spin * t}deg)`);
        await play(note, [0, 0.25, 0.5, 0.75, 1].map(way), 0.75, "linear");
        note.remove();
      }),
    );
  }
  async stamp(word, colour, seconds = 1.5) {
    this.at.word.textContent = word;
    const wide = word.length > 3 ? 1.32 : 1;
    this.at.stamp.firstElementChild.setAttribute("fill", colour);
    this.at.word.setAttribute("font-size", word.length > 3 ? 74 : 84);
    this.at.stamp.setAttribute("transform", `translate(240 172) rotate(-8) scale(${wide} 1)`);
    this.at.stamp.setAttribute("opacity", 1);
    play(this.at.stamp, [{ opacity: 0 }, { opacity: 1 }], 0.12);
    this.wobble(7);
    await pause(seconds);
    this.at.stamp.setAttribute("opacity", 0);
  }
  wobble(size) {
    return play(this.at.shake, [0, -size, size, -size * 0.6, size * 0.4, 0].map((x) => ({ transform: `translate(${x}px, 0)` })), 0.45);
  }

  // ---------------------------------------------------------------------------------- what can happen

  put(who) {
    return this.act(async () => {
      await this.fly(this.busts.get(who)?.spot ?? [240, 420], [240, 60]);
      await this.wobble(4);
    });
  }
  took(who) {
    return this.act(() => this.fly(JAR, this.busts.get(who)?.spot ?? [240, 460]));
  }
  paid(name) {
    return this.act(async () => {
      this.shop(name);
      await this.fly(JAR, SHOP, 9);
      await this.stamp("PAID", "#6ee7a0");
    });
  }

  /** Somebody puts on a mask and pulls at the jar, until `answer` is there. Then he hears the contract's word for it. */
  thief(who, answer = pause(1.3)) {
    return this.act(async () => {
      const bust = this.busts.get(who);
      if (!bust) return answer;
      const [x, y] = bust.spot;
      const place = bust.node.getAttribute("transform");
      this.at.people.append(bust.node); // in front of the others
      bust.mask.setAttribute("opacity", 1);
      const [dx, dy] = [(x < 240 ? 158 : 322) - x, 232 - y];
      const jump = (t) => ({ transform: `translate(${dx * t}px, ${dy * t - 60 * 4 * t * (1 - t)}px)` });
      await play(bust.node.firstElementChild, [0, 0.3, 0.6, 1].map((t) => scaled(jump(t), place)), 0.5, "linear");
      bust.node.setAttribute("transform", place.replace(/translate\([^)]*\)/, `translate(${x + dx} ${y + dy})`));
      let pulling = true;
      const side = x < 240 ? -1 : 1;
      Promise.resolve(answer).catch(() => {}).finally(() => (pulling = false));
      do {
        await Promise.all([
          play(this.at.shake, [0, 8, 2, 10, 0].map((d) => ({ transform: `translate(${side * d}px, ${-d / 2}px)` })), 0.6),
          play(bust.body, [0, 6, 0, 8, 0].map((d) => ({ transform: `translate(${side * d}px, 0) rotate(${side * d}deg)` })), 0.6),
          pause(0.3),
        ]);
      } while (pulling);
      this.stamp("NO", "#ff5a36", 1.7);
      await pause(0.25);
      await play(bust.body, [{ transform: "none" }, { transform: `translate(${side * 60}px, 60px) rotate(${side * 220}deg)` }], 0.5, "ease-in");
      bust.node.setAttribute("transform", place);
      bust.mask.setAttribute("opacity", 0);
      await pause(1.2);
    });
  }

  /** The pool shuts, and what was in it comes back. */
  closed() {
    return this.act(async () => {
      this.at.pool.setAttribute("opacity", 1);
      this.at.shutter.setAttribute("opacity", 1);
      await play(this.at.pool, [0, -6, 6, -4, 0].map((x) => ({ transform: `translate(${x}px, 0)` })), 0.4);
      await pause(0.8);
      this.at.work.setAttribute("opacity", 0);
      await this.fly(POOL, [240, 70], 8);
      await this.stamp("HOME", "#6ee7a0", 1.6);
      this.paint();
    });
  }
}

/** The body of a friend is drawn smaller or bigger than the stage, so the way it jumps has to be stretched. */
function scaled({ transform }, place) {
  const size = Number(/scale\(([\d.]+)\)/.exec(place)[1]);
  return { transform: transform.replace(/-?[\d.]+px/g, (length) => `${parseFloat(length) / size}px`) };
}

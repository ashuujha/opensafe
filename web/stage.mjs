// The stage: a safe, a stall for the chosen pool, and a robot thief. It acts out what the contract answered, and
// it decides nothing. You can drag the money out of the safe: dropping it on the stall presses the real button.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);
const stage = $("stage");

// Everything that moves is a number in here. A tween changes the numbers, and `paint` draws them.
const at = {
  robot: { x: 0, y: 0, spin: 0, run: 0, reach: 0 },
  money: { x: 0, y: 0, tilt: 0 },
  stall: { y: 0, squash: 0, jolt: 0 },
  sign: 0,
  bell: 0,
  shut: 0,
  glove: 0,
  quake: 0,
  stars: 0,
  siren: 0,
  shutter: 0,
  zzz: 0,
};
const SAFE = [319, 212];
const STALL = [86, 226];

const inOut = (t) => t * t * (3 - 2 * t);
const out = (t) => 1 - (1 - t) ** 3;
const into = (t) => t ** 3;
const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const mix = (a, b, t) => a + (b - a) * t;
const wait = (ms) => new Promise((done) => setTimeout(done, calm ? 0 : ms));

/** Calls `draw` with 0 to 1 over some time. It always ends at 1, also in a tab that nobody looks at. */
function tween(ms, draw, ease = inOut) {
  if (calm || document.hidden) {
    draw(1);
    paint(0);
    return Promise.resolve();
  }
  return new Promise((done) => {
    const start = performance.now();
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      draw(1);
      done();
    };
    const step = (now) => {
      if (over) return;
      const t = (now - start) / ms;
      if (t >= 1) return end();
      draw(ease(Math.max(0, t)));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(end, ms + 400);
  });
}
function to(what, goal, ms, ease) {
  const from = Object.fromEntries(Object.keys(goal).map((key) => [key, what[key]]));
  return tween(ms, (t) => Object.keys(goal).forEach((key) => (what[key] = mix(from[key], goal[key], t))), ease);
}

// One act at a time: a second one waits until the first is over.
let playing = Promise.resolve();
const act = (job) => (playing = playing.then(job).catch(() => {}));

// ---------------------------------------------------------------------------------------- the drawing

const LAMPS = 6;
$("s-lamps").innerHTML = Array.from({ length: LAMPS }, (_, i) => `<circle cx="${244 + i * 29}" cy="${115 - i * 1.4}" r="9" />`).join("");
const lamps = [...$("s-lamps").children];
const light = (index, state) => lamps[index].setAttribute("class", state);
const dark = () => lamps.forEach((_, index) => light(index, ""));

const MOUTHS = { sly: "M556 149Q576 156 594 146", happy: "M552 145Q576 166 598 142", sad: "M556 154Q576 140 596 151", oh: "M568 149Q576 140 584 148 578 158 568 149" };
const mouth = (name) => $("s-mouth").setAttribute("d", MOUTHS[name]);
const sign = (text) => ($("s-signtext").textContent = text);

const eyes = { x: 0, y: 0 };
let clock = 0;

function paint(now) {
  clock = now / 1000;
  const sway = calm ? 0 : 1;
  const { robot, money, stall } = at;
  const hop = robot.run ? -Math.abs(Math.sin(clock * 14)) * 13 * robot.run : Math.sin(clock * 2.4) * 2.5 * sway;
  $("s-robot").setAttribute("transform", `translate(${robot.x} ${robot.y + hop}) rotate(${robot.spin} 577 230)`);
  const stride = Math.sin(clock * 14) * 26 * robot.run;
  $("s-leg1").setAttribute("transform", `translate(0 ${robot.run ? 0 : -hop}) rotate(${stride} 550 268)`);
  $("s-leg2").setAttribute("transform", `translate(0 ${robot.run ? 0 : -hop}) rotate(${-stride} 606 266)`);
  $("s-arm").setAttribute("transform", `rotate(${Math.sin(clock * 3.1) * 5 * sway + robot.reach} 526 192)`);
  $("s-antenna").setAttribute("transform", `rotate(${Math.sin(clock * 5) * 7 * sway} 572 88)`);
  $("s-pupils").setAttribute("transform", `translate(${eyes.x} ${eyes.y})`);
  const blink = !calm && clock % 3.7 < 0.13 ? 0.1 : 1;
  $("s-eyes").setAttribute("transform", `translate(0 ${118 * (1 - blink)}) scale(1 ${blink})`);
  $("s-stars").setAttribute("opacity", at.stars);
  [...$("s-stars").children].forEach((star, i) => {
    const turn = clock * 4 + (i * Math.PI * 2) / 3;
    star.setAttribute("transform", `translate(${574 + Math.cos(turn) * 74} ${72 + Math.sin(turn) * 18}) scale(${0.8 + Math.sin(turn) * 0.3})`);
  });

  $("s-money").setAttribute("transform", `translate(${SAFE[0] + money.x} ${SAFE[1] + money.y + Math.sin(clock * 2) * 3 * sway}) rotate(${money.tilt})`);
  const far = Math.hypot(money.x, money.y);
  $("s-band").setAttribute("d", held && far > 12 ? `M${SAFE.join(" ")}L${SAFE[0] + money.x} ${SAFE[1] + money.y}` : "");
  $("s-stall").setAttribute(
    "transform",
    `translate(${stall.jolt * Math.sin(clock * 60) * 7} ${stall.y}) translate(85 342) scale(${1 + stall.squash * 0.12} ${1 - stall.squash * 0.12}) translate(-85 -342)`,
  );
  $("s-bell").setAttribute("transform", `rotate(${Math.sin(clock * 22) * 26 * at.bell} 88 68)`);
  $("s-shutter").setAttribute("transform", `translate(0 ${-190 * (1 - at.shutter)}) rotate(${-2 * at.shutter} 86 230)`);
  $("s-shutter").setAttribute("opacity", at.shutter > 0.02 ? 1 : 0);
  [...$("s-zzz").children].forEach((letter, i) => {
    const t = (clock * 0.42 + i / 3) % 1;
    letter.setAttribute("transform", `translate(${104 + t * 62 + Math.sin(t * 7) * 7} ${196 - t * 118}) scale(${0.5 + t * 0.9})`);
    letter.setAttribute("opacity", at.zzz * Math.sin(Math.PI * t));
  });
  $("s-sign").setAttribute("transform", `rotate(${Math.sin(clock * 1.7) * 1.6 * sway + at.sign} 319 86)`);
  $("s-door").setAttribute("transform", `translate(213 0) scale(${Math.max(0.001, 1 - at.shut)} 1) translate(-213 0)`);
  $("s-shut").setAttribute("transform", `translate(228 0) scale(${Math.max(0.001, at.shut)} 1) translate(-228 0)`);
  $("s-shut").setAttribute("opacity", at.shut > 0.02 ? 1 : 0);

  const reach = 8 + at.glove * 118;
  $("s-glove").setAttribute("opacity", at.glove > 0.02 ? 1 : 0);
  $("s-spring").setAttribute("d", `M412 196${Array.from({ length: 8 }, (_, i) => `L${412 + ((i + 0.5) * reach) / 8} ${196 + (i % 2 ? 15 : -15)}`).join("")}L${412 + reach} 196`);
  $("s-fist").setAttribute("transform", `translate(${412 + reach} 196)`);

  $("s-beam").setAttribute("fill", at.siren && Math.sin(clock * 26) > 0 ? "#fff" : "#ff7c5c");
  $("s-all").setAttribute("transform", at.quake ? `translate(${Math.sin(clock * 90) * 9 * at.quake} ${Math.cos(clock * 77) * 6 * at.quake})` : "");
  $("s-long").setAttribute("transform", `rotate(${(clock * 40) % 360} 462 24)`);
  $("s-short").setAttribute("transform", `rotate(${(clock * 3.3) % 360} 462 24)`);
}

let seen = true;
new IntersectionObserver(([entry]) => (seen = entry.isIntersecting)).observe(stage);
function frame(now) {
  if (seen) paint(now);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------------------------------ speaking

/** A speech bubble. `who` is "safe" (it talks to the stall, on the left) or "robot" (on the right). */
function say(who, text) {
  const lines = text.length > 18 ? halves(text) : [text];
  const width = Math.max(...lines.map((line) => line.length)) * 13.4 + 40;
  const height = 24 + lines.length * 32;
  const left = who === "robot" ? 748 - width : 8;
  const top = -52;
  const tail = who === "robot" ? left + width - 90 : left + width - 60;
  const low = top + height;
  $("s-shape").setAttribute("d", `M${left} ${top + 4}L${left + width} ${top}L${left + width - 3} ${low}H${tail + 18}L${who === "robot" ? tail - 8 : tail + 34} ${low + 24}L${tail - 8} ${low}L${left + 3} ${low + 3}Z`);
  $("s-says").replaceChildren(
    ...lines.map((line, index) => {
      const span = document.createElementNS("http://www.w3.org/2000/svg", "tspan");
      span.setAttribute("x", left + width / 2);
      span.setAttribute("y", top + 38 + index * 32);
      span.textContent = line;
      return span;
    }),
  );
  $("s-bubble").setAttribute("opacity", 1);
  const [x, y] = [tail, low];
  return tween(180, (t) => $("s-bubble").setAttribute("transform", `translate(${x} ${y}) scale(${mix(0.5, 1, t)}) translate(${-x} ${-y})`), back);
}
const hush = () => $("s-bubble").setAttribute("opacity", 0);
function halves(text) {
  const words = text.split(" ");
  let best = 1;
  for (let cut = 1; cut < words.length; cut++) {
    const longest = (n) => Math.max(words.slice(0, n).join(" ").length, words.slice(n).join(" ").length);
    if (longest(cut) < longest(best)) best = cut;
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

/** Notes fly along an arc, one after another. */
function notes(from, goal, count = 7) {
  if (calm) return Promise.resolve();
  const flights = Array.from({ length: count }, async (_, index) => {
    await wait(index * 90);
    const note = document.createElementNS("http://www.w3.org/2000/svg", "use");
    note.setAttribute("href", "#bill");
    $("s-fly").append(note);
    const spin = (index % 2 ? 1 : -1) * (200 + index * 30);
    await tween(620, (t) => {
      const lift = -150 * 4 * t * (1 - t);
      note.setAttribute("transform", `translate(${mix(from[0], goal[0], t)} ${mix(from[1], goal[1], t) + lift}) rotate(${spin * t}) scale(${mix(0.9, 0.7, t)})`);
    });
    note.remove();
    if (goal === STALL) at.stall.squash = 1;
    await to(at.stall, { squash: 0 }, 160, out);
  });
  return Promise.all(flights);
}

// --------------------------------------------------------------------------------------------- the acts

const WARES = {
  steady: '<text x="86" y="244" class="cut" font-size="66">%</text>',
  old: '<g transform="rotate(-3 86 224)"><path fill="#1a1110" d="M40 198L132 194 133 214 41 218ZM40 232L132 228 133 248 41 252Z"/></g>',
  sunny: '<g fill="#ff5a36" stroke="#1a1110" stroke-width="5"><g stroke-linecap="round"><path d="M86 176V188M86 254V266M41 221H53M119 221H131M54 189L62 197M110 245L118 253M118 189L110 197M62 245L54 253"/></g><circle cx="86" cy="221" r="24"/></g>',
  better: '<path fill="#1a1110" d="M86 182L124 220H102V262H70V220H48Z"/>',
  worthless: '<g transform="rotate(-8 86 224)"><path fill="#ff5a36" stroke="#1a1110" stroke-width="5" d="M42 200L130 196 132 244 44 248Z"/><text x="87" y="235" class="cut" font-size="36">FREE</text></g>',
  freeHands: '<circle cx="86" cy="222" r="36" fill="#fff" stroke="#1a1110" stroke-width="6"/><circle cx="74" cy="214" r="5"/><circle cx="98" cy="213" r="5"/><path fill="none" stroke="#1a1110" stroke-width="5" stroke-linecap="round" d="M66 230Q86 250 106 228"/>',
  other: '<text x="86" y="248" class="cut" font-size="78">?</text>',
};
let shown;

/** Another stall drops onto the stage. */
export const stall = (key, name) =>
  act(async () => {
    if (shown === key) return;
    const first = !shown;
    shown = key;
    dark();
    hush();
    sign("OPEN");
    if (!first) await to(at.stall, { y: -480 }, 200, into);
    at.stall.y = -480;
    $("s-name").textContent = name.toUpperCase();
    $("s-name").setAttribute("font-size", name.length > 8 ? 29 : 34);
    $("s-ware").innerHTML = WARES[key] ?? WARES.other;
    await to(at.stall, { y: 0 }, 260, into);
    at.stall.squash = 1;
    at.quake = 0.3;
    await Promise.all([to(at.stall, { squash: 0 }, 260, back), to(at, { quake: 0 }, 200)]);
  });

/** Shows the savings behind the counter of the stall that has them. */
export const stock = (here) => $("s-stock").setAttribute("opacity", here ? 1 : 0);

/** One question goes to the stall. Its lamp turns green, or red for the answer that stops everything. */
export const question = (number, text, good, quick) =>
  act(async () => {
    if (number === 1) dark();
    light(number - 1, "asking");
    if (!quick) await say("safe", text);
    await wait(quick ? 70 : 430);
    light(number - 1, good ? "good" : "bad");
  });

/** All six answers were good. */
export const passed = () =>
  act(async () => {
    sign("YES");
    mouth("happy");
    await say("safe", "Six good answers.");
    at.sign = 14;
    await to(at, { sign: 0 }, 500, back);
    wait(1600).then(() => act(calmDown));
  });

/** The stall gave a wrong answer: it rattles, and the sign flips. */
export const failed = () =>
  act(async () => {
    sign("NO");
    mouth("sad");
    at.stall.jolt = 1;
    at.sign = -16;
    await Promise.all([to(at.stall, { jolt: 0 }, 500, out), to(at, { sign: 0 }, 500, back)]);
    wait(1600).then(() => act(calmDown));
  });

async function calmDown() {
  hush();
  mouth("sly");
  sign("OPEN");
}

/** While a call is on its way: the robot points, and the lamps run. */
let waiting;
export function pointing() {
  act(() => say("robot", "That one pays more!"));
  at.robot.reach = 26;
  let step = 0;
  dark();
  waiting = setInterval(() => {
    lamps.forEach((_, index) => light(index, index === step % LAMPS ? "asking" : ""));
    step++;
  }, 130);
}
export function answered() {
  clearInterval(waiting);
  at.robot.reach = 0;
  dark();
}

/** The robot grabs the money and runs. It does not get far. */
export const caught = () =>
  act(async () => {
    hush();
    const { robot, money } = at;
    mouth("happy");
    robot.run = 1;
    await to(robot, { x: -128 }, 330, inOut);
    money.x = 0;
    await Promise.all([to(robot, { x: 6 }, 430, into), to(money, { x: 128, y: -8, tilt: 10 }, 430, into)]);
    robot.run = 0;
    sign("NO");
    mouth("oh");
    at.siren = 1;
    await to(at, { glove: 1 }, 110, out);
    at.quake = 1;
    at.stars = 1;
    mouth("sad");
    const fall = tween(620, (t) => {
      robot.x = mix(6, 34, out(t));
      robot.y = -120 * 4 * t * (1 - t);
      robot.spin = mix(0, 360, t);
    });
    const home = tween(420, (t) => {
      money.x = mix(128, 0, t);
      money.y = -110 * 4 * t * (1 - t);
      money.tilt = mix(10, -360, t);
    }).then(async () => {
      money.tilt = 0;
      await to(at, { shut: 1 }, 110, into);
      at.quake = 1.4;
      await to(at, { quake: 0 }, 380, out);
    });
    await Promise.all([fall, home, wait(260).then(() => to(at, { glove: 0 }, 420))]);
    robot.spin = 0;
    wait(1100).then(() =>
      act(async () => {
        at.siren = 0;
        await Promise.all([to(at, { shut: 0, stars: 0 }, 420, back), to(robot, { x: 0 }, 420)]);
        await calmDown();
      }),
    );
  });

/** The safe itself sends money to the stall. */
export const sent = () =>
  act(async () => {
    hush();
    lamps.forEach((_, index) => light(index, "good"));
    sign("YES");
    mouth("happy");
    await Promise.all([notes(SAFE, STALL), hopForJoy()]);
    await calmDown();
  });
async function hopForJoy() {
  for (let i = 0; i < 2; i++) await tween(360, (t) => (at.robot.y = -46 * 4 * t * (1 - t)));
  at.robot.y = 0;
}

/** Nothing moved, and that is fine. */
export const full = () =>
  act(async () => {
    await say("safe", "Full for now.");
    await wait(900);
    await calmDown();
  });

/** The bell rings, and the money comes home. */
export const home = (some) =>
  act(async () => {
    hush();
    at.bell = 1;
    await wait(300);
    if (some) await notes(STALL, SAFE);
    await to(at, { bell: 0 }, 500);
  });

/** The three robots of the show wear their own colours. Without a name it is the thief again. */
const CLOTHES = { Greedy: ["#ffd84d", 1], Gullible: ["#ffb3c7", 1], Careful: ["#6ee7a0", 0] };
export const dress = (name) =>
  act(async () => {
    const [skin, mask] = CLOTHES[name] ?? ["#a8dcf0", 1];
    if ($("s-face").getAttribute("fill") === skin) return;
    await to(at.robot, { x: 260 }, 200, into);
    $("s-face").setAttribute("fill", skin);
    $("s-mask").setAttribute("opacity", mask ? 1 : 0.14);
    $("s-sack").parentNode.dataset.robot = name ?? "";
    await to(at.robot, { x: 0 }, 300, back);
  });
export const shout = (text) => act(() => say("robot", text));

/** The money sleeps in the stall, or wakes up. */
export const snooze = (on) =>
  act(async () => {
    if (on) {
      sign("OPEN");
      mouth("sly");
    }
    await to(at, { zzz: on ? 1 : 0 }, on ? 500 : 160);
  });

/** Somebody closes the stall while the money is inside. The robot thinks that he has won. */
export const slammed = () =>
  act(async () => {
    hush();
    dark();
    mouth("happy");
    at.siren = 1;
    await to(at, { shutter: 1 }, 170, into);
    at.quake = 1.3;
    stock(true);
    light(5, "bad");
    say("robot", "Got you!");
    await Promise.all([to(at, { quake: 0 }, 450, out), hopForJoy()]);
  });

/** The bell rings, the shutter gives way, and all of the money comes home. */
export const saved = () =>
  act(async () => {
    hush();
    at.bell = 1;
    mouth("oh");
    await to(at, { shutter: 0.35 }, 160, back);
    await notes(STALL, SAFE, 11);
    stock(false);
    at.siren = 0;
    mouth("sad");
    at.stars = 1;
    sign("SAFE");
    at.sign = 14;
    await Promise.all([to(at, { bell: 0, shutter: 1, sign: 0 }, 420, out), say("safe", "Everything is home.")]);
    wait(1500).then(() => act(async () => {
      at.stars = 0;
      hush();
    }));
  });

/** Takes away what is left of a closed stall. */
export const cleared = () => act(() => to(at, { shutter: 0, zzz: 0 }, 200));

/** The bell rang for nothing: the safe looked for itself. */
export const silent = () =>
  act(async () => {
    at.bell = 1;
    await say("safe", "All is well.");
    await to(at, { bell: 0 }, 900);
    await calmDown();
  });

/** The meter is read: the stall gives a nod. */
export const nod = () =>
  act(async () => {
    at.stall.squash = 1;
    await to(at.stall, { squash: 0 }, 400, back);
  });

// ------------------------------------------------------------------------------------- playing with it

const point = ({ clientX, clientY }) => new DOMPoint(clientX, clientY).matrixTransform(stage.getScreenCTM().inverse());

addEventListener(
  "pointermove",
  (event) => {
    const { x, y } = point(event);
    const [dx, dy] = [x - 574 - at.robot.x, y - 118];
    const far = Math.hypot(dx, dy) || 1;
    eyes.x = (dx / far) * Math.min(6, far / 20);
    eyes.y = (dy / far) * Math.min(6, far / 20);
  },
  { passive: true },
);

let held = false;
$("s-money").addEventListener("pointerdown", (event) => {
  if ($("carry").disabled || at.shut) return;
  held = true;
  $("s-money").setPointerCapture(event.pointerId);
  $("s-money").classList.add("held");
  mouth("oh");
});
$("s-money").addEventListener("pointermove", (event) => {
  if (!held) return;
  const { x, y } = point(event);
  at.money.x = x - SAFE[0];
  at.money.y = y - SAFE[1];
  at.money.tilt = at.money.x / 14;
  at.stall.squash = overStall() ? 0.6 : 0;
});
const overStall = () => SAFE[0] + at.money.x < 190 && SAFE[1] + at.money.y > 60;
function letGo() {
  if (!held) return;
  const dropped = overStall();
  held = false;
  at.stall.squash = 0;
  mouth("sly");
  $("s-money").classList.remove("held");
  springHome();
  if (dropped) $("carry").click();
}
$("s-money").addEventListener("pointerup", letGo);
$("s-money").addEventListener("pointercancel", letGo);

/** Let go of the money anywhere, and it snaps back into the safe like a rubber band. */
function springHome() {
  const { x, y, tilt } = at.money;
  tween(700, (t) => {
    const pull = t === 1 ? 0 : Math.exp(-6 * t) * Math.cos(t * 17);
    Object.assign(at.money, { x: x * pull, y: y * pull, tilt: tilt * pull });
  }, (t) => t);
}

// ----------------------------------------------------------------------------------------- the opening

if (calm) paint(0);
else {
  at.shut = 1;
  at.robot.x = 300;
  at.robot.run = 1;
  requestAnimationFrame(frame);
  act(async () => {
    await wait(250);
    await Promise.all([to(at, { shut: 0 }, 500, back), to(at.robot, { x: 0 }, 800, out)]);
    at.robot.run = 0;
  });
}

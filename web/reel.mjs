// "How it works" as a small moving picture: four scenes in sixteen seconds, round and round. The four buttons
// under it jump to a scene. Without motion it stands still on the scene that was chosen.
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = (id) => document.getElementById(id);
const LOOP = 16;
const SCENES = [
  [0, "A stranger may only point. They sign nothing, and they hold nothing."],
  [3.6, "The safe asks the pool six questions itself. One wrong answer, and nothing moves."],
  [7.6, "Then it moves a little more each week, and counts every dollar. A fifth stays home."],
  [12, "When an answer goes wrong later, anyone can ring the bell, and the money comes home."],
];
const ease = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

$("r-pips").innerHTML = Array.from({ length: 6 }, (_, i) => `<circle id="r-pip${i}" cx="${628 + i * 27}" cy="210" r="9" />`).join("");
$("r-coins").innerHTML = Array.from({ length: 5 }, (_, i) => `<circle id="r-coin${i}" cy="210" r="8" />`).join("");

function draw(t) {
  const scene = SCENES.findLastIndex(([start]) => t >= start);
  $("reelcap").textContent = SCENES[scene][1];
  [...$("reelsteps").children].forEach((button, index) => button.classList.toggle("on", index === scene));

  $("r-say").style.opacity = ease((t - 0.5) / 0.4) * (1 - ease((t - 7.2) / 0.4));
  for (let i = 0; i < 6; i++) {
    const asked = ease((t - 3.9 - i * 0.5) / 0.25);
    const pip = $(`r-pip${i}`);
    pip.style.opacity = ease((t - 3.6) / 0.3) * (1 - ease((t - 15.4) / 0.4));
    pip.setAttribute("class", asked > 0.5 ? "yes" : "");
  }
  // Eight weeks of moving: a tenth more each week, up to four fifths. Then the bell, and everything comes back.
  const weeks = Math.min(8, Math.max(0, (t - 7.9) / 0.45));
  const moving = Math.floor(weeks) + ease((weeks % 1) * 1.8);
  const home = ease((t - 13) / 1.6);
  const away = Math.min(0.8, moving * 0.1) * (1 - home);
  $("r-fill").setAttribute("y", 134 + 152 * away);
  $("r-fill").setAttribute("height", 152 * (1 - away));
  $("r-pfill").setAttribute("y", 304 - 188 * away);
  $("r-pfill").setAttribute("height", 188 * away);
  const going = t > 7.9 && t < 11.6;
  const coming = t > 13 && t < 14.6;
  for (let i = 0; i < 5; i++) {
    const along = (t * 0.9 + i / 5) % 1;
    const coin = $(`r-coin${i}`);
    coin.style.opacity = going || coming ? Math.sin(along * Math.PI) : 0;
    coin.setAttribute("cx", 610 + 170 * (coming ? 1 - along : along));
  }
  const ringing = t > 12.2 && t < 14.4;
  $("r-bell").style.opacity = ease((t - 12) / 0.3) * (1 - ease((t - 15.4) / 0.4));
  $("r-bell").setAttribute("transform", `rotate(${ringing ? Math.sin(t * 24) * 14 : 0} 870 10)`);
  $("r-tank").setAttribute("class", t > 12 && t < 15.6 ? "tank wrong" : "tank");
}

let from = performance.now();
let seen = false;
const time = () => ((performance.now() - from) / 1000) % LOOP;
$("reelsteps").addEventListener("click", ({ target }) => {
  if (target.dataset.at === undefined) return;
  // A little way into the scene, so that the still picture shows what the scene is about.
  from = performance.now() - (Number(target.dataset.at) + (calm ? 3.2 : 0)) * 1000;
  draw(time());
});
new IntersectionObserver(([entry]) => (seen = entry.isIntersecting)).observe($("reel"));
function frame() {
  if (seen) draw(time());
  requestAnimationFrame(frame);
}
draw(calm ? 10.8 : 0);
if (!calm) requestAnimationFrame(frame);

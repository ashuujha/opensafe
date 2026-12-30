import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
const web = spawn("node", ["scripts/serve.mjs"], { stdio: "ignore" });
await new Promise((d) => setTimeout(d, 5000));
const run = (file) => new Promise((done) => {
  const p = spawn("node", [file], { env: { ...process.env, CHANNEL: "chrome" } });
  for (const s of [p.stdout, p.stderr]) s.on("data", (d) => String(d).split("\n").filter(Boolean).forEach((l) => console.log("OUT " + l)));
  p.on("exit", done);
});
const code = await run("scripts/look-pot.mjs");
web.kill();
execFileSync("pip", ["install", "-q", "--break-system-packages", "pillow"], { stdio: "ignore" });
execFileSync("python3", ["-c", `import glob
from PIL import Image
for f in glob.glob('look/pot-[0-9]*.png'):
  i=Image.open(f).convert('RGB'); i.thumbnail((1400,2400)); i.save(f[:-3]+'jpg',quality=78)`], { stdio: "inherit" });
for (const f of fs.readdirSync("look").filter((f) => f.endsWith(".jpg"))) {
  const t = fs.readFileSync("look/" + f).toString("base64");
  for (let i = 0; i < t.length; i += 8000) console.log(`PIC ${f} ${t.slice(i, i + 8000)}`);
}
process.exit(code);

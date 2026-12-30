// Would the tests notice if a guard were missing? This switches off every guard of the safe, one at a time, in a
// copy of the project, and runs all tests each time. At least one of them has to fail. It takes about twenty minutes.
// `npm run guards -- 14 25` tries only these two.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const GUARDS = {
  "questions.rs": [
    ["if !known_maker(e, rules, place) {", "if false {"],
    ["config.oracle != rules.feed", "false"],
    ["return Some(Refusal::StrangeCoin);", "continue;"],
    ["coin.c_factor > allowed.c_factor", "false"],
    ["coin.l_factor > allowed.l_factor", "false"],
    ["coin.max_util > limits.full", "false"],
    ["coin.r_three < limits.dear", "false"],
    ["config.bstop_rate > limits.cut", "false"],
    ["if !tied_hands(e, rules, &pool.get_admin()) {", "if false {"],
    ["Ok(_) => return Some(Refusal::RulesCanChange),", "Ok(_) => {}"],
    ["error.get_code() == NOT_YET", "error.get_code() == 9999"],
    ["coins.iter().chain(listed.iter()).chain(hint)", "coins.iter().chain(listed.iter()).chain(hint.filter(|_| false))"],
    ["coins.iter().chain(listed.iter()).chain(hint)", "coins.iter().chain(hint)"],
    ["if all.len() > MANY {", "if false {"],
    ["Ok(Ok(status)) if status <= OPEN => None", "Ok(Ok(_)) => None"],
  ],
  "money.rs": [
    ["if now > from.time + STALE_WEEKS * week {", "if from.time == 0 {"],
    ["if now >= window.new.time + week {", "if now > window.new.time {"],
    ["let amount = if owed > 0 { amount.min(free) } else { amount };", "let _ = free;"],
  ],
  "books.rs": [
    ["if meter < books.meter {", "if false {"],
    ["let gain = grown - anyway - books.short;", "let gain = grown - 0 * anyway - books.short;"],
    ["let gain = grown - anyway - books.short;", "let gain = grown - anyway;"],
    ["make_up(&mut books, rules.limits.fee, -gain, all)", "-gain"],
    ["if shares * all / books.total < amount - amount / 1_000_000 - 1 {", "if false {"],
    ["if !e.storage().persistent().has(&key) {", "if true {"],
    ["if all + amount > roof(e, rules) {", "if false {"],
    ["rules.limits.roof + rules.limits.rise * weeks as i128", "rules.limits.roof + 0 * weeks as i128"],
    ["if e.ledger().timestamp() >= from =>", "if e.ledger().timestamp() >= from || true =>"],
  ],
  "lib.rs": [
    ["shares <= 0 || shares > books::shares_of(&e, &who)", "false"],
    ["(amount * books.loose / all).max(books.loose - keeps)", "(amount * books.loose / all).max(0 * keeps)"],
    ["(amount * books.loose / all).max(books.loose - keeps)", "0i128.max(books.loose - keeps)"],
    ["books.part = away * WHOLE / after;", "books.part = WHOLE;"],
    ["if books.loose - before < from_place {", "if false {"],
    ["if !questions::known_maker(&e, &rules, &place) {", "if false {"],
    ["Some(seen) if now >= seen.new.time + rules.limits.week", "Some(seen) if now > seen.new.time"],
    ["questions::ask(&e, &rules, &to, None) {", "questions::ask(&e, &rules, &to, None).filter(|_| false) {"],
    ["limits.most.min(limits.step * weeks)", "limits.most.min(limits.step * weeks * 100)"],
    ["if goal * WHOLE > (others + goal) * limits.room {", "if false {"],
    ["let there = there * part / WHOLE * part / WHOLE;", "let there = there + 0 * part;"],
    ["let remembered = if now < books.base_until { books.base } else { 0 };", "let remembered = 0;"],
    ["(here, (here + limits.margin) * away)", "(here, 0 * here * away)"],
    ["if there * goal < bar {", "if false {"],
    ["if books.place.is_some() {", "if false {"],
    ["if after + DUST < before {", "if false {"],
    ["if !broken && !(ours && (wrong.is_some() || pays_nothing())) {", "if !broken && !ours && pays_nothing() {"],
    ["if books.helper == Some(who.clone()) { 0 } else { at_risk / 2 }", "at_risk / 2"],
    ["books::set_free(&e, &who, reward);", "let _ = &who;"],
    ["books.total -= at_risk - reward;", ""],
    ["books.short = 0; // what another place lost is not this helper's fault", ""],
    ["e.storage().persistent().remove(&Key::Window(place.clone()));", ""],
    ["now >= books.turn + rules.limits.pay_lock", "now >= books.turn"],
    ["None => (remembered, limits.floor * goal),", "None => (remembered, 0),"],
    ["if questions::listed(&e, &rules.feed).is_none() {", "if false {"],
    ["if away * WHOLE <= (others + away) * (room * FAR / 10) {", "if false {"],
    ["if away * WHOLE <= (others + away) * (room * FAR / 10) {", "if away * WHOLE <= (others + away) * room {"],
    ["away - others * room / (WHOLE - room)", "away - 0 * others * room / (WHOLE - room)"],
    ["if books.loose == loose {", "if false {"],
  ],
  "types.rs": [
    ["self.roof >= SEED && self.rise >= 0", "true"],
  ],
};

const root = fileURLToPath(new URL("..", import.meta.url));
const copy = mkdtempSync(`${tmpdir()}/opensafe-guards-`);
const skip = /\/(node_modules|site|\.git|target\/debug)$/;
cpSync(root, copy, { recursive: true, filter: (path) => !skip.test(path) });

/** Runs all tests in the copy, and returns the names of those that failed. */
function failures() {
  const args = ["test", "-p", "attacks", "--no-fail-fast"];
  const env = { ...process.env, STEPS: "250" };
  const run = spawnSync("cargo", args, { cwd: copy, env, encoding: "utf8", maxBuffer: 1e9 });
  const names = [...run.stdout.matchAll(/^test (\S+) \.\.\. FAILED/gm)].map((match) => match[1]);
  if (run.status !== 0 && names.length === 0) throw new Error(run.stderr.slice(-2000));
  return names;
}

if (failures().length) throw new Error("the tests fail before anything is switched off");
const only = process.argv.slice(2).map(Number);
const all = Object.entries(GUARDS).flatMap(([file, guards]) => guards.map((guard) => [file, ...guard]));
let missed = 0;
let tried = 0;
for (const [index, [file, guard, without]] of all.entries()) {
  if (only.length && !only.includes(index + 1)) continue;
  const path = `${copy}/contracts/opensafe/src/${file}`;
  const code = readFileSync(path, "utf8");
  if (!code.includes(guard)) throw new Error(`${file} has no "${guard}" any more`);
  writeFileSync(path, code.replace(guard, without));
  const names = failures();
  writeFileSync(path, code);
  tried++;
  if (!names.length) missed++;
  console.log(`${String(index + 1).padStart(2)}  ${names.length ? "noticed" : "MISSED "}  ${guard}  ${names.slice(0, 2).join(", ")}`);
}
console.log(`\n${tried} guards switched off one at a time, ${missed} not noticed.`);
process.exit(missed ? 1 : 0);

// Would the tests notice if a guard were missing? This switches off every guard of the safe and of the pots, one at a
// time, in a copy of the project, and runs the tests each time. At least one of them has to fail. It takes about half an
// hour. `npm run guards -- 14 25` tries only these two, and `npm run guards -- pot` only those of the pots.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const SAFE = {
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
    ["coins.iter().chain(hint)", "coins.iter().chain(hint.filter(|_| false))"],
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
  ],
};

const signed = (head) => [`${head} {\n        who.require_auth();`, `${head} {`];
// Missing here: the signatures of `make`, `enter` and `put`, because the dollar asks for the same one, and the last look
// at what the safe has paid out, because it always pays enough.
const POT = {
  "lib.rs": [
    signed("pub fn take(e: Env, id: u32, who: Address, shares: i128) -> i128"),
    signed("pub fn ask(e: Env, id: u32, who: Address, to: Address, amount: i128, what: String) -> bool"),
    signed("pub fn yes(e: Env, id: u32, who: Address, number: u32) -> bool"),
    signed("pub fn no(e: Env, id: u32, who: Address, number: u32)"),
    signed("pub fn lock(e: Env, id: u32, who: Address, locked: bool)"),
    ["if pot.locked {", "if false {"],
    ["e.crypto().ed25519_verify(&pot.door, &words, &pass);", "let _ = (&words, &pass);"],
    ["(e.current_contract_address(), id, who.clone()).to_xdr(&e)", "(e.current_contract_address(), id, pot.members.get_unchecked(1).who).to_xdr(&e)"],
    ["if seat(&pot, &who).is_some() {", "if false {"],
    ["if shares <= 0 || shares > me.shares {", "if shares <= 0 {"],
    ["if shares <= 0 || shares > me.shares {", "if shares > me.shares {"],
    ["pot.members.set(at, me);\n        changed(&e, &mut pot);", "pot.members.set(at, me);"],
    ["if amount <= 0 {\n            panic_with_error!(&e, No::TooSmall);", "if false {\n            panic_with_error!(&e, No::TooSmall);"],
    ["changed(&e, &mut pot);\n        pot.bills += 1;", "pot.bills += 1;"],
    ["if pot.bill.first().map(|bill| bill.number) != Some(number) {", "if pot.bill.is_empty() {"],
    ["None => panic_with_error!(e, No::NotInThisPot),", "None => (0, pot.members.get_unchecked(0)),"],
    ["if text.is_empty() || text.len() > most {", "if text.is_empty() {"],
    ["if text.is_empty() || text.len() > most {", "if text.len() > most {"],
    ["if pot.members.iter().any(|member| member.nick == nick) {", "if false {"],
    ["if pot.members.len() >= MOST {", "if false {"],
    ["if amount <= 0 {\n        panic_with_error!(e, No::TooSmall);", "if false {\n        panic_with_error!(e, No::TooSmall);"],
    [".join(&here, &amount, &here);\n    changed(e, pot);", ".join(&here, &amount, &here);"],
    [".join(&here, &amount, &here)", ".join(&here, &amount, who)"],
    ["pot.members.iter().all(|member| member.yes)", "pot.members.iter().any(|member| member.yes)"],
    ["(a * b + c - 1) / c", "a * b / c"],
    ["if bill.amount > claim {", "if false {"],
    ["if needs > all {", "if false {"],
    ["position(|member| member.shares == 0)", "position(|_| false)"],
    ["if pot.paid.len() == MEMORY {", "if false {"],
  ],
};

const root = fileURLToPath(new URL("..", import.meta.url));
const copy = mkdtempSync(`${tmpdir()}/opensafe-guards-`);
const skip = /\/(node_modules|site|\.git|target\/debug)$/;
cpSync(root, copy, { recursive: true, filter: (path) => !skip.test(path) });

/** Runs the tests in the copy, and returns the names of those that failed. Only pot.rs knows the pots. */
function failures(crate) {
  const args = ["test", "-p", "attacks", "--no-fail-fast", ...(crate === "pot" ? ["--test", "pot"] : [])];
  const env = { ...process.env, STEPS: "250" };
  const run = spawnSync("cargo", args, { cwd: copy, env, encoding: "utf8", maxBuffer: 1e9 });
  const names = [...run.stdout.matchAll(/^test (\S+) \.\.\. FAILED/gm)].map((match) => match[1]);
  if (run.status !== 0 && names.length === 0) throw new Error(run.stderr.slice(-2000));
  return names;
}

if (failures(process.argv[2]).length) throw new Error("the tests fail before anything is switched off");
const [first, ...rest] = process.argv.slice(2);
const only = first === "pot" ? rest.map(Number) : process.argv.slice(2).map(Number);
const every = (crate, files) => Object.entries(files).flatMap(([file, guards]) => guards.map((guard) => [crate, file, ...guard]));
const all = [...(first === "pot" ? [] : every("opensafe", SAFE)), ...every("pot", POT)];
let missed = 0;
let tried = 0;
for (const [index, [crate, file, guard, without]] of all.entries()) {
  if (only.length && !only.includes(index + 1)) continue;
  const path = `${copy}/contracts/${crate}/src/${file}`;
  const code = readFileSync(path, "utf8");
  if (!code.includes(guard)) throw new Error(`${file} has no "${guard}" any more`);
  writeFileSync(path, code.replace(guard, without));
  const names = failures(crate);
  writeFileSync(path, code);
  tried++;
  if (!names.length) missed++;
  console.log(`${String(index + 1).padStart(2)}  ${names.length ? "noticed" : "MISSED "}  ${guard.replace(/\s+/g, " ")}  ${names.slice(0, 2).join(", ")}`);
}
console.log(`\n${tried} guards switched off one at a time, ${missed} not noticed.`);
process.exit(missed ? 1 : 0);

// Posts what the alarm found in a public Telegram channel. The workflow "alarm" runs it after the reading is saved.
//
//   node scripts/telegram.mjs <folder> "<command that saves the folder>"    posts what is new in news.json
//   node scripts/telegram.mjs --test                                        posts one test message
//
// The bot's token comes from the environment, out of GitHub's secrets. It is part of every address that this asks,
// so no address and no error of the network is ever printed.
//
// The same news must never be posted twice. So this first writes down that the news is posted, and saves that, and only
// then posts it. If Telegram clearly says no, the note is taken back, and the next run tries again. If nobody knows
// whether the message arrived, the note stays: better no message than two. The news is on the page and in the feed anyway.
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BEGAN } from "./watch.mjs";

const PAGE = "https://ashuujha.github.io/opensafe/check.html";
const END = `All pools: ${PAGE}\nThis is no financial advice. OpenSafe never asks for a wallet or a key.`;
const MOST = 4000; // Telegram takes 4,096 letters

/** The message for some news, newest last, as people read a channel. */
export function message(news) {
  const lines = news.map(({ text }) => `• ${text}`).reverse();
  let body = lines.join("\n");
  if (body.length + END.length > MOST) body = `${body.slice(0, MOST - END.length - 60)}…\n(There is more on the page.)`;
  return `${body}\n\n${END}`;
}

/** Sends a text to a channel. Returns "sent", "refused" (it did not arrive) or "unknown", and never throws. */
export async function send(text, { token, channel, ask = fetch }) {
  try {
    const answer = await ask(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: channel, text, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(20_000),
    });
    const { ok, error_code: code, description } = await answer.json();
    if (ok === true) return { result: "sent" };
    if (ok === false && code < 500) return { result: "refused", why: `${code} ${description}` };
    return { result: "unknown", why: `Telegram answered ${answer.status}` };
  } catch (error) {
    return { result: "unknown", why: error.name }; // only the kind of error: its text may hold the address
  }
}

/** The channels that somebody has put this bot into lately, to find a name that is written wrongly. Only what is public. */
export async function channels({ token, ask = fetch }) {
  try {
    const answer = await ask(`https://api.telegram.org/bot${token}/getUpdates`, { signal: AbortSignal.timeout(20_000) });
    const { result = [] } = await answer.json();
    const seen = result.map((update) => update.my_chat_member).filter((change) => change?.chat.type === "channel");
    return seen.map(({ chat, new_chat_member: bot }) =>
      `"${chat.title}" ${chat.username ? `@${chat.username}` : "(private: it has no public name)"}, the bot is ${bot.status}, may post: ${bot.can_post_messages ?? false}`,
    );
  } catch {
    return [];
  }
}

/**
 * Posts what is new. `news` is the newest first, `until` the time of the last news that was posted, or undefined on
 * the very first run, which posts nothing old. `remember` saves such a time. Returns what happened.
 */
export async function post(news, until, remember, options) {
  const newest = news[0]?.time;
  if (until === undefined) {
    remember(newest ?? "");
    return "The first run: nothing old is posted.";
  }
  const fresh = news.filter(({ time, text }) => time > until && !text.startsWith(BEGAN));
  if (!fresh.length) return "Nothing new, so no message.";
  remember(newest);
  const { result, why } = await send(message(fresh), options);
  if (result === "sent") return `Posted ${fresh.length} news.`;
  if (result === "refused") {
    remember(until);
    return `Telegram refused the message (${why}). The next run tries again.`;
  }
  return `Nobody knows whether the message arrived (${why}). It is not sent again.`;
}

async function main([folder, save]) {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHANNEL: channel } = process.env;
  if (!token || !channel) return console.log("Telegram is not set up yet, so nothing is posted.");
  if (!/^@[A-Za-z]\w{3,}$/.test(channel)) throw new Error("TELEGRAM_CHANNEL has to look like @name");
  if (folder === "--test") {
    const text = `This is a test. Nothing happened to any pool.\n\n${END}`;
    const { result, why } = await send(text, { token, channel });
    console.log(`Test message: ${result}${why ? ` (${why})` : ""}`);
    if (result !== "sent") console.log(["The bot was put into:", ...(await channels({ token })), "(end of the list)"].join("\n"));
    process.exit(result === "sent" ? 0 : 1);
  }
  const at = `${folder}/telegram.json`;
  const { until } = existsSync(at) ? JSON.parse(readFileSync(at)) : {};
  const remember = (time) => {
    writeFileSync(at, `${JSON.stringify({ until: time })}\n`);
    execSync(save, { stdio: "inherit" }); // if this fails, nothing is posted
  };
  console.log(await post(JSON.parse(readFileSync(`${folder}/news.json`)), until, remember, { token, channel }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));

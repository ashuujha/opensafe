// The way to the Telegram channel, without Telegram. `node --test tests/telegram.test.mjs`
import assert from "node:assert/strict";
import { test } from "node:test";
import { channels, message, post, send } from "../scripts/telegram.mjs";

const TOKEN = "123456:made-up-token";
const at = (hour) => `2026-12-30T${String(hour).padStart(2, "0")}:00:00.000Z`;
const news = (...hours) => hours.map((hour) => ({ time: at(hour), text: `Pool ${hour} closed.` }));

/** A Telegram that gives these answers, one after the other. */
function telegram(...answers) {
  const sent = [];
  const ask = async (address, { body }) => {
    sent.push({ address, ...JSON.parse(body ?? "{}") });
    const answer = answers.length > 1 ? answers.shift() : answers[0];
    if (answer instanceof Error) throw answer;
    return { status: answer.error_code ?? 200, json: async () => answer };
  };
  return { sent, options: { token: TOKEN, channel: "@somewhere", ask } };
}
const YES = { ok: true };
const NO = { ok: false, error_code: 403, description: "Forbidden: bot is not a member of the channel" };

/** What the workflow remembers between two runs. */
function memory(until) {
  const saved = [];
  return { saved, remember: (time) => saved.push(time), get until() { return saved.at(-1) ?? until; } };
}

test("the first run posts nothing old", async () => {
  const { sent, options } = telegram(YES);
  const kept = memory();
  await post(news(9, 8, 7), undefined, kept.remember, options);
  assert.equal(sent.length, 0);
  assert.equal(kept.until, at(9));
});

test("no change, no message, and nothing to save", async () => {
  const { sent, options } = telegram(YES);
  const kept = memory(at(9));
  await post(news(9, 8), kept.until, kept.remember, options);
  await post([], kept.until, kept.remember, options);
  assert.equal(sent.length, 0);
  assert.equal(kept.saved.length, 0);
});

test("new news goes out once, in one message, and never again", async () => {
  const { sent, options } = telegram(YES);
  const kept = memory(at(8));
  const all = news(10, 9, 8, 7);
  await post(all, kept.until, kept.remember, options);
  await post(all, kept.until, kept.remember, options);
  await post(all, kept.until, kept.remember, options);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].chat_id, "@somewhere");
  assert.match(sent[0].text, /• Pool 9 closed\.\n• Pool 10 closed\./);
  assert.doesNotMatch(sent[0].text, /Pool 8 /);
});

test("the note is saved before the message leaves", async () => {
  const order = [];
  const ask = async () => (order.push("sent"), { status: 200, json: async () => YES });
  await post(news(9), at(8), () => order.push("saved"), { token: TOKEN, channel: "@somewhere", ask });
  assert.deepEqual(order, ["saved", "sent"]);
});

test("when the note cannot be saved, nothing is posted", async () => {
  const { sent, options } = telegram(YES);
  const broken = () => { throw new Error("the push failed"); };
  await assert.rejects(post(news(9), at(8), broken, options), /the push failed/);
  assert.equal(sent.length, 0);
});

test("when Telegram says no, the next run tries again", async () => {
  const { sent, options } = telegram(NO, YES);
  const kept = memory(at(8));
  assert.match(await post(news(9), kept.until, kept.remember, options), /refused .*Forbidden.*tries again/);
  assert.equal(kept.until, at(8));
  assert.match(await post(news(9), kept.until, kept.remember, options), /Posted 1/);
  assert.equal(sent.length, 2);
  assert.equal(kept.until, at(9));
});

test("when nobody knows whether it arrived, it is not sent twice", async () => {
  for (const doubt of [new TypeError("fetch failed"), { ok: false, error_code: 502, description: "Bad Gateway" }]) {
    const { sent, options } = telegram(doubt);
    const kept = memory(at(8));
    assert.match(await post(news(9), kept.until, kept.remember, options), /not sent again/);
    await post(news(9), kept.until, kept.remember, options);
    assert.equal(sent.length, 1);
  }
});

test("the token is in no result, whatever goes wrong", async () => {
  const leaky = new TypeError(`request to https://api.telegram.org/bot${TOKEN}/sendMessage failed`);
  for (const answer of [leaky, NO, YES]) {
    const { options } = telegram(answer);
    assert.doesNotMatch(JSON.stringify(await send("hello", options)), /made-up-token/);
  }
});

test("it can say which channels the bot is in, and names no person", async () => {
  const from = { id: 1, first_name: "Somebody" };
  const bot = { status: "administrator", can_post_messages: true };
  const change = (chat) => ({ my_chat_member: { from, chat: { type: "channel", ...chat }, new_chat_member: bot } });
  const { options } = telegram({ ok: true, result: [change({ title: "Pool news", username: "poolnews" }), change({ title: "Secret" }), { message: { from } }] });
  const said = await channels(options);
  assert.equal(said.length, 2);
  assert.match(said[0], /^"Pool news" @poolnews, the bot is administrator, may post: true$/);
  assert.match(said[1], /has no public name/);
  assert.doesNotMatch(said.join(), /Somebody|made-up-token/);
});

test("the first line of the news is no news", async () => {
  const { sent, options } = telegram(YES);
  await post([{ time: at(9), text: "The watch began. 1 of 11 pools pass." }], at(8), () => {}, options);
  assert.equal(sent.length, 0);
});

test("a long message is cut to what Telegram takes, and keeps its warning", () => {
  const long = message(Array.from({ length: 400 }, (_, i) => ({ text: `Pool number ${i} was open. Now it is closed.` })));
  assert.ok(long.length <= 4096);
  assert.match(long, /There is more on the page/);
  assert.match(long, /never asks for a wallet or a key\.$/);
});

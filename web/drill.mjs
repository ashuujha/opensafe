// What really happens in the show: every step is a call to the contracts on Stellar's test network. Nothing in here
// draws anything. The page and scripts/drill.mjs share it.
//
// The safe is the same one that everybody uses, so somebody else may play at the same time. Every step copes with that:
// it asks first how things are, and does only what is still to do.
import { Asset, Claimant, Operation, scValToNative } from "@stellar/stellar-sdk";
import { Deployed, Refused, keyOf, newAccount, sendClassic, server, sleep, trust } from "./chain.mjs";

export const PORTION = 1_000n * 10_000_000n; // what the faucet gives
const [OPEN, ON_ICE] = [0, 2]; // Blend's words: "no new loans" is what happened to its old main pool
const CLOSED = 6; // the number of the question that a closed pool fails
const NOT_NOTED = 10;

/** Three robots who want to move the money. Only the names are ours: what the safe thinks of their pools is its own. */
export const ROBOTS = [
  ["Greedy", "worthless", "Free Money"],
  ["Gullible", "freeHands", "Trust Me"],
  ["Careful", "sunny", "Sunny"],
];

export class Drill {
  constructor(record) {
    this.record = record;
    this.asker = record.people.team;
    this.keeper = keyOf(record.pools.sunny.phrase);
  }

  async find() {
    const { opensafe, pools } = this.record;
    this.safe ??= await Deployed.find(opensafe.id);
    this.pool ??= await Deployed.find(pools.sunny.id);
    this.boss ??= await Deployed.find(pools.sunny.boss);
  }
  look(name, args) {
    return this.safe.look(this.asker, name, args);
  }
  id(name) {
    return this.record.pools[name].id;
  }

  /** The careful robot gets an account, and makes sure that the pools are ready for it. */
  async prepare() {
    await this.find();
    this.robot ??= await newAccount();
    await this.reopen();
    await Promise.all(["sunny", "better"].map((name) => this.read(name).catch(() => {})));
  }

  /** The safe wants two readings of a pool's meter, a week apart, and none of them old. A week is a minute here. */
  read(name) {
    return this.safe.call(this.robot, "note", { place: this.id(name) });
  }

  /** If Sunny is closed, its public key opens it again. */
  async reopen() {
    const { status } = await this.pool.look(this.asker, "get_config");
    if (status > 1) await this.boss.call(this.keeper, "set_status", { status: OPEN });
  }

  /** $1,000 of play money goes into a pool that has closed, where it earns nothing. */
  async sleep(who, step = () => {}) {
    const id = who.publicKey();
    const { faucet, coins, pools, people } = this.record;
    step("Getting $1,000 of play money…");
    await trust(who, { asset: this.dollar(people.issuer) });
    await (await Deployed.find(faucet)).call(who, "give", { to: id });
    step("Putting it into a pool that has closed…");
    const old = await Deployed.find(pools.old.id);
    const requests = [{ request_type: 0, address: coins.usd, amount: PORTION }];
    return old.call(who, "submit", { from: id, spender: id, to: id, requests });
  }

  /** One signature: out of the closed pool, and into the safe. */
  async wake(who) {
    await this.find();
    const id = who.publicKey();
    return this.safe.call(who, "move_in", { who: id, from: this.id("old"), exit: id });
  }

  /** Asks the safe what it thinks of a pool: 0, or the number of the first question that went wrong. */
  ask(name) {
    return this.look("ask", { place: this.id(name), hint: undefined });
  }

  /** The careful robot says where the money should go. The safe checks it, and moves the money itself. */
  async carry(name, step = () => {}) {
    const order = { to: this.id(name), helper: this.robot.publicKey() };
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.safe.call(this.robot, "carry", order);
      } catch (error) {
        if (!(error instanceof Refused) || attempt === 6) throw error;
        if (error.code === CLOSED && name === "sunny") await this.reopen();
        else if (error.code === NOT_NOTED) {
          step("The safe wants to read the pool's meter twice, with a minute in between. One moment…");
          await this.read(name).catch(() => {});
          await sleep(attempt === 1 ? 5 : 15);
        } else throw error;
      }
    }
  }

  /** Somebody closes Sunny, with the key that everybody has. */
  close() {
    return this.boss.call(this.keeper, "set_status", { status: ON_ICE });
  }

  /**
   * The careful robot asks the safe again and again. As soon as an answer is wrong, it rings the bell. The safe looks
   * for itself, and fetches the money. `seen` hears about the wrong answer before the bell rings.
   */
  async guard(name, seen = () => {}) {
    const place = this.id(name);
    while ((await this.ask(name)) === 0) await sleep(0.7);
    seen();
    try {
      return await this.safe.call(this.robot, "ring", { who: this.robot.publicKey(), place, hint: undefined });
    } catch (error) {
      const { place: now } = await this.look("books");
      if (now === place) throw error;
      return {}; // another helper was faster
    }
  }

  /**
   * How many seconds passed between the closing and the money being home, by the ledger's own events. Our own calls are
   * no good clock: a call may be sent twice, and another helper may ring first. Undefined if the ledger does not say.
   */
  async seconds(name, since) {
    const [pool, safe] = [this.id(name), this.record.opensafe.id];
    const { events } = await server.getEvents({ startLedger: since, filters: [{ type: "contract", contractIds: [pool, safe] }], limit: 200 });
    const all = events.map((event) => ({
      what: scValToNative(event.topic[0]),
      place: event.topic[1] && scValToNative(event.topic[1]),
      value: scValToNative(event.value),
      at: Date.parse(event.ledgerClosedAt) / 1000,
    }));
    const closed = all.find(({ what, value }) => what === "set_status" && value === ON_ICE);
    const home = closed && all.find(({ what, place, at }) => what === "rang" && place === pool && at >= closed.at);
    return home && home.at - closed.at;
  }

  /** The visitor takes everything out, and may send it to a wallet of his own. */
  async leave(who, wallet) {
    const id = who.publicKey();
    const shares = await this.look("shares", { who: id });
    const { value, hash } = await this.safe.call(who, "leave", { who: id, shares });
    if (!wallet) return { value, hash };
    const asset = this.dollar(this.record.people.issuer);
    const amount = (Number(value) / 1e7).toFixed(7);
    // A wallet that does not know the test dollar yet gets it as a claimable balance: a parcel to pick up.
    const knows = await server.getTrustline(wallet, asset).then(() => true, () => false);
    const parcel = { asset, amount, claimants: [new Claimant(wallet)] };
    const sent = await sendClassic(who, knows ? Operation.payment({ destination: wallet, asset, amount }) : Operation.createClaimableBalance(parcel));
    return { value, hash: sent.hash, parcel: !knows };
  }

  dollar(issuer) {
    return (this.coin ??= new Asset("TUSD", issuer));
  }
}

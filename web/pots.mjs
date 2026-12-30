// What really happens to a pot: every call to its contract on Stellar's test network. Nothing in here draws anything.
// The page and scripts/trip.mjs share it.
import { Address, Asset, Keypair, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import { Deployed, randomBytes, sendRefused, server, trust } from "./chain.mjs";

export const DOLLAR = 10_000_000;
const HORIZON = "https://horizon-testnet.stellar.org";
const FAR_BACK = 9_000; // ledgers: about half a day. The network's server looks no further in one question
const EVERYTHING = 1_000_000_000_000_000n; // a hundred million dollars. Only a thief asks for that

/** The reasons of the pot's contract. The safe behind it has its own: see REASONS in app.mjs. */
export const NO = {
  101: "There is no such pot.",
  102: "You are not in this pot.",
  103: "You are in this pot already.",
  104: "Somebody in this pot has that name already. Take another one.",
  105: "That name is empty or too long.",
  106: "This pot is full. Twelve people fit into one.",
  107: "That amount is too small.",
  108: "That is more than your own part.",
  109: "This bill has changed. Look at it again.",
  110: "There is not enough in the pot for this bill.",
  111: "This pot is locked. Ask a friend who is in it to open it.",
  18: "The pool has lent out too much right now. Your part is not lost, but it has to wait.",
};

const letters = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const bytesOf = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (letter) => letter.charCodeAt(0));

/** The end of a link: which pot it is, and the key that lets a person in. A browser never sends this part to a server. */
export const ticket = (id, seed) => `${id}.${letters(seed)}`;
export function readTicket(text) {
  const [, id, seed] = /^#?(\d{1,9})\.([\w-]{43})$/.exec(text.trim()) ?? [];
  return id && { id: Number(id), seed: bytesOf(seed) };
}

export class Pots {
  constructor(record) {
    this.record = record;
    this.asker = record.people.team;
    this.dollar = { asset: new Asset("TUSD", record.people.issuer) };
  }
  async find() {
    this.contract ??= await Deployed.find(this.record.pots.id);
    return this;
  }
  look(name, args) {
    return this.contract.look(this.asker, name, args);
  }

  /** A new person gets $1,000 of play money. */
  async allowance(who) {
    await trust(who, this.dollar);
    await (await Deployed.find(this.record.faucet)).call(who, "give", { to: who.publicKey() });
  }

  async make(who, nick, name, amount) {
    const seed = randomBytes(32);
    const door = Keypair.fromRawEd25519Seed(seed).rawPublicKey();
    const { value, hash } = await this.contract.call(who, "make", { who: who.publicKey(), nick, name, door, amount });
    return { id: value, seed, hash };
  }

  /** Only the key in the link can make this, and it is good for one person in one pot. */
  pass(id, seed, who) {
    const words = [new Address(this.contract.id).toScVal(), nativeToScVal(id, { type: "u32" }), new Address(who).toScVal()];
    return Keypair.fromRawEd25519Seed(seed).sign(xdr.ScVal.scvVec(words).toXDR());
  }
  enter(id, seed, who, nick, amount) {
    const me = who.publicKey();
    return this.contract.call(who, "enter", { id, who: me, nick, amount, pass: this.pass(id, seed, me) });
  }
  lock(id, who, locked) {
    return this.contract.call(who, "lock", { id, who: who.publicKey(), locked });
  }
  put(id, who, amount) {
    return this.contract.call(who, "put", { id, who: who.publicKey(), amount });
  }
  take(id, who, shares) {
    return this.contract.call(who, "take", { id, who: who.publicKey(), shares });
  }
  ask(id, who, to, amount, what) {
    return this.contract.call(who, "ask", { id, who: who.publicKey(), to, amount, what });
  }
  yes(id, who, number) {
    return this.contract.call(who, "yes", { id, who: who.publicKey(), number });
  }
  no(id, who, number) {
    return this.contract.call(who, "no", { id, who: who.publicKey(), number });
  }

  /** The pot, with everybody's part in dollars. */
  async read(id) {
    const [pot, worth] = await Promise.all([this.look("pot", { id }), this.look("worth", { id })]);
    const shares = pot.members.reduce((sum, member) => sum + member.shares, 0n);
    const members = pot.members.map((member) => ({ ...member, has: shares ? (worth * member.shares) / shares : 0n }));
    return { ...pot, id, worth, members, bill: pot.bill[0], paid: pot.paid.map((bill) => ({ ...bill, time: Number(bill.time) })) };
  }

  /**
   * Somebody tries to take everything. The network's plan already says no, so the call is sent without one: it fails in
   * the ledger, where everybody can look it up. It borrows the plan of a call that takes only his own part.
   */
  async runAway(id, who, own) {
    const me = who.publicKey();
    const take = (shares) => this.contract.operation("take", { id, who: me, shares });
    const code = await this.contract.look(me, "take", { id, who: me, shares: EVERYTHING }).then(() => 0, (error) => error.code);
    const { hash } = await sendRefused(who, take(EVERYTHING), take(own));
    return { code, hash };
  }

  /** The other way: straight to the safe, in the name of the pots. The safe wants the pots' own signature, and gets none. */
  async goAround(id, who, own) {
    const safe = await Deployed.find(this.record.opensafe.id);
    const shares = await safe.look(this.asker, "shares", { who: this.contract.id });
    const { hash } = await sendRefused(
      who,
      safe.operation("leave", { who: this.contract.id, shares }),
      this.contract.operation("take", { id, who: who.publicKey(), shares: own }),
    );
    return { hash };
  }

  /** What happened in this pot, the oldest first: from the events of the contract. `from` is a ledger. */
  async news(id, from) {
    const { sequence } = await server.getLatestLedger();
    const startLedger = Math.max(from ?? 0, sequence - FAR_BACK);
    const number = nativeToScVal(id, { type: "u32" }).toXDR("base64");
    const name = (word) => nativeToScVal(word, { type: "symbol" }).toXDR("base64");
    const filters = [
      { type: "contract", contractIds: [this.contract.id], topics: [["*", number, "*"]] },
      { type: "contract", contractIds: [this.record.opensafe.id], topics: [[name("rang"), "*", "*"]] },
    ];
    const { events, latestLedger } = await server.getEvents({ startLedger, filters, limit: 200 });
    const news = events.map((event) => ({
      ...scValToNative(event.value), // amount, or locked
      id: event.id,
      hash: event.txHash,
      what: scValToNative(event.topic[0]),
      who: scValToNative(event.topic[event.topic.length - 1]),
      at: Date.parse(event.ledgerClosedAt) / 1000,
    }));
    return { news, next: latestLedger + 1 };
  }

  /** The failed tries of one member to get at the money. They change nothing, so they leave no event. */
  async tries(id, who) {
    const answer = await fetch(`${HORIZON}/accounts/${who}/operations?include_failed=true&order=desc&limit=20`);
    if (!answer.ok) return [];
    const { _embedded } = await answer.json();
    const words = (operation) => (operation.parameters ?? []).map(({ value }) => scValToNative(xdr.ScVal.fromXDR(value, "base64")));
    return _embedded.records
      .filter((operation) => operation.type === "invoke_host_function" && !operation.transaction_successful)
      .filter((operation) => {
        const [contract, name, of, , shares] = words(operation);
        // Two honest calls at the same moment can also fail, and are sent again.
        const here = contract === this.contract.id && name === "take" && of === id && shares === EVERYTHING;
        return here || (contract === this.record.opensafe.id && name === "leave" && of === this.contract.id);
      })
      .map((operation) => ({ id: `try-${operation.id}`, what: "tried", who, hash: operation.transaction_hash, at: Date.parse(operation.created_at) / 1000 }));
  }
}

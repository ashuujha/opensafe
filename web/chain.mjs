// Talking to Stellar's test network: accounts, contracts, and calls that either happen or say why not.
// The demo page and scripts/testnet.mjs share this file.
import {
  Account,
  Address,
  Asset,
  Contract,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  contract,
  hash,
  nativeToScVal,
  rpc,
} from "@stellar/stellar-sdk";

export const RPC_URL =
  globalThis.process?.env.RPC_URL ?? "https://soroban-testnet.stellar.org";
export const NETWORK = Networks.TESTNET;
export const server = new rpc.Server(RPC_URL);

const FEE = 100_000; // stroops on top of what the network asks: a hundredth of an XLM
// A call may have more to work out in the ledger than in the plan, because time has passed.
const LEEWAY = { cpuInstructions: 5_000_000 };
const TRIES = 6;

export const randomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));
export const sleep = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/** The network looked at a call and said no. `code` is the contract's own reason, if it gave one. */
export class Refused extends Error {
  constructor(text) {
    super(text.split("\n")[0]);
    this.code = Number(/Error\(Contract, #(\d+)\)/.exec(text)?.[1] ?? 0);
  }
}

/**
 * A program that plays a long story asks again after a no, because one of the network's servers can be a
 * ledger behind. A person wants to hear the no at once.
 */
export const patience = { withRefusals: false };

/** For JSON, which knows no big numbers. */
export const plain = (_, value) => (typeof value === "bigint" ? Number(value) : value);

const again = async (what, job) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await job();
    } catch (error) {
      const final = error instanceof Refused && !patience.withRefusals;
      if (final || attempt === TRIES) throw error;
      console.log(`   ${what}: ${String(error.message ?? error).slice(0, 160)} (try ${attempt})`);
      await sleep(2 * attempt);
    }
  }
};

// ------------------------------------------------------------------------------------------ accounts

/** A fresh account with free test XLM. Its key lives only as long as this program runs. */
export async function newAccount() {
  const key = Keypair.random();
  await again("friendbot", () => server.fundAddress(key.publicKey()));
  return key;
}

/** The key that belongs to a phrase. Only for a key that everybody may have. */
export const keyOf = (phrase) => Keypair.fromRawEd25519Seed(hash(phrase));

const lines = new Map(); // one line of work per account, so that its transactions never overtake each other
const accounts = new Map();

function inLine(key, job) {
  const id = key.publicKey();
  const next = (lines.get(id) ?? Promise.resolve()).then(job);
  lines.set(id, next.catch(() => {}));
  return next;
}

async function accountOf(key) {
  const id = key.publicKey();
  if (!accounts.has(id)) accounts.set(id, await server.getAccount(id));
  return accounts.get(id);
}

// -------------------------------------------------------------------------------------- transactions

const build = (account, operations, fee = FEE) => {
  const builder = new TransactionBuilder(account, { fee: String(fee), networkPassphrase: NETWORK });
  operations.forEach((operation) => builder.addOperation(operation));
  return builder.setTimeout(120);
};

async function submit(key, transaction) {
  transaction.sign(key);
  const sent = await server.sendTransaction(transaction);
  if (sent.status !== "PENDING" && sent.status !== "DUPLICATE") {
    throw new Error(`not accepted: ${sent.status} ${JSON.stringify(sent.errorResult ?? "")}`);
  }
  const wait = { attempts: 60, sleepStrategy: () => 1000 };
  const done = await server.pollTransaction(sent.hash, wait);
  if (done.status === "NOT_FOUND") throw new Error(`lost sight of ${sent.hash}`);
  const ok = done.status === "SUCCESS";
  const why = ok ? "" : JSON.stringify(done.resultXdr?.result ?? "", plain).slice(0, 200);
  return { hash: sent.hash, ok, why, value: done.returnValue, at: Number(done.createdAt) };
}

/** Runs a job that sends something. If it fails, the account's sequence number is read again. */
const sending = (key, job) =>
  inLine(key, () =>
    again("sending", async () => {
      try {
        const done = await submit(key, await job(await accountOf(key)));
        if (!done.ok) throw new Error(`failed in the ledger: ${done.hash} ${done.why}`);
        return done;
      } catch (error) {
        accounts.delete(key.publicKey());
        throw error;
      }
    }),
  );

async function plan(transaction) {
  const answer = await server.simulateTransaction(transaction, LEEWAY);
  if (!rpc.Api.isSimulationError(answer)) return answer;
  // A busy server also answers with an error. That is no refusal: `again` asks once more.
  if (/queue full|retry later/i.test(answer.error)) throw new Error(answer.error);
  throw new Refused(answer.error);
}

/** Asks the network what a call would do, without doing it. */
export const simulate = (source, operation) =>
  again("asking", () => plan(build(new Account(source, "0"), [operation]).build()));

/** Signs and sends one contract call, and waits until it is in a ledger. */
export const send = (key, operation) =>
  sending(key, async (account) => {
    const draft = build(account, [operation]).build();
    return rpc.assembleTransaction(draft, await plan(draft)).build();
  });

/**
 * Sends a call that the contract will refuse, so that everybody can look the refusal up in the ledger.
 * Nobody can plan such a call, so it borrows the plan of a similar one that reads the same things.
 */
export const sendRefused = (key, operation, similar) =>
  inLine(key, async () => {
    const borrowed = await simulate(key.publicKey(), similar);
    const fee = FEE + 2 * Number(borrowed.minResourceFee);
    const draft = build(await accountOf(key), [operation], fee);
    const done = await submit(key, draft.setSorobanData(borrowed.transactionData.build()).build());
    if (done.ok) throw new Error("this should have been refused");
    return done;
  });

/** Payments and trust lines, which need no contract. */
export const sendClassic = (key, ...operations) =>
  sending(key, (account) => build(account, operations).build());

// ----------------------------------------------------------------------------------------- contracts

/** A contract on the network, with the interface that its own code declares. */
export class Deployed {
  constructor(id, wasm) {
    this.id = id;
    this.spec = contract.Spec.fromWasm(wasm);
  }

  /** Reads the code, and with it the interface, from the network. */
  static async find(id) {
    return new Deployed(id, await server.getContractWasmByContractId(id));
  }

  operation(name, args = {}) {
    return new Contract(this.id).call(name, ...this.spec.funcArgsToScVals(name, args));
  }

  async call(key, name, args) {
    const done = await send(key, this.operation(name, args));
    return { hash: done.hash, at: done.at, value: this.spec.funcResToNative(name, done.value) };
  }

  /** Asks without doing anything. `asker` is any address; nobody has to sign. */
  async look(asker, name, args) {
    const answer = await simulate(asker, this.operation(name, args));
    return this.spec.funcResToNative(name, answer.result.retval);
  }
}

export const upload = (key, wasm) => send(key, Operation.uploadContractWasm({ wasm }));

const creation = (key, wasm, args, salt) =>
  Operation.createCustomContract({
    address: Address.fromString(key.publicKey()),
    wasmHash: hash(wasm),
    salt,
    constructorArgs: args ? contract.Spec.fromWasm(wasm).funcArgsToScVals("__constructor", args) : [],
  });

export async function deploy(key, wasm, args, salt = randomBytes(32)) {
  const done = await send(key, creation(key, wasm, args, salt));
  return new Deployed(Address.fromScVal(done.value).toString(), wasm);
}

/** The address that a contract will have. It depends only on who makes it and on the salt. */
export async function foresee(key, wasm, args, salt) {
  const plan = await simulate(key.publicKey(), creation(key, wasm, args, salt));
  return Address.fromScVal(plan.result.retval).toString();
}

/** A coin that `issuer` prints, usable by contracts. */
export async function newCoin(issuer, code) {
  const asset = new Asset(code, issuer.publicKey());
  const done = await send(issuer, Operation.createStellarAssetContract({ asset }));
  return { asset, id: Address.fromScVal(done.value).toString() };
}

export const trust = (key, ...coins) =>
  sendClassic(key, ...coins.map((coin) => Operation.changeTrust({ asset: coin.asset })));

export const pay = (issuer, to, coin, amount) =>
  sendClassic(
    issuer,
    Operation.payment({ destination: to.publicKey(), asset: coin.asset, amount: String(amount) }),
  );

/** The issuer prints coins for a contract, which cannot get an ordinary payment. */
export const print = (issuer, to, coin, amount) =>
  send(issuer, new Contract(coin.id).call("mint", Address.fromString(to).toScVal(), nativeToScVal(amount, { type: "i128" })));

export async function balance(who, coin) {
  const answer = await server.getAssetBalance(who, coin.asset, NETWORK);
  return BigInt(answer.balanceEntry?.amount ?? 0);
}

/** Waits until the network's own clock has moved on. */
export async function networkSeconds(seconds, since) {
  const clock = async () => Number((await server.getLatestLedger()).closeTime);
  const start = since ?? (await clock());
  while ((await clock()) < start + seconds) await sleep(2);
}

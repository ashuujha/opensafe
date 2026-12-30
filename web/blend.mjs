// Reads Blend's real pools on Stellar's main network. It only looks: there is no key here, no account and no
// transaction. Everything comes straight out of the ledger, forty facts at a time, so one visit costs a public
// server three or four questions.
import { Account, Address, Contract, Networks, StrKey, TransactionBuilder, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

/** Public servers that let a web page ask. When one is busy, the next one is asked. */
export const SERVERS = [
  "https://rpc.lightsail.network/",
  "https://mainnet.sorobanrpc.com",
  "https://soroban-rpc.mainnet.stellar.gateway.fm",
];

/** Blend's own two makers of pools: the first version 2, and the one that Fixed v2.1 comes from. */
export const MAKERS = [
  "CDSYOAVXFY7SM5S64IZPPPYB4GVGGLMQVFREPSQQEZVIWXX5R23G4QSU",
  "CACUXRNBUFV7BFPKUDLVJFQI6H7EHHNSJPOFJSCWJCYUUYMORM6C63AL",
];

/** The pools that Firebreak's census of 27 December 2026 found. There may be more. */
export const POOLS = {
  CBAKAZUEJBAFA2DCGBRS2WKJT3FNIMJBHTFL76AY7XMAVEINQNNIQWAO: "Fixed v2.1",
  CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD: "Fixed V2",
  CAE7QVOMBLZ53CDRGK3UNRRHG5EZ5NQA7HHTFASEMYBWHG6MDFZTYHXC: "Orbit",
  CCCCIQSDILITHMM7PBSLVDT5MISSY7R26MNZXCX4H7J5JQ5FPIYOGYFS: "YieldBlox",
  CDMAVJPFXPADND3YRL4BSM3AKZWCTFMX27GLLXCML3PD62HEQS5FPVAI: "Etherfuse",
  CBYOBT7ZCCLQCBUYYIABZLSEGDPEUWXCUXQTZYOG3YBDR7U357D5ZIRF: "Forex",
  CDZVHCO7LDUJZSME3PJPJXAKT7F6W5IXSOXTJ2QEK3Y2X2CDUREBUMUY: "Spectra PTs",
  CBNR7PYFY775UG7W37B4OJG2OBBUKLFW6VIBHFDKKLR2HECPRMRZMDK3: "YieldBlox (CBNR…MDK3)",
  CB4OFHAY2TAEYUVPOJS36S657C6NYMSIFUNCCA5AHYT46Y5XUID3O2ED: "Orbit (CB4O…O2ED)",
  CALRF5I2OCJCU577R6MZBCY5IIXNMAAG6PNMN7GUKEYIXBJCJN2FJRVI: "Etherfuse (CALR…JRVI)",
  CADR6Q2UOCDJAGXMAB2E6SRT35STLZ2IGLZUCXJQG7TC2LNKCU5RTQVY: "Etherfuse (CADR…TQVY)",
};
export const FIRST = "CAJJZSGMMM3PD7N33TAPHGBUGTB43OC73HVIK2L2G6BNGGGYOSSYBXBD"; // Fixed V2, where most savers began

const symbol = (name) => xdr.ScVal.scvSymbol(name);
const about = (name, who) => xdr.ScVal.scvVec([symbol(name), Address.fromString(who).toScVal()]);
const kept = (contract, key, how = "persistent") =>
  xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(contract).toScAddress(),
      key,
      durability: xdr.ContractDataDurability[how],
    }),
  );
const instance = (contract) => new Contract(contract).getFootprint();
const account = (id) =>
  xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: xdr.PublicKey.publicKeyTypeEd25519(StrKey.decodeEd25519PublicKey(id)) }));

export class Ledger {
  constructor(servers = SERVERS.map((url) => new rpc.Server(url, { timeout: 15_000 }))) {
    this.servers = servers;
    this.number = 0;
  }

  /** Asks one server after the other until one answers. */
  async ask(question) {
    let last;
    for (const server of [...this.servers]) {
      try {
        return await question(server);
      } catch (error) {
        last = error;
        this.servers.push(this.servers.shift()); // the busy one goes to the back
      }
    }
    throw last;
  }

  /**
   * Reads many facts at once. What the ledger does not know is `undefined`. Lasting facts that nobody has used for
   * long are archived, and still true. Temporary ones are over when their time is, so `passing` leaves those out.
   */
  async read(keys, passing = false) {
    const found = new Map();
    for (let i = 0; i < keys.length; i += 180) {
      const { entries, latestLedger } = await this.ask((server) => server.getLedgerEntries(...keys.slice(i, i + 180)));
      this.number = latestLedger;
      for (const { key, val, liveUntilLedgerSeq } of entries) {
        const over = passing && liveUntilLedgerSeq < latestLedger;
        if (!over) found.set(key.toXdr("base64"), val.value);
      }
    }
    return keys.map((key) => found.get(key.toXdr("base64")));
  }

  async values(keys, passing) {
    return (await this.read(keys, passing)).map((entry) => entry && scValToNative(entry.val));
  }

  /** Asks a contract a question. Nobody signs, and nothing changes. */
  async look(contract, name, ...args) {
    const nobody = new Account(StrKey.encodeEd25519PublicKey(new Uint8Array(32)), "0");
    const built = new TransactionBuilder(nobody, { fee: "100", networkPassphrase: Networks.PUBLIC })
      .addOperation(new Contract(contract).call(name, ...args))
      .setTimeout(60)
      .build();
    const answer = await this.ask((server) => server.simulateTransaction(built));
    if (rpc.Api.isSimulationError(answer)) throw new Error(answer.error.split("\n")[0]);
    return scValToNative(answer.result.retval);
  }
}

const codeOf = ({ executable }) => {
  const hash = executable.value; // a coin of Stellar's own has none
  return hash && [...new Uint8Array(hash.value ?? hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};
const own = (entry) => {
  const held = entry?.val.value; // a contract's instance
  if (!held?.storage) return undefined;
  const pairs = held.storage.map(({ key, val }) => [scValToNative(key), scValToNative(val)]);
  return { code: codeOf(held), ...Object.fromEntries(pairs.map(([key, value]) => [String(key), value])) };
};

/**
 * What waits at the doors of pools. A change of Blend's rules waits for a week, and then until somebody lets it
 * in. A contract cannot see it wait. The ledger can, for whoever knows which coin to ask about, so this asks
 * about every coin that any of the pools takes, and about a new boss.
 */
async function readDoors(ledger, ids, coins) {
  const keys = ids.flatMap((id) => [
    kept(id, symbol("PropAdmin"), "temporary"),
    ...coins.map((coin) => kept(id, about("ResInit", coin), "temporary")),
  ]);
  const seen = await ledger.values(keys, true);
  return ids.map((_, i) => {
    const [boss, ...changes] = seen.slice(i * (coins.length + 1), (i + 1) * (coins.length + 1));
    const waiting = changes.flatMap((change, k) => (change ? [{ coin: coins[k], from: Number(change.unlock_time) }] : []));
    return { waiting, nextBoss: boss };
  });
}

/** Everything that the ledger says about some pools. */
export async function readPools(ledger, ids) {
  const holds = (await ledger.read(ids.map(instance))).map(own);
  const lists = await ledger.values(ids.map((id) => kept(id, symbol("ResList"))));
  const keys = [];
  ids.forEach((id, i) => {
    for (const coin of lists[i] ?? []) keys.push(kept(id, about("ResConfig", coin)), kept(id, about("ResData", coin)));
  });
  const facts = await ledger.values(keys);
  const bosses = [...new Set(holds.map((held) => held?.Admin).filter(Boolean))];
  const people = bosses.filter((boss) => boss.startsWith("G"));
  const machines = bosses.filter((boss) => boss.startsWith("C"));
  const seen = await ledger.read([...people.map(account), ...machines.map(instance)]);
  const accounts = new Map(people.map((who, i) => [who, seen[i]]));
  const codes = new Map(machines.map((who, i) => [who, seen[people.length + i] && codeOf(seen[people.length + i].val.value)]));
  const doors = await readDoors(ledger, ids, [...new Set([...Object.keys(COINS), ...lists.flatMap((list) => list ?? [])])]);
  let next = 0;
  return ids.map((id, i) => {
    const held = holds[i];
    if (!held?.Config) return { id, unreadable: true };
    const coins = (lists[i] ?? []).map((coin) => ({ coin, config: facts[next++], data: facts[next++] }));
    const boss = held.Admin;
    // Blend leaves a boss at the door after he came in.
    if (doors[i].nextBoss === boss) doors[i].nextBoss = undefined;
    return { id, called: held.Name, config: held.Config, boss, account: accounts.get(boss), bossCode: codes.get(boss), coins, ...doors[i] };
  });
}

// -------------------------------------------------------------------------------------- what it means

export const COINS = {
  CAS3J7GYLGXMF6TDJBBYYSE3HQ6BBSMLNUQ34T6TZMYMW2EVH34XOWMA: "XLM",
  CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75: "USDC",
  CDTKPWPLOURQA2SGTKTUQOWRCBZEORB4BWBOMJ3D3ZTQQSGE5F6JBQLV: "EURC",
  CAUIKL3IYGMERDRUN6YSCLWVAKIFG5Q4YJHUKM4S4NJZQIA3BAS6OJPK: "AQUA",
  CB226ZOEYXTBPD3QEGABTJYSKZVBP2PASEISLG3SBMTN5CE4QZUVZ3CE: "USDGLO",
  CBLV4ATSIWU67CFSQU2NVRKINQIKUZ2ODSZBUJTJ43VJVRSBTZYOPNUR: "USTRY",
  CAL6ER2TI6CTRAY6BFXWNWA7WTYXUXTQCHUBCIBU5O6KM3HJFG6Z6VXV: "CETES",
  CCCRWH6Q3FNP3I2I57BDLM5AFAT7O6OF6GKQOC6SSJNDAVRZ57SPHGU2: "PYUSD",
  CD6M4R2322BYCY2LNWM74PEBQAQ63SA3DUJLI3L4225U4ZVCLMSCBCIS: "TESOURO",
  CBZPEXQLJCGUYTAQRQ4FGCXUV5O4TZER5WSOMCGNDNIIO4EJ4FU5GQNZ: "oUSD",
  CDIKURWHYS4FFTR5KOQK6MBFZA2K3E26WGBQI6PXBYWZ4XIOPJHDFJKP: "USDx",
  CBN3NCJSMOQTC6SPEYK3A44NU4VS3IPKTARJLI3Y77OH27EWBY36TP7U: "EURx",
  CBCO65UOWXY2GR66GOCMCN6IU3Y45TXCPBY3FLUNL4AOUMOCKVIVV6JC: "GBPx",
};
export const DOLLAR = "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75";
export const brief = (id) => `${id.slice(0, 4)}…${id.slice(-4)}`;
export const nameOf = (coin) => COINS[coin] ?? brief(coin);

const RATE = 1e12; // Blend counts what a share is worth with twelve decimals,
const PART = 1e7; // and parts of a whole with seven

/** What one coin does in a pool: how much is inside, how much of it is lent out, and what savers get. */
export function reserve({ coin, config, data }) {
  const unit = 10 ** config.decimals;
  const worth = Number(data.b_rate) / RATE; // of what a saver put in
  const inside = (Number(data.b_supply) * worth) / unit;
  const lent = (Number(data.d_supply) * (Number(data.d_rate) / RATE)) / unit;
  return { coin, inside, lent, worth, used: inside > 0 ? lent / inside : 0 };
}

/** A rate as people see it, with two decimals of a percent: 0.0476 is 4.76%. Dollars are worked out from this one. */
export const seen = (rate) => Math.round(rate * 1e4) / 1e4;

/** What savers of a coin earn in a year at this moment, by Blend's own interest rules. 0.05 is 5%. */
export function earns(entry, pool) {
  const { config, data } = entry;
  const used = Math.min(reserve(entry).used, 1);
  if (!used) return 0;
  const [target, base, one, two, three] = ["util", "r_base", "r_one", "r_two", "r_three"].map((key) => config[key] / PART);
  const mood = Number(data.ir_mod) / PART; // rises while too much is lent out, and falls while too little is
  const steep = 0.95;
  let cost;
  if (used <= target) cost = ((used / target) * one + base) * mood;
  else if (used <= steep) cost = (((used - target) / (steep - target)) * two + one + base) * mood;
  else cost = ((used - steep) / (1 - steep)) * three + mood * (two + one + base);
  return cost * used * (1 - pool.config.bstop_rate / PART);
}

export const STATES = ["open", "open", "closed to new loans", "closed to new loans", "frozen", "frozen", "never opened"];
export const NEVER = 6; // a pool that is still being set up. Once it has left that state, it cannot go back

// The code of the contract that runs Fixed v2.1. Its functions open and close the pool, and hand that right on.
// None of them can change the pool's rules.
const DOORMAN = "3dcd913e4583eb1b";
const LIMITS = { full: 9_500_000, dear: 10_000_000, cut: 3_000_000 }; // the same as in the safe

/** How many keys can sign for an account, and how many of them it takes. */
export function keysOf(account) {
  const [master, , needed] = account.thresholds.toXdr("hex").match(/../g).map((byte) => parseInt(byte, 16));
  const weights = [master, ...account.signers.map(({ weight }) => weight)].filter((weight) => weight > 0);
  weights.sort((a, b) => b - a);
  let sum = 0;
  const count = weights.findIndex((weight) => (sum += weight) >= Math.max(needed, 1)) + 1;
  return { keys: weights.length, needed: count };
}

function boss({ account, bossCode, boss: who, waiting = [], nextBoss }) {
  if (nextBoss) return [false, `Yes. It is planned that somebody else will control the pool (${brief(nextBoss)}).`];
  if (waiting.length) {
    const day = (from) => new Date(from * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
    return [false, `Yes. A change is planned: ${waiting.map(({ coin, from }) => `${nameOf(coin)}, from ${day(from)}`).join("; ")}.`];
  }
  if (account) {
    const { keys, needed } = keysOf(account);
    if (!needed) return [true, "No. Nobody has a working key to it any more."];
    if (keys === 1) return [false, "Yes. One single key controls the pool."];
    return [false, `Yes. ${keys} keys control the pool, and ${needed} of them must sign.`];
  }
  if (bossCode?.startsWith(DOORMAN)) {
    return [true, "No. A contract controls the pool. It can open and close it, but not change its rules."];
  }
  return [false, `Maybe. A contract that we do not know controls the pool (${brief(who)}).`];
}

/**
 * The six questions of OpenSafe, asked about a real pool. `first` is the pool to compare with, and `made` says
 * whether one of Blend's factories knows this one. Each answer is [good or not, what we found].
 */
export function judge(pool, made, first) {
  const { config, coins } = pool;
  const known = new Map(first.coins.map(({ coin, config: rules }) => [coin, rules]));
  const strange = coins.filter(({ coin }) => !known.has(coin)).map(({ coin }) => nameOf(coin));
  const loose = coins.filter(({ coin, config: rules }) => {
    const allowed = known.get(coin);
    const more = allowed && (rules.c_factor > allowed.c_factor || rules.l_factor > allowed.l_factor);
    return more || rules.max_util > LIMITS.full || rules.r_three < LIMITS.dear;
  });
  const cut = config.bstop_rate > LIMITS.cut;
  const state = STATES[config.status];
  return [
    made ? [true, "Blend's own factory."] : [false, "None of Blend's factories. It may be a copy."],
    config.oracle === first.config.oracle
      ? [true, "The same price source as Fixed V2."]
      : [false, `Its own price source (${brief(config.oracle)}), not the one of Fixed V2.`],
    strange.length ? [false, `It also accepts ${strange.join(", ")}. Fixed V2 does not.`] : [true, "Only coins that Fixed V2 accepts too."],
    loose.length || cut
      ? [false, loose.length ? `Less strict for ${loose.map(({ coin }) => nameOf(coin)).join(", ")}.` : "Less strict. Its insurers keep more of the interest."]
      : [true, "At least as strict as Fixed V2."],
    boss(pool),
    config.status <= 1 ? [true, "Yes, open and insured."] : [false, config.status === NEVER ? "No. It never opened." : `No. It is ${state}.`],
  ];
}

/** Which pools were made by Blend, by their own factories' word. */
export async function madeByBlend(ledger, id) {
  const answers = await Promise.all(MAKERS.map((maker) => ledger.look(maker, "is_pool", Address.fromString(id).toScVal())));
  return answers.includes(true);
}

/**
 * Pools that Blend's makers have made since a ledger, or for as long as the network's servers remember, which is
 * about a week. Returns their addresses and the ledger up to which this looked.
 */
export async function newPools(ledger, since = 0) {
  const topics = [[symbol("deploy").toXdr("base64"), "**"]];
  const filters = [{ type: "contract", contractIds: MAKERS, topics }];
  const found = new Set();
  const { oldestLedger } = await ledger.ask((server) => server.getHealth());
  let from = { startLedger: Math.max(since, oldestLedger + 100) };
  for (;;) {
    const page = await ledger.ask((server) => server.getEvents({ ...from, filters, limit: 1000 }));
    for (const { value } of page.events) found.add([scValToNative(value)].flat()[0]);
    const at = Number(BigInt(page.cursor.split("-")[0]) >> 32n); // the upper half of a cursor is its ledger
    if (at >= page.latestLedger - 1) return { ids: [...found], until: page.latestLedger };
    from = { cursor: page.cursor };
  }
}

/** What somebody has in these pools. Loans count too, because they have to be paid back before leaving. */
export async function readSavings(ledger, who, pools) {
  const found = await ledger.values(pools.map(({ id }) => kept(id, about("Positions", who))));
  return pools.flatMap((pool, i) => {
    const held = found[i];
    if (!held) return [];
    const borrows = Object.values(held.liabilities).some((amount) => amount > 0n);
    return pool.coins.flatMap((entry) => {
      const { index, decimals } = entry.config;
      const shares = Number(held.supply[index] ?? 0n) + Number(held.collateral[index] ?? 0n);
      const amount = (shares * (Number(entry.data.b_rate) / RATE)) / 10 ** decimals;
      return shares ? [{ pool, entry, amount, borrows }] : [];
    });
  });
}

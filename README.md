# OpenSafe

**The pot nobody can run away with.** Friends collect money together, months before a trip, a wedding or a college fest.
Nobody holds it, so nobody can run away with it. On Stellar's test network, with play money.

[Make a pot](https://ashuujha.github.io/opensafe/) · [The safe behind it](https://ashuujha.github.io/opensafe/safe.html) · [Check real savings in Blend](https://ashuujha.github.io/opensafe/check.html) · [What happened on testnet](docs/TESTNET.md) · [How to run](#how-to-run) · [How it was attacked](docs/ATTACKS.md)

[![tests](https://github.com/ashuujha/opensafe/actions/workflows/ci.yml/badge.svg)](https://github.com/ashuujha/opensafe/actions/workflows/ci.yml)

Money that a group collects lies with one person until it is needed, and the others have to trust him. The interest is a
small bonus: $500 for three months would earn about $6 in Blend's open pool today. The pot is about trust.

**1. The pot.** [Open the page](https://ashuujha.github.io/opensafe/), give the pot a name, and let your friends scan the code
on your screen. Everybody is in after about twenty seconds, on his own phone, with $1,000 of play money: no app, no login, no
wallet to install. Then try to steal it.

[![Three friends and their pot on a laptop, with the button "Run away with all the money"](docs/pot.jpg)](https://ashuujha.github.io/opensafe/)

- **"Run away with all the money"** is a real call to the contract, and it fails. It is tried twice: once at the pot, and once
  around the back, at the safe where the money lies. Everybody in the pot sees who tried it.
- **Your part stays yours.** Take it back whenever you like. You need nobody for that, and nobody can stop you.
- **A bill is paid when everybody has said yes** to exactly that bill. If somebody changes the bill, puts money in or takes
  money out, everybody is asked again. If the money would go to a person in the pot, the page says so in red.
- **Every person has a wallet address of his own**, and the contract checks its signature every time. To come in, you need the
  code. When all of you are there, anybody in the pot can lock it. Then nobody else comes in, even with the code.
- **It earns while it waits**, because the money lies in the safe below. If the pool that works with it closes, it comes home.
- The friend who made the pot can do nothing that the others cannot. Neither can we: no owner, no upgrade, no pause button.

What it cannot stop: a friend who never says yes (then everybody takes his own part back), a lost phone (the key to your part
is only in that browser), a false name (a wallet shows that it is the same person as before, not who that is), and everything
under [what the safe cannot stop](#what-is-real-here-and-what-is-not), because the money lies there. Pots for groups are not a
new idea. On Stellar there are already [Sharibo](https://github.com/neyij/sharibo), where the whole pot goes to one friend after
the other, and [StellarCircle](https://github.com/Tekinvest/SorobanSave). What we add is the money that comes home by itself.

**2. The safe.** The pot's money lies in it, and so can anybody else's. The usual answer to sleeping savings is a manager or a bot that decides for
everybody. OpenSafe has neither. A stranger tells the safe: "that pool pays more." The safe does not believe a word of it.
It asks the pool the same six questions itself, moves a little money, counts it, and pays the stranger a tenth of what the
savers earn *above* the old pool. When one of the six answers goes wrong later, anyone can ring the bell, and the money
comes home.

There is no owner, no upgrade and no pause button.

> The safe is on testnet only. Nobody outside the team has checked this code. Keep real money away from it.

**[Watch it save itself.](https://ashuujha.github.io/opensafe/safe.html#show)** The page takes you through it in about a
minute and a half, with test money and no wallet. Every step is a real call on testnet:

1. Your $1,000 sleeps in a pool that has closed. One signature wakes it up.
2. Three robots want it. Two bring a bad pool and get a no from the contract. The third one brings a good pool.
3. You close that pool yourself, while your money is inside. Its key is public, for exactly this.
4. A robot sees it and rings the bell. The safe looks for itself, and fetches everything home: 5 seconds later in both of our
   first runs, which is one ledger. Then it goes back to work in another good pool. You sign nothing.
5. You can send the test money to a testnet wallet of your own.

The robots are simple programs, and no AI. In the show we chose which pool each of them brings. What the safe answers is its
own.

[![The page of the experiment, "Steal this money": somebody drags the money out of the safe to a thief's stall, the contract says no, and a boxing glove sends the robot thief flying](docs/rob.gif)](https://ashuujha.github.io/opensafe/safe.html)

**Or try to rob it.** On the same page, under "Steal it yourself": drag the money out of the safe and drop it on a
stall. Each drop is a real call to the contract on testnet.

**3. The check, for real savings.** Pools close, and most people never look again.
[This page](https://ashuujha.github.io/opensafe/check.html) takes your Stellar address
and tells you whether your savings sit in a pool that has closed, what they earn there, what they would earn elsewhere, and
where to move them yourself. Below, it lists Blend's own eleven pools: the seven that have opened, the four that never
did, and how each of them answers six safety questions, all read straight from Stellar's main network. About once an hour
a program [writes down](https://raw.githubusercontent.com/ashuujha/opensafe/watch/feed.xml) when a pool closes, when
somebody else controls it, when its price source or its coins change, when a change is planned, or when it loses money. It
only looks: no login, no key, nothing to sign, nothing kept. It does not see copies of Blend, such as BLNT or Precept, and
no savings that a vault holds for you.

[![The check with its example: $2,000 in a pool that has closed, what it earns there, what it would earn in the open pool, and a button to Blend's own app](docs/home.jpg)](https://ashuujha.github.io/opensafe/check.html)

## Who the safe is for

**Savers with a few hundred dollars or more, who do not watch rates.** Blend's main pool on Stellar closed to new loans
this autumn. On 28 December 2026,
[4,210 accounts](https://github.com/Dakshhhhh-ops/firebreak/blob/main/packages/census/depositors/README.md) with more
than a dollar were still inside, with $7.8 million in all. On 24 December, dollars there earned 0.0006% a year, while
the new pool next door paid 6.58% ([DefiLlama's figures, as Postern recorded them](https://github.com/ROHANROOSWELT/Postern/blob/main/docs/evidence/stellar-defi-tam.json)).

Most of those accounts are tiny, and for them the gain is cents. OpenSafe is not for them. But 958 accounts hold $100 or
more, and because the other 3,252 hold less than $100 each, those 958 hold more than 95% of the money. At the rates of
24 December, a saver with $1,000 would earn about $47 a year here and almost nothing where the money is now. (A fifth
stays at home, and the helper gets a tenth of the extra gain.) It takes one signature, once (`move_in`), and no person
and no bot ever holds a key to the money.

**Honestly: does anybody need the safe today?** Hardly. Somebody with $1,000 in the closed pool can move it himself in a
minute, and should. Only one of the seven pools that Blend has opened passes the six questions, so there is one place to go. The safe is
for the next time, when a pool closes and nobody is looking, and whether people want that we do not know: we have asked
nobody yet. A group is different. Nobody in it can move the money alone, nobody should have to, and nobody feels responsible
for watching it. That is why the pot comes first.

**Helpers who do watch.** Nobody would watch one account: even on $1,000, the helper's tenth is about $5 a year. In one
shared safe, a visit costs the same for one saver as for a hundred, and one visit serves them all. Still, at the rates of
30 December (4.76%) it takes a million dollars in the safe to pay a helper about $4,000 a year. Until then the helper is
our own.

## How it works

```mermaid
flowchart LR
  S([Any stranger]) -- "that pool pays more" --> O[OpenSafe]
  O -- "six questions" --> P[(Blend pool)]
  O -- "a little more every week,<br/>never more than 80%" --> P
  P -- "all of it, when somebody<br/>rings the bell and is right" --> O
  O -- "a tenth of the extra gain" --> S
  V([Savers]) <--> O
```

| The safe asks the pool | How it finds out | What that stops |
| --- | --- | --- |
| 1. Who made you? | Asks Blend's factory. It never trusts a code fingerprint, because since [CAP-85](https://github.com/stellar/stellar-protocol/blob/master/core/cap-0085.md) a contract can change its code later | A copy that robs you tomorrow |
| 2. Whose prices do you use? | Must be the price list of the pool that the safe started with | A thief's own prices |
| 3. Which coins do you lend against? | Only coins that the first pool also takes | A coin that the thief prints |
| 4. Are your rules as strict? | Factors, limits, and how dear borrowing gets when the pool runs empty | A thief who borrows everything and never pays back |
| 5. Can anybody change your rules? | The boss must be a contract with tied hands, and no change may be waiting. Blend shows waiting changes to no contract, so the safe tries to finish them itself: the answer "not yet" gives them away | Good rules today, bad rules next week |
| 6. Are you open and insured? | Makes the pool look at its own insurance now | A pool on its way out |

![A thief's pool in the demo: the first lamp is green, the second is red, and the savings stay in the safe](docs/refused.png)

- **The window.** A new pool waits a week. Its rate comes from two readings of its own meter, at least a week
  apart, so a rate that is pumped up for a minute does not count.
- **A little at a time.** A pool may hold a tenth more of the savings for each week in the window, up to 80%, and the
  safe may be no more than a quarter of the pool. Both limits are checked at the moment the safe moves money, not in
  between.
- **The count.** After every move the safe counts everything. If more than rounding is missing, all is undone.
- **The pay.** Helpers get shares, only from real gain: what a pool cost the savers has to be earned back first. The
  last month of the pay stays at risk. When a rule broke, half of that goes to whoever rings the bell and half back to
  the savers, and a helper who rings for himself gets nothing.
- **The way out.** Whoever leaves is paid from home and from the pool, and the part that stays lent out is the same as
  after the last move. So a big visit does not stop the savings of others from earning.
- **The exit.** A saver's money can go to one address only, chosen on the first day. A change waits a week, so a
  stolen key cannot empty an account.

## Live on testnet

**The pots: [`CCFPTCJ4OJK6AOHNNPMGZESVH7M4IM3XFGM3DNXIBW3CVS25V53MAI3J`](https://stellar.expert/explorer/testnet/contract/CCFPTCJ4OJK6AOHNNPMGZESVH7M4IM3XFGM3DNXIBW3CVS25V53MAI3J)**

**OpenSafe: [`CAZFLRUC4QP4X55Z5Y6JYTCIEBYTIBRKLRWIDCHULFAYRO2V3IT6BPPM`](https://stellar.expert/explorer/testnet/contract/CAZFLRUC4QP4X55Z5Y6JYTCIEBYTIBRKLRWIDCHULFAYRO2V3IT6BPPM)**

| What happened | Transaction |
| --- | --- |
| A thief shows the safe a pool with a worthless coin, and hears no | [`0a283507…da7229`](https://stellar.expert/explorer/testnet/tx/0a28350774999e4d4691c85b56f191e463fa9d871216cbd1730ceb2666da7229) |
| The thief tries to send the savings there, and the transaction fails | [`e2745d52…32f26f`](https://stellar.expert/explorer/testnet/tx/e2745d52a6cf1dcd254006b9d65c5f6cc329122d7a584905a026e0477e32f26f) |
| A stranger points at a better pool, and the safe moves there by itself | [`d2a5ef2b…8513df`](https://stellar.expert/explorer/testnet/tx/d2a5ef2b6f66f621a908ff23f2cbdf468b37011dd8d9f0fae1c9f2bbe08513df) |
| That pool closes, a stranger rings the bell, and the money comes home | [`fe0f70f3…812c14`](https://stellar.expert/explorer/testnet/tx/fe0f70f3ae9332ba9f23b8302e55870d6cedc2093b03558a04b2c9d9d6812c14) |
| Boris leaves with $2,500.0003450. He had put in $2,500 | [`17ee13f0…b4914c`](https://stellar.expert/explorer/testnet/tx/17ee13f0eef771f68b4437e43fd04bab520ba0da7afa15d89827e266f6b4914c) |

| Other contracts | |
| --- | --- |
| Blend's pool factory, our copy | [`CALNOTF2EGZF54BZELLT45BXNXX7XDARYZSQIM2PNYBMKJBKRBUA7GQT`](https://stellar.expert/explorer/testnet/contract/CALNOTF2EGZF54BZELLT45BXNXX7XDARYZSQIM2PNYBMKJBKRBUA7GQT) |
| Pool Better, honest | [`CCBWUHNN6JAS7UJOXSRCPSAH2IVU47W4AAOQSBPZ3V7YLOICBLGLJA7J`](https://stellar.expert/explorer/testnet/contract/CCBWUHNN6JAS7UJOXSRCPSAH2IVU47W4AAOQSBPZ3V7YLOICBLGLJA7J) |
| Pool Free Money, a thief's | [`CBK4TQMCJHYBCSYQ5BUINZ5AVAAXZ4JU6XWVXRAJE5AEZCJVP55MNQT2`](https://stellar.expert/explorer/testnet/contract/CBK4TQMCJHYBCSYQ5BUINZ5AVAAXZ4JU6XWVXRAJE5AEZCJVP55MNQT2) |

`npm install && npm run verify` looks all of them up again, and compares the safe's code with what you built.

Every pool, call and refusal is in [docs/TESTNET.md](docs/TESTNET.md) with its transaction, and in
[deployments/testnet.json](deployments/testnet.json) for machines.

## How to run

**All pages.** You need Node 22.12 or later.

```sh
npm install && npm start      # http://localhost:8080
```

There is nothing to configure. The home page is the pot. To be a second friend, open its link in a private window. The safe is
at http://localhost:8080/safe.html. Both talk to the contracts on testnet, and make a throwaway account in your browser. The
check is at http://localhost:8080/check.html, and reads the main network.

**A helper**, the stranger from the story, as a small program. Every two minutes it reads the meters, points the safe at the
pool that pays most, and rings the bell when an answer goes wrong or a coin waits at the pool's door. It makes its own
testnet account too. One of these is [always running](.github/workflows/helper.yml) for the live safe, and the demo
page shows when it last looked.

```sh
npm run helper                # or: npm run helper -- 3, for three rounds
```

**The contracts and every attack on them.** You need [Rust](https://rustup.rs) and
[Stellar CLI](https://developers.stellar.org/docs/tools/cli/install-cli) 30.0.1. `rust-toolchain.toml` brings the right
version of Rust.

```sh
npm test                      # stellar contract build && cargo test
cargo test -p attacks --features attacks/wasm      # the same, with the safe as real chain code
npm run test:js                                    # the pages, the helper and the alarm: no Rust, but npm install first
```

**Three friends and a theft, without a page:** `npm run trip`. It fills a pot on the live test network, tries to steal it in two
ways, pays the hotel, and gives everybody his part back.

**The whole story of the safe on testnet, from nothing.** It makes its own accounts, deploys everything and plays for about
twelve minutes. Run `stellar contract build` first.

```sh
npm run testnet
```

Optional environment variables: `PORT` for the page, `RPC_URL` for another Stellar RPC server. No secrets anywhere.

## What is real here, and what is not

| Real | Stands in for the real thing |
| --- | --- |
| The pots and the safe, live on testnet, and every transaction in the story | Dollars, XLM and BLND are test coins that we printed |
| A helper that watches the live safe around the clock | It is our own. Nobody else has come for the pay yet |
| Blend's own published chain code, not a mock-up | We deployed our own copy of it, because the story needs a thief's pool and a pool that closes |
| Every refusal on the pages, also every failed theft: look it up in the ledger | The price list is [set by hand](tests/price-list/src/lib.rs). On mainnet it would be the oracle of the first pool |
| The check: every pool, rate and answer on [its page](https://ashuujha.github.io/opensafe/check.html) comes from Stellar's main network | The first eleven pools come from Firebreak's census of 27 December. The alarm adds every pool that Blend's factories make later. Older ones that the census missed are missing here too |
| The six questions, asked about Blend's eleven real pools, [rebuilt in a test](tests/tests/six_questions.rs): only Fixed v2.1 passes | On testnet a week lasts one minute, and a pool may hold a quarter more after each one, not a tenth |

**Not finished**

- The helper on watch is ours, on GitHub's free machines. Until strangers come for the pay, that is one point of
  failure: if it stops, nobody rings the bell. It has no key and no rights, so it cannot move money wrongly. It can only
  fail to show up, and then the page says so.
- On the demo page you can move savings in from a closed pool, save, leave, and play the stranger. Changing the exit
  address works in the contract and in the tests, but has no button yet.
- We have talked to no real savers yet, and we know of no users.
- The pot has no real wallets yet, only throwaway accounts in the browser. The contract would take any Stellar address.
- The safe understands Blend pools only.

**What you still have to trust**

"No owner" does not mean "trust nobody". Whoever saves here trusts Blend's code and its pool factory, the price list of the
pool where the safe began, the company that issues the dollar, and our own code, which nobody has audited and nobody can
repair.

**What it cannot stop**

- A mistake in our own code. There is no upgrade, because whoever could upgrade could also take everything. If we find one,
  savers have to leave, and a new safe has to be deployed. We did that once already, on 29 December, and it was only easy
  because the money was play money.
- A price list that lies. The safe trusts the same one as the pool it started with. The real one of Fixed V2 knows three
  coins today, XLM, USDC and EURC, and the pools have all three already.
- A fault in Blend itself, or loans that turn bad faster than a pool's insurance can cover.
- The issuer of a dollar coin, who can freeze it.
- A pool with no cash left. Savers wait until borrowers pay back. Only money that came in after the safe's last move
  can leave before that.

A stress test on 29 December found five weaknesses in the rules of the safe itself. Three are closed, and
[hostile_tests.rs](tests/tests/hostile_tests.rs) holds the attacks that worked before and fail now: a big visit that
stopped the savings from earning, a helper who was paid while the savers lost, and a helper who rang the bell for his
own pay. Two are open, and a test shows each of them:

- The quarter limit can be passed by lending to the pool, moving the safe in and pulling out again, all in one
  transaction. In a test, the safe became 89% of the pool.
- A coin that waits at a pool's door, together with a wrong price for it on the shared list, can cost the savers most
  of what is lent out: $80,000 of $100,000 in a test. Naming the coin in time stops it
  ([this test](tests/tests/bell.rs) shows how), and the [helper](scripts/helper.mjs) now looks for such coins in every
  round. That makes the weakness smaller. It does not close it: the helper reads what the pools announced, and Stellar's
  servers forget that after about a week, while a coin can wait for months. A price oracle that lists its coins would
  show him the older ones too, but ours on testnet is set by hand and cannot. A second, independent price list would
  stop it too, and the safe has only one.

And one that no contract can close: a helper with a second address can ring under that name, and keep half of the pay
at risk. The other half is what it costs him.

## What comes next

1. Five conversations with people who really have savings in Blend's closed pool: would they sign once, and what would
   stop them?
2. An outside audit, before a single real dollar.
3. Mainnet with the oracle of the first pool, real weeks, and helpers who are not us.

## Who else does this

**The check.** [Firebreak](https://github.com/Dakshhhhh-ops/firebreak) is a lock for the people who build and own Blend
pools: it checks prices before a loan. DeFindex moves the money that people put into its vaults. As far as we found, neither
takes your address and tells you that your own savings in Blend have stopped earning. That is all that our check does.

**The safe.** Moving savings between lenders is not new. [DeFindex](https://docs.defindex.io) does it on Stellar today, audited and with
about [$17 million](https://defillama.com/protocol/defindex) inside. Whoever wants a savings vault now should look there,
not here. This is where the two differ:

| | A DeFindex vault | OpenSafe |
| --- | --- | --- |
| Who decides where the money goes | Its [managers](https://docs.defindex.io/integration-guide/vault-roles) | Nobody. Anyone may point, and the contract checks |
| Where it can go | The strategies [fixed when the vault was made](https://whalehub.io/blog/defindex-explained) | Any pool that passes the six questions, even one that opens later |
| Can somebody take the savings | No role can | There are no roles |
| Can the code change | Yes, by the manager, if the vault was made that way | No, so nobody can repair it either |
| Audits | OtterSec, Runtime Verification | None |
| Real money inside | About $17 million | None |

Other neighbours that we found are [Parachute](https://github.com/SohamJuneja/parachute), where anyone may rescue a Blend loan, and
[Postern](https://github.com/ROHANROOSWELT/Postern), where anyone may take savings out at a promised minimum once
their owner has signed. Most others name one agent and give it a budget. We read the front pages of about fifteen of
them and found none that puts these three together: a stranger who can only point, a contract that questions the pool
by itself and keeps asking, and pay that comes only out of the extra gain.

## Where things are

| | |
| --- | --- |
| [contracts/opensafe](contracts/opensafe/src) | The safe. `questions.rs` asks, `money.rs` moves, `books.rs` counts, `lib.rs` is what people can call |
| [contracts/pot](contracts/pot/src/lib.rs) | The pots. To the safe they are one saver like any other. The tests are in [pot.rs](tests/tests/pot.rs) |
| [contracts/tied-boss](contracts/tied-boss/src/lib.rs), [contracts/boss-maker](contracts/boss-maker/src/lib.rs) | A pool boss that can only open and close its pool, and the factory that makes them |
| [tests](tests) | A small world with Blend's real code, and everything that thieves try in it |
| [scripts/testnet.mjs](scripts/testnet.mjs) | Plays the story on testnet and writes it down |
| [web](web) | The pages. `index.html`, `pot.mjs`, `pots.mjs` and `jar.mjs` are the pot, `safe.html`, `app.mjs`, `show.mjs` and `stage.mjs` the safe, `check.html`, `check.mjs` and `blend.mjs` the check. `chain.mjs` talks to Stellar. No framework, nothing to compile |
| [scripts/watch.mjs](scripts/watch.mjs) | The alarm. It runs about once an hour and keeps what it read on the branch [watch](https://github.com/ashuujha/opensafe/tree/watch) |
| [scripts/telegram.mjs](scripts/telegram.mjs) | Posts what changed in a public Telegram channel, never twice. Without a bot it stays quiet |
| [vendor/blend](vendor) | Blend's published contracts, under their MIT licence |

## Credits

[Blend](https://github.com/blend-capital) for the pools. [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase draws the code. [Firebreak](https://github.com/Dakshhhhh-ops/firebreak) for its
census of Blend's pools and depositors, and [Postern](https://github.com/ROHANROOSWELT/Postern) for the rates of both
pools. All the code here was written during Stellar Hacks: Full Orbit, with the help of an AI coding assistant.

MIT licence.

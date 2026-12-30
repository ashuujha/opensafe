# For agents and for judges in a hurry

Start the demo: `npm install && npm start`, then open http://localhost:8080. It needs Node 22.12 or later and nothing
else. The home page is the pot that friends fill together. Its link in a private window is a second friend. The safe behind it is
at http://localhost:8080/safe.html. Both talk to the contracts in `deployments/testnet.json` on the test network. The page at
http://localhost:8080/check.html checks real savings on Stellar's main network.

Check the contracts: `npm test` builds them and runs all attacks. It needs Rust (`rust-toolchain.toml` picks the
version) and Stellar CLI 30.0.1. The tests read the built chain code, so build before you test.

| Command | What it does |
| --- | --- |
| `stellar contract build` | Builds every contract into `target/wasm32v1-none/release` |
| `cargo test` | 74 tests with the contracts as plain Rust: 57 of the safe, 17 of the pots |
| `cargo test -p attacks --features attacks/wasm` | The same tests with both as real chain code |
| `WALKS=20 STEPS=600 cargo test -p attacks --test by_chance -- --nocapture` | Longer walks by chance |
| `npm run guards` | Switches off every guard of the safe and of the pots, one at a time, and shows which test notices. About an hour. `npm run guards -- pot` for the pots alone |
| `npm run verify` | Looks up every transaction in the record again, and compares the code of the safe and of the pots with your build |
| `npm run test:js` | 53 tests of the pot's link and its thefts, of the helper, of the check of real pools, of its alarm, of the way to Telegram and of the show |
| `npm run trip` | Three friends, one pot, two thefts and a hotel, without a page, on the live test network |
| `npm run drill` | The whole show without a page, on the live test network, with the time that every step took |
| `node scripts/watch.mjs <folder>` | One reading of Blend's real pools on the main network, compared with the last one in the folder |
| `npm run helper -- 3` | Three rounds of a helper that watches the live safe on testnet |
| `npm run testnet` | Deploys everything anew on testnet and plays the story, in about twelve minutes |

Environment variables, all optional: `PORT` (demo page), `RPC_URL` (another RPC server), `WALKS`, `STEPS`, `FROM` and
`POOLS` (longer tests). No secret is needed: every account is made fresh and thrown away. Only the alarm on
GitHub has one, the token of the bot that posts in the Telegram channel.

Look at one thing on chain without installing anything:

```sh
stellar contract invoke --network testnet --source-account <any funded account> --id <OpenSafe> --send=no -- ask --place <a pool>
```

It answers 0 for a pool that passes, or the number of the first question that went wrong.

House rules for changes: a new rule in a contract needs a test in `tests/tests` that fails without it. Trust addresses,
never code fingerprints. Look functions write nothing.

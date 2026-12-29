# Bundled code

`blend/` is Blend's own contract kit, from https://github.com/blend-capital/blend-contract-sdk at commit
`ab850bc89b016e7ea35a472a05c194993c33b45e`, under its MIT licence (see `blend/LICENSE`). It holds the published chain code of Blend's pools,
pool factory, insurance and emitter, and a test fixture that sets them all up.

The one change here: it is built against soroban-sdk 30, so that it can share a test world with OpenSafe.
The chain code in `blend/wasm` is untouched.

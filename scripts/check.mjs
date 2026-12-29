// Is the test network there, and which protocol does it speak?
const RPC = process.env.RPC_URL ?? "https://soroban-testnet.stellar.org";
const ask = async (method) => {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method });
  const answer = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body });
  return (await answer.json()).result;
};
console.log("health ", await ask("getHealth"));
console.log("network", await ask("getNetwork"));
console.log("ledger ", await ask("getLatestLedger"));

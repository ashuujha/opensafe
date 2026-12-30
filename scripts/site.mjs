// Puts the demo page together in site/: the page, the record of what happened on testnet, Stellar's SDK
// a maker of QR codes, and two fonts. There is nothing to compile.
import * as sdk from "@stellar/stellar-sdk";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
export const site = `${root}site`;

const SDK = `${root}node_modules/@stellar/stellar-sdk/dist/stellar-sdk.min.js`;
const QR = `${root}node_modules/qrcode-generator/dist/qrcode.mjs`;
const FONTS = {
  "londrina-900": "londrina-solid/files/londrina-solid-latin-900-normal",
  "work-400": "work-sans/files/work-sans-latin-400-normal",
  "work-600": "work-sans/files/work-sans-latin-600-normal",
};

export function build() {
  rmSync(site, { recursive: true, force: true });
  mkdirSync(`${site}/vendor`, { recursive: true });
  cpSync(`${root}web`, site, { recursive: true });
  cpSync(`${root}deployments/testnet.json`, `${site}/testnet.json`);
  cpSync(SDK, `${site}/vendor/stellar-sdk.min.js`);
  cpSync(QR, `${site}/vendor/qrcode.mjs`);
  for (const [name, path] of Object.entries(FONTS)) {
    cpSync(`${root}node_modules/@fontsource/${path}.woff2`, `${site}/vendor/${name}.woff2`);
  }
  // The SDK for browsers is one plain script. This makes it importable under its usual name.
  const names = Object.keys(sdk).filter((name) => name !== "default");
  const lines = names.map((name) => `export const ${name} = StellarSdk.${name};`);
  writeFileSync(`${site}/vendor/stellar-sdk.mjs`, `const { StellarSdk } = globalThis;\n${lines.join("\n")}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build();
  console.log(`built ${site}`);
}

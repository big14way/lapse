/**
 * How much USDC spenders could take, account by account.
 *
 * Takes the approvals saved by `lapse scan --events`, keeps the allowances that
 * are still open in ledger state now, and for each owner takes the USDC balance
 * or the open allowance, whichever is smaller.
 *
 *   gunzip -k packages/core/data/approvals.mainnet.jsonl.gz
 *   node scripts/exposure.mjs packages/core/data/approvals.mainnet.jsonl
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  NETWORKS,
  balanceOf,
  readBalances,
  readTokens,
  summarize,
  verifyOpen,
} from "../packages/core/dist/index.js";

const require = createRequire(new URL("../packages/core/package.json", import.meta.url));
const { rpc } = require("@stellar/stellar-sdk");

const USDC = "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const path = process.argv[2];
if (!path) throw new Error("usage: node scripts/exposure.mjs <approvals.jsonl>");

const events = readFileSync(path, "utf8")
  .split("\n")
  .filter((line) => line.trim() !== "")
  .map((line) => {
    const event = JSON.parse(line);
    return { ...event, amount: BigInt(event.amount) };
  });
const ledgers = events.map((event) => event.ledger);
const summary = summarize(events, {
  fromLedger: ledgers.reduce((a, b) => Math.min(a, b)),
  toLedger: ledgers.reduce((a, b) => Math.max(a, b)),
});

const network = NETWORKS.mainnet;
const server = new rpc.Server(network.rpcUrl);
const tokens = await readTokens(server, network, summary.expectedOpen.map((grant) => grant.token));
const { open, latestLedger } = await verifyOpen(server, summary.expectedOpen, tokens);
const usdc = open.filter((grant) => tokens.get(grant.token)?.name === USDC);
const balances = await readBalances(
  server,
  usdc.map((grant) => ({ address: grant.from, token: grant.token })),
  tokens,
);

/** Dollars in reach for each owner that has any, smallest first. */
function inReach(grants) {
  const allowed = new Map();
  for (const grant of grants) {
    allowed.set(grant.from, (allowed.get(grant.from) ?? 0n) + grant.currentAmount);
  }
  return [...allowed]
    .map(([address, amount]) => {
      const balance = balanceOf(balances, { address, token: usdc[0].token }) ?? 0n;
      return Number(amount < balance ? amount : balance) / 1e7;
    })
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
}

const total = (values) => values.reduce((a, b) => a + b, 0);
const perSpender = Map.groupBy(usdc, (grant) => grant.spender);
const [largest, grants] = [...perSpender].sort((a, b) => b[1].length - a[1].length)[0];
const perOwner = Map.groupBy(open, (grant) => grant.from);
const values = inReach(usdc);

console.log(`Read ${new Date().toISOString().slice(0, 10)} at ledger ${latestLedger}`);
console.log(`Open allowances                ${open.length}, from ${perOwner.size} owners`);
console.log(`Owners with exactly one        ${[...perOwner.values()].filter((g) => g.length === 1).length}`);
console.log(`Accounts with USDC in reach    ${values.length}`);
console.log(`USDC in reach                  ${total(values).toFixed(2)}`);
console.log(`Median account                 ${values[Math.floor((values.length - 1) / 2)].toFixed(2)}`);
console.log(`Accounts with 100 or more      ${values.filter((v) => v >= 100).length}`);
console.log(`Accounts with 1,000 or more    ${values.filter((v) => v >= 1000).length}`);
console.log(`Largest spender ${largest}: ${total(inReach(grants)).toFixed(2)} USDC, ${grants.length} allowances`);

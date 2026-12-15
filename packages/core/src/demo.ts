import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import { SECONDS_PER_LEDGER, type NetworkConfig } from "./networks.js";
import { I128_MAX } from "./types.js";

/** One allowance the demo opens. */
export interface DemoGrant {
  token: string;
  spender: string;
  amount: bigint;
  liveUntilLedger: number;
}

const LEDGERS_PER_DAY = 86_400 / SECONDS_PER_LEDGER;
const STROOPS = 10_000_000n;

/** Amount (in XLM) and lifetime (in days) of each demo allowance: a spread like the one seen on Mainnet. */
const DEMO_SHAPE: readonly { amount: bigint; days: number }[] = [
  { amount: I128_MAX, days: 170 },
  { amount: 5_000n * STROOPS, days: 30 },
  { amount: 250n * STROOPS, days: 30 },
  { amount: 100n * STROOPS, days: 7 },
  { amount: 25n * STROOPS, days: 7 },
  { amount: 10n * STROOPS, days: 1 },
];

/** The demo allowances: test XLM, each to a fresh address nobody holds the key of after this call. */
export function demoGrants(network: NetworkConfig, latestLedger: number): DemoGrant[] {
  const token = Asset.native().contractId(network.passphrase);
  return DEMO_SHAPE.map(({ amount, days }) => ({
    token,
    spender: Keypair.random().publicKey(),
    amount,
    liveUntilLedger: latestLedger + days * LEDGERS_PER_DAY,
  }));
}

/** A grant as the demo-seed contract expects it: a map with its keys in sorted order. */
export function grantToScVal(grant: DemoGrant): xdr.ScVal {
  const entry = (key: string, val: xdr.ScVal): xdr.ScMapEntry =>
    new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });
  return xdr.ScVal.scvMap([
    entry("amount", nativeToScVal(grant.amount, { type: "i128" })),
    entry("live_until_ledger", xdr.ScVal.scvU32(grant.liveUntilLedger)),
    entry("spender", Address.fromString(grant.spender).toScVal()),
    entry("token", Address.fromString(grant.token).toScVal()),
  ]);
}

/** The contract call that opens `grants` for `owner` through the demo-seed contract. */
export function demoOperation(
  network: NetworkConfig,
  owner: string,
  grants: readonly DemoGrant[],
): xdr.Operation {
  if (network.demoSeedId === null) {
    throw new Error(`The demo is not available on ${network.name}.`);
  }
  return new Contract(network.demoSeedId).call(
    "open",
    Address.fromString(owner).toScVal(),
    xdr.ScVal.scvVec(grants.map(grantToScVal)),
  );
}

/**
 * Builds the unsigned transaction that opens the demo allowances for `owner`
 * in one call, on a network where the demo-seed contract is deployed.
 *
 * `owner` must be an ordinary account. For a contract account, pass
 * `demoOperation` to `prepareOwnerCall` instead.
 */
export async function buildDemoTransaction(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
): Promise<{ transaction: Transaction; grants: DemoGrant[] }> {
  if (!owner.startsWith("G")) {
    throw new Error("The demo needs an ordinary account (a G… address).");
  }
  const { sequence } = await server.getLatestLedger();
  const grants = demoGrants(network, sequence);
  const operation = demoOperation(network, owner, grants);
  const account = await server.getAccount(owner);
  const draft = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(operation)
    .setTimeout(300)
    .build();
  return { transaction: await server.prepareTransaction(draft), grants };
}

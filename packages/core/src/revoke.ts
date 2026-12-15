import {
  Address,
  Contract,
  nativeToScVal,
  rpc,
  TransactionBuilder,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import { chunk } from "./keys.js";
import { MAX_ITEMS_PER_BATCH, type NetworkConfig } from "./networks.js";
import { uniquePairs } from "./registry.js";
import type { Pair } from "./types.js";

/** Base fee offered per transaction, in stroops. The resource fee is added by simulation. */
const BASE_FEE = "1000";

/** Seconds a built transaction stays valid, so there is time to read and sign it. */
const SIGNING_WINDOW_SECONDS = 300;

/** A `(token, spender)` pair as the batch-revoke contract's `Item` struct. */
export function itemToScVal(pair: Pair): xdr.ScVal {
  // Struct fields are a map with keys in sorted order: "spender" sorts before "token".
  return xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("spender"),
      val: Address.fromString(pair.spender).toScVal(),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("token"),
      val: Address.fromString(pair.token).toScVal(),
    }),
  ]);
}

/**
 * Splits the allowances to close into the contract calls that will close them.
 *
 * A single allowance is closed on the token itself. Several go through the
 * batch-revoke contract, at most 50 per call. Where the batch contract is not
 * deployed, each allowance gets its own call.
 */
export function planRevoke(network: NetworkConfig, items: readonly Pair[]): Pair[][] {
  const unique = uniquePairs(items);
  if (unique.length <= 1 || network.batchRevokeId === null) return unique.map((item) => [item]);
  return chunk(unique, MAX_ITEMS_PER_BATCH);
}

/**
 * The contract calls that set the given allowances of `owner` to zero, one
 * per group of `planRevoke`, with how many allowances each closes.
 */
export function revokeOperations(
  network: NetworkConfig,
  owner: string,
  items: readonly Pair[],
): { operation: xdr.Operation; count: number }[] {
  const from = Address.fromString(owner).toScVal();
  return planRevoke(network, items).map((group) => {
    const [only] = group;
    const operation =
      group.length === 1 && only
        ? new Contract(only.token).call(
            "approve",
            from,
            Address.fromString(only.spender).toScVal(),
            nativeToScVal(0n, { type: "i128" }),
            xdr.ScVal.scvU32(0),
          )
        : new Contract(network.batchRevokeId!).call(
            "revoke",
            from,
            xdr.ScVal.scvVec(group.map(itemToScVal)),
          );
    return { operation, count: group.length };
  });
}

/**
 * Builds the unsigned transactions that set the given allowances of `owner`
 * to zero, ready for a wallet to sign in order.
 *
 * `owner` must be an ordinary account (a `G…` address): it is the source of
 * the transactions, so its signature on each one also authorizes the calls.
 * For a contract account, pass each of `revokeOperations` to
 * `prepareOwnerCall` instead.
 */
export async function buildRevokeTransactions(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
  items: readonly Pair[],
): Promise<Transaction[]> {
  if (!owner.startsWith("G")) {
    throw new Error("Revoking needs an ordinary account (a G… address) as the owner.");
  }
  const calls = revokeOperations(network, owner, items);
  if (calls.length === 0) return [];

  // One Account object for all of them: each build() moves its sequence number on by one.
  const account = await server.getAccount(owner);
  const transactions: Transaction[] = [];

  for (const { operation } of calls) {
    const draft = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: network.passphrase,
    })
      .addOperation(operation)
      .setTimeout(SIGNING_WINDOW_SECONDS)
      .build();
    transactions.push(await server.prepareTransaction(draft));
  }
  return transactions;
}

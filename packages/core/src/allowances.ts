import { Address, nativeToScVal, rpc, scValToNative } from "@stellar/stellar-sdk";
import { chunk, sacAllowanceKey } from "./keys.js";
import { MAX_KEYS_PER_REQUEST, SECONDS_PER_LEDGER, type NetworkConfig } from "./networks.js";
import { inParallel, withRetries } from "./pace.js";
import { simulateRead } from "./simulate.js";
import { I128_MAX, type Allowance, type Pair, type TokenInfo } from "./types.js";

export interface AllowanceReport {
  /** The ledger the answers are true for. */
  latestLedger: number;
  /** Open allowances, largest exposure first. */
  allowances: Allowance[];
  /** How many (token, spender) pairs were checked to find them. */
  pairsChecked: number;
}

const expiryDate = (liveUntilLedger: number, latestLedger: number, now: Date): Date =>
  new Date(now.getTime() + (liveUntilLedger - latestLedger) * SECONDS_PER_LEDGER * 1000);

/**
 * Reads which of the given pairs are open allowances of `owner` right now.
 *
 * Stellar Asset Contract allowances are read straight from ledger state, up to
 * 200 per request, which gives both the amount and the expiry ledger. Other
 * tokens are asked through their `allowance` function, which gives the amount
 * only.
 */
export async function readAllowances(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
  pairs: readonly Pair[],
  tokens: ReadonlyMap<string, TokenInfo>,
  now: Date = new Date(),
): Promise<AllowanceReport> {
  const assetPairs = pairs.filter((pair) => tokens.get(pair.token)?.isStellarAsset === true);
  const otherPairs = pairs.filter((pair) => tokens.get(pair.token)?.isStellarAsset === false);
  const allowances: Allowance[] = [];
  let latestLedger = 0;

  // The groups do not depend on each other, so they are asked for at the same time.
  const groups = await inParallel(chunk(assetPairs, MAX_KEYS_PER_REQUEST), 3, async (group) => {
    const keys = group.map((pair) => sacAllowanceKey(pair.token, owner, pair.spender));
    const pairByKey = new Map(keys.map((key, i) => [key.toXDR("base64"), group[i]!]));
    return { pairByKey, response: await withRetries(3, () => server.getLedgerEntries(...keys)) };
  });
  for (const { pairByKey, response } of groups) {
    latestLedger = Math.max(latestLedger, response.latestLedger);

    for (const entry of response.entries) {
      const pair = pairByKey.get(entry.key.toXDR("base64"));
      if (!pair || entry.val.type !== "contractData") continue;
      const value = scValToNative(entry.val.contractData.val) as {
        amount?: unknown;
        live_until_ledger?: unknown;
      };
      if (typeof value.amount !== "bigint" || typeof value.live_until_ledger !== "number") continue;
      if (value.amount <= 0n || value.live_until_ledger < response.latestLedger) continue;
      allowances.push({
        token: pair.token,
        spender: pair.spender,
        amount: value.amount,
        liveUntilLedger: value.live_until_ledger,
        expiresAt: expiryDate(value.live_until_ledger, response.latestLedger, now),
        unlimited: value.amount === I128_MAX,
      });
    }
  }

  if (otherPairs.length > 0) {
    latestLedger ||= (await server.getLatestLedger()).sequence;
    const ownerArg = Address.fromString(owner).toScVal();
    const amounts = await inParallel(otherPairs, 4, (pair) =>
      simulateRead(server, network, pair.token, "allowance", [
        ownerArg,
        nativeToScVal(pair.spender, { type: "address" }),
      ]),
    );
    otherPairs.forEach((pair, i) => {
      const result = amounts[i];
      const amount: unknown = result ? scValToNative(result) : null;
      if (typeof amount !== "bigint" || amount <= 0n) return;
      allowances.push({
        token: pair.token,
        spender: pair.spender,
        amount,
        liveUntilLedger: null,
        expiresAt: null,
        unlimited: amount === I128_MAX,
      });
    });
  }

  allowances.sort((a, b) =>
    a.amount === b.amount ? a.spender.localeCompare(b.spender) : a.amount > b.amount ? -1 : 1,
  );
  return { latestLedger, allowances, pairsChecked: assetPairs.length + otherPairs.length };
}

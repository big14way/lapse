import { rpc, scValToNative } from "@stellar/stellar-sdk";
import type { Grant } from "./census.js";
import { chunk, sacAllowanceKey } from "./keys.js";
import { MAX_KEYS_PER_REQUEST } from "./networks.js";
import type { TokenInfo } from "./types.js";

/** A grant confirmed open in ledger state, with its amount and expiry as they are now. */
export interface OpenGrant extends Grant {
  currentAmount: bigint;
  currentLiveUntilLedger: number;
}

export interface VerifyResult {
  latestLedger: number;
  /** Grants whose allowance entry exists, is above zero and has not expired. */
  open: OpenGrant[];
  /** Grants on Stellar Asset Contracts, which is what could be checked. */
  checked: number;
  /** Grants on other tokens, whose storage layout is not known. Not checked. */
  notChecked: number;
}

/**
 * Checks grants found in events against current ledger state.
 *
 * Events say what an owner approved. They do not say what is left: the spender
 * may have used the allowance up since. This reads each allowance entry of a
 * Stellar Asset Contract, 200 per request, and keeps the ones still open.
 */
export async function verifyOpen(
  server: rpc.Server,
  grants: readonly Grant[],
  tokens: ReadonlyMap<string, TokenInfo>,
  onProgress?: (done: number, total: number) => void,
): Promise<VerifyResult> {
  const checkable = grants.filter((grant) => tokens.get(grant.token)?.isStellarAsset === true);
  const open: OpenGrant[] = [];
  let latestLedger = 0;
  let done = 0;

  for (const group of chunk(checkable, MAX_KEYS_PER_REQUEST)) {
    const keys = group.map((grant) => sacAllowanceKey(grant.token, grant.from, grant.spender));
    const byKey = new Map(keys.map((key, i) => [key.toXDR("base64"), group[i]!]));
    const response = await server.getLedgerEntries(...keys);
    latestLedger = Math.max(latestLedger, response.latestLedger);

    for (const entry of response.entries) {
      const grant = byKey.get(entry.key.toXDR("base64"));
      if (!grant || entry.val.type !== "contractData") continue;
      const value = scValToNative(entry.val.contractData.val) as {
        amount?: unknown;
        live_until_ledger?: unknown;
      };
      if (typeof value.amount !== "bigint" || typeof value.live_until_ledger !== "number") continue;
      if (value.amount <= 0n || value.live_until_ledger < response.latestLedger) continue;
      open.push({
        ...grant,
        currentAmount: value.amount,
        currentLiveUntilLedger: value.live_until_ledger,
      });
    }
    done += group.length;
    onProgress?.(done, checkable.length);
  }

  return { latestLedger, open, checked: checkable.length, notChecked: grants.length - checkable.length };
}

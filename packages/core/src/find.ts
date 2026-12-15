import { rpc } from "@stellar/stellar-sdk";
import { readAllowances, type AllowanceReport } from "./allowances.js";
import { collectApproveEvents } from "./events.js";
import type { NetworkConfig } from "./networks.js";
import { candidatePairs, registryTokens, type Registry } from "./registry.js";
import { readTokens } from "./tokens.js";
import type { ApproveEvent, Pair, TokenInfo } from "./types.js";

export interface FindResult extends AllowanceReport {
  tokens: Map<string, TokenInfo>;
  /** The account's own approvals found in the RPC's event window, newest first. */
  recentApprovals: ApproveEvent[];
}

/**
 * Finds the open allowances of one account.
 *
 * Two sources give the pairs to check. The account's own `approve` events from
 * the last days name its recent spenders exactly. The registry names every
 * spender seen on the network, which is how an allowance granted months ago is
 * found. Each candidate is then read from current ledger state, so the answer
 * does not depend on having seen the approval itself.
 *
 * What this cannot find: an allowance to a spender that appears in neither
 * source.
 */
export async function findAllowances(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
  registry: Registry,
  knownTokens: ReadonlyMap<string, TokenInfo> = new Map(),
): Promise<FindResult> {
  // The registry's tokens are known up front, so their details are read while
  // the account's recent approvals are being looked up.
  const registryTokenIds = registryTokens(registry);
  const [{ health, recentApprovals }, tokens] = await Promise.all([
    (async () => {
      const health = await server.getHealth();
      const recentApprovals = await collectApproveEvents(server, {
        // A few ledgers of margin: the oldest ledger can fall out of the window mid-request.
        startLedger: health.oldestLedger + 20,
        endLedger: health.latestLedger,
        owner,
      });
      recentApprovals.reverse();
      return { health, recentApprovals };
    })(),
    readTokens(server, network, registryTokenIds, knownTokens),
  ]);

  const recentPairs: Pair[] = recentApprovals.map(({ token, spender }) => ({ token, spender }));
  const newTokenIds = [...new Set(recentPairs.map((pair) => pair.token))].filter((id) => !tokens.has(id));
  if (newTokenIds.length > 0) {
    for (const [id, info] of await readTokens(server, network, newTokenIds, knownTokens)) tokens.set(id, info);
  }
  const pairs = candidatePairs(
    registry,
    (token) => tokens.get(token)?.isStellarAsset === true,
    recentPairs,
  );

  const report = await readAllowances(server, network, owner, pairs, tokens);
  // With nothing to check, no entry was read, so the ledger comes from the health call.
  return {
    ...report,
    latestLedger: report.latestLedger || health.latestLedger,
    tokens,
    recentApprovals,
  };
}

/**
 * Reads the given pairs only: which of them are open allowances of `owner`
 * right now. This is the quick check after closing or opening allowances,
 * when the pairs are already known and nothing else needs to be looked for.
 */
export async function recheckAllowances(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
  pairs: readonly Pair[],
  knownTokens: ReadonlyMap<string, TokenInfo> = new Map(),
): Promise<FindResult> {
  const tokens = await readTokens(
    server,
    network,
    pairs.map((pair) => pair.token),
    knownTokens,
  );
  const report = await readAllowances(server, network, owner, pairs, tokens);
  const latestLedger = report.latestLedger || (await server.getLatestLedger()).sequence;
  return { ...report, latestLedger, tokens, recentApprovals: [] };
}

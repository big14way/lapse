import { rpc } from "@stellar/stellar-sdk";
import { readAllowances, type AllowanceReport } from "./allowances.js";
import { scanApproveEvents } from "./events.js";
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
): Promise<FindResult> {
  const health = await server.getHealth();
  const recentApprovals: ApproveEvent[] = [];
  for await (const event of scanApproveEvents(server, {
    // A few ledgers of margin: the oldest ledger can fall out of the window mid-request.
    startLedger: health.oldestLedger + 20,
    owner,
  })) {
    recentApprovals.push(event);
  }
  recentApprovals.reverse();

  const recentPairs: Pair[] = recentApprovals.map(({ token, spender }) => ({ token, spender }));
  const tokenIds = [...new Set([...registryTokens(registry), ...recentPairs.map((p) => p.token)])];
  const tokens = await readTokens(server, network, tokenIds);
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

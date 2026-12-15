import type { NetworkName } from "./networks.js";
import type { ApproveEvent, Pair } from "./types.js";

/** A (token, spender) pair that has appeared in at least one `approve` event. */
export interface RegistryEntry extends Pair {
  /** How many approvals to this spender on this token were seen. */
  approvals: number;
  /** The most recent ledger one was seen in. */
  lastLedger: number;
}

/**
 * Every (token, spender) pair seen in `approve` events on one network.
 *
 * The RPC keeps events for about seven days, but an allowance can stay open
 * for months. The registry is what lets Lapse find an old allowance without
 * an indexer: it remembers which spenders exist, and the allowance itself is
 * then read from current ledger state.
 */
export interface Registry {
  network: NetworkName;
  /** First and last ledger covered by the scans that built it. */
  fromLedger: number | null;
  toLedger: number | null;
  entries: RegistryEntry[];
}

export function emptyRegistry(network: NetworkName): Registry {
  return { network, fromLedger: null, toLedger: null, entries: [] };
}

const keyOf = (pair: Pair): string => `${pair.token}:${pair.spender}`;

/** Returns a new registry that also covers `events`, read from the given ledger range. */
export function mergeEvents(
  registry: Registry,
  events: Iterable<ApproveEvent>,
  range: { fromLedger: number; toLedger: number },
): Registry {
  const byKey = new Map(registry.entries.map((entry) => [keyOf(entry), { ...entry }]));
  for (const event of events) {
    // A zero approval closes an allowance. It says nothing about a spender being in use.
    if (event.amount === 0n) continue;
    const existing = byKey.get(keyOf(event));
    if (existing) {
      existing.approvals += 1;
      existing.lastLedger = Math.max(existing.lastLedger, event.ledger);
    } else {
      byKey.set(keyOf(event), {
        token: event.token,
        spender: event.spender,
        approvals: 1,
        lastLedger: event.ledger,
      });
    }
  }
  const entries = [...byKey.values()].sort(
    (a, b) => b.approvals - a.approvals || keyOf(a).localeCompare(keyOf(b)),
  );
  return {
    network: registry.network,
    fromLedger: Math.min(registry.fromLedger ?? range.fromLedger, range.fromLedger),
    toLedger: Math.max(registry.toLedger ?? range.toLedger, range.toLedger),
    entries,
  };
}

/** Every token in the registry, most approved first. */
export function registryTokens(registry: Registry): string[] {
  return [...new Set(registry.entries.map((entry) => entry.token))];
}

/** Every spender in the registry, most approved first. */
export function registrySpenders(registry: Registry): string[] {
  return [...new Set(registry.entries.map((entry) => entry.spender))];
}

/** Removes duplicate pairs, keeping the first occurrence of each. */
export function uniquePairs(pairs: Iterable<Pair>): Pair[] {
  const byKey = new Map<string, Pair>();
  for (const pair of pairs) {
    if (!byKey.has(keyOf(pair))) byKey.set(keyOf(pair), { token: pair.token, spender: pair.spender });
  }
  return [...byKey.values()];
}

/**
 * The pairs worth checking for one account.
 *
 * For a Stellar Asset Contract an allowance is one cheap ledger read, so every
 * known spender is checked against every such token. For a token deployed from
 * Wasm each check is a simulated call, so only the pairs actually seen together
 * are checked.
 */
export function candidatePairs(
  registry: Registry,
  isStellarAsset: (token: string) => boolean,
  extra: Iterable<Pair> = [],
): Pair[] {
  const spenders = registrySpenders(registry);
  const pairs: Pair[] = [...extra];
  for (const token of registryTokens(registry)) {
    if (!isStellarAsset(token)) continue;
    for (const spender of spenders) pairs.push({ token, spender });
  }
  pairs.push(...registry.entries);
  return uniquePairs(pairs);
}

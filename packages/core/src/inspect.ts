import { rpc } from "@stellar/stellar-sdk";
import { balanceOf, readBalances } from "./balances.js";
import { findAllowances } from "./find.js";
import type { NetworkConfig } from "./networks.js";
import type { Registry } from "./registry.js";
import { readSpender, type SpenderInfo } from "./spenders.js";
import type { Allowance, TokenInfo } from "./types.js";

/** An open allowance with what is needed to judge it. */
export interface Finding extends Allowance {
  /** The owner's balance of the token, or null when it could not be read. */
  balance: bigint | null;
  /**
   * What the spender could take right now: the balance or the allowance,
   * whichever is smaller. Null when the balance is unknown.
   */
  inReach: bigint | null;
}

export interface Inspection {
  owner: string;
  latestLedger: number;
  pairsChecked: number;
  findings: Finding[];
  tokens: Map<string, TokenInfo>;
  spenders: Map<string, SpenderInfo>;
}

/** What a spender could take: the smaller of the balance and the allowance. */
export function reach(balance: bigint | null, allowance: bigint): bigint | null {
  if (balance === null) return null;
  if (balance <= 0n) return 0n;
  return balance < allowance ? balance : allowance;
}

/** Puts the allowances that expose most first: no limit, then code that can change, then latest expiry. */
export function byExposure(
  spenders: ReadonlyMap<string, SpenderInfo>,
): (a: Finding, b: Finding) => number {
  const upgradeable = (finding: Finding): number =>
    spenders.get(finding.spender)?.upgradeFunction ? 1 : 0;
  return (a, b) =>
    Number(b.unlimited) - Number(a.unlimited) ||
    upgradeable(b) - upgradeable(a) ||
    (b.liveUntilLedger ?? 0) - (a.liveUntilLedger ?? 0);
}

/**
 * Finds an account's open allowances and reads, for each, the balance behind
 * it and what kind of spender holds it.
 *
 * `knownSpenders` saves downloading a spender's code when it has been read
 * before; anything missing from it is read from the network.
 */
export async function inspectAccount(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
  registry: Registry,
  knownSpenders: ReadonlyMap<string, SpenderInfo> = new Map(),
): Promise<Inspection> {
  const found = await findAllowances(server, network, owner, registry);
  const balances = await readBalances(
    server,
    found.allowances.map((allowance) => ({ address: owner, token: allowance.token })),
    found.tokens,
  );

  const spenders = new Map<string, SpenderInfo>();
  for (const id of new Set(found.allowances.map((allowance) => allowance.spender))) {
    spenders.set(id, knownSpenders.get(id) ?? (await readSpender(server, id)));
  }

  const findings = found.allowances.map((allowance): Finding => {
    const balance = balanceOf(balances, { address: owner, token: allowance.token });
    return { ...allowance, balance, inReach: reach(balance, allowance.amount) };
  });
  findings.sort(byExposure(spenders));

  return {
    owner,
    latestLedger: found.latestLedger,
    pairsChecked: found.pairsChecked,
    findings,
    tokens: found.tokens,
    spenders,
  };
}

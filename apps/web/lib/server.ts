import { rpc, StrKey } from "@stellar/stellar-sdk";
import {
  MAX_ITEMS_PER_BATCH,
  NETWORKS,
  emptyRegistry,
  formatAmount,
  inspectAccount,
  nameIndex,
  tokenLabel,
  type AddressName,
  type Inspection,
  type NameFile,
  type NetworkConfig,
  type Pair,
  type Registry,
  type SpenderInfo,
  type TokenInfo,
} from "@lapse/core";
import namesMainnet from "@lapse/core/data/names.mainnet.json";
import registryMainnet from "@lapse/core/data/registry.mainnet.json";
import spendersMainnet from "@lapse/core/data/spenders.mainnet.json";
import tokensMainnet from "@lapse/core/data/tokens.mainnet.json";
import type { InspectionView, NetworkName } from "./view";

/**
 * The data that ships with @lapse/core: the spender registry built by
 * `lapse scan`, what `lapse spenders` learned about each spender and the
 * token details saved by `lapse tokens`. Testnet
 * has no registry: there, an account's own recent approvals are enough.
 */
const registries: Record<NetworkName, Registry> = {
  mainnet: registryMainnet as Registry,
  testnet: emptyRegistry("testnet"),
};

const spenders: Record<NetworkName, Map<string, SpenderInfo>> = {
  mainnet: new Map((spendersMainnet as SpenderInfo[]).map((info) => [info.id, info])),
  testnet: new Map(),
};

const tokens: Record<NetworkName, Map<string, TokenInfo>> = {
  mainnet: new Map((tokensMainnet as TokenInfo[]).map((info) => [info.id, info])),
  testnet: new Map(),
};

/**
 * Published names for spenders, saved by `lapse names` from StellarExpert's
 * public directory. The directory covers Mainnet only.
 */
const names: Record<NetworkName, Map<string, AddressName>> = {
  mainnet: nameIndex((namesMainnet as NameFile).names),
  testnet: new Map(),
};

export function networkOf(name: string | null): NetworkConfig | null {
  return name === "testnet" || name === "mainnet" ? NETWORKS[name] : null;
}

export function serverFor(network: NetworkConfig): rpc.Server {
  return new rpc.Server(network.rpcUrl);
}

export function registryFor(network: NetworkConfig): Registry {
  return registries[network.name];
}

export function knownSpenders(network: NetworkConfig): Map<string, SpenderInfo> {
  return spenders[network.name];
}

/** True for an account (`G…`) or contract (`C…`) address. */
export function isAddress(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value);
}

/**
 * Reads an account's open allowances. With `only`, nothing is searched for:
 * just those token and spender pairs are read again, which takes one request.
 */
export async function inspect(
  network: NetworkConfig,
  owner: string,
  only?: readonly Pair[],
): Promise<InspectionView> {
  const known = knownSpenders(network);
  const report = await inspectAccount(serverFor(network), network, owner, registryFor(network), {
    knownSpenders: known,
    knownTokens: tokens[network.name],
    ...(only ? { only } : {}),
  });
  // Keep what was just learned, so the next request does not ask for it again.
  for (const [id, info] of report.spenders) known.set(id, info);
  for (const [id, info] of report.tokens) tokens[network.name].set(id, info);
  return toView(network, report);
}

export function toView(network: NetworkConfig, report: Inspection): InspectionView {
  return {
    network: network.name,
    owner: report.owner,
    latestLedger: report.latestLedger,
    pairsChecked: report.pairsChecked,
    batchAvailable: network.batchRevokeId !== null,
    batchSize: MAX_ITEMS_PER_BATCH,
    findings: report.findings.map((finding) => {
      const token = report.tokens.get(finding.token);
      const decimals = token?.decimals ?? null;
      const spender = report.spenders.get(finding.spender);
      return {
        token: finding.token,
        tokenLabel: tokenLabel(token, finding.token),
        decimals,
        spender: finding.spender,
        spenderName: names[network.name].get(finding.spender)?.name ?? null,
        spenderDomain: names[network.name].get(finding.spender)?.domain ?? null,
        spenderKind: spender?.kind ?? (finding.spender.startsWith("C") ? "contract" : "account"),
        spenderUpgradeFunction: spender?.upgradeFunction ?? null,
        spenderInterfaceRead: spender?.functions != null,
        amount: finding.amount.toString(),
        amountText: finding.unlimited ? "No limit" : formatAmount(finding.amount, decimals),
        unlimited: finding.unlimited,
        liveUntilLedger: finding.liveUntilLedger,
        expiresAt: finding.expiresAt ? finding.expiresAt.toISOString() : null,
        balance: finding.balance === null ? null : finding.balance.toString(),
        inReach: finding.inReach === null ? null : finding.inReach.toString(),
        inReachText: finding.inReach === null ? null : formatAmount(finding.inReach, decimals),
      };
    }),
  };
}

/** Reads a JSON body, or null when it is missing or malformed. */
export async function body<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

/**
 * Sends a signed transaction and waits for the ledger to apply it.
 * Returns "pending" when the network has accepted it but not closed a ledger
 * with it inside the waiting time.
 */
export async function submit(
  network: NetworkConfig,
  signedXdr: string,
): Promise<{ hash: string; status: "success" | "failed" | "pending"; detail: string | null }> {
  const { TransactionBuilder } = await import("@stellar/stellar-sdk");
  const server = serverFor(network);
  const transaction = TransactionBuilder.fromXDR(signedXdr, network.passphrase);
  const sent = await server.sendTransaction(transaction);
  if (sent.status === "ERROR") {
    return { hash: sent.hash, status: "failed", detail: "The network rejected the transaction." };
  }
  const result = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (result.status === "SUCCESS") return { hash: sent.hash, status: "success", detail: null };
  if (result.status === "FAILED") {
    return { hash: sent.hash, status: "failed", detail: "The transaction ran and was reverted." };
  }
  return { hash: sent.hash, status: "pending", detail: null };
}

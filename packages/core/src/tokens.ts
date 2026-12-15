import { rpc, scValToNative } from "@stellar/stellar-sdk";
import { chunk, instanceKey } from "./keys.js";
import { MAX_KEYS_PER_REQUEST, type NetworkConfig } from "./networks.js";
import { inParallel } from "./pace.js";
import { simulateRead } from "./simulate.js";
import type { TokenInfo } from "./types.js";

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const count = (value: unknown): number | null => (typeof value === "number" ? value : null);

/**
 * Reads what kind of contract each token is, and its symbol, name and decimals.
 *
 * A Stellar Asset Contract keeps its metadata in instance storage under
 * `METADATA`, and so do tokens built on the SDK's token helpers, so one ledger
 * read per token answers everything. A token that stores it elsewhere is asked
 * through its `symbol`, `name` and `decimals` functions.
 *
 * Tokens found in `known` are taken from there and not read again.
 */
export async function readTokens(
  server: rpc.Server,
  network: NetworkConfig,
  tokenIds: readonly string[],
  known: ReadonlyMap<string, TokenInfo> = new Map(),
): Promise<Map<string, TokenInfo>> {
  const tokens = new Map<string, TokenInfo>();
  const ids: string[] = [];
  for (const id of new Set(tokenIds)) {
    const info = known.get(id);
    if (info) tokens.set(id, info);
    else ids.push(id);
  }
  const fresh: TokenInfo[] = [];

  for (const group of chunk(ids, MAX_KEYS_PER_REQUEST)) {
    const keys = group.map(instanceKey);
    const idByKey = new Map(keys.map((key, i) => [key.toXDR("base64"), group[i]!]));
    const response = await server.getLedgerEntries(...keys);

    for (const entry of response.entries) {
      const id = idByKey.get(entry.key.toXDR("base64"));
      if (!id || entry.val.type !== "contractData") continue;
      const value = entry.val.contractData.val;
      if (value.type !== "scvContractInstance") continue;
      const instance = value.instance;

      const info: TokenInfo = {
        id,
        isStellarAsset: instance.executable.type === "contractExecutableStellarAsset",
        symbol: null,
        name: null,
        decimals: null,
      };
      for (const item of instance.storage ?? []) {
        if (item.key.type !== "scvSymbol" || scValToNative(item.key) !== "METADATA") continue;
        const metadata = scValToNative(item.val) as Record<string, unknown>;
        info.symbol = text(metadata.symbol);
        info.name = text(metadata.name);
        info.decimals = count(metadata.decimal);
      }
      tokens.set(id, info);
      fresh.push(info);
    }
  }

  // Tokens that keep their details behind functions are asked all at once.
  const incomplete = fresh.filter((info) => info.symbol === null || info.decimals === null);
  await inParallel(incomplete, 2, async (info) => {
    const [symbol, name, decimals] = await Promise.all(
      ["symbol", "name", "decimals"].map((method) => simulateRead(server, network, info.id, method)),
    );
    info.symbol ??= symbol ? text(scValToNative(symbol)) : null;
    info.name ??= name ? text(scValToNative(name)) : null;
    info.decimals ??= decimals ? count(scValToNative(decimals)) : null;
  });

  return tokens;
}

/** A short label for a token: its symbol, with the native asset shown as XLM. */
export function tokenLabel(token: TokenInfo | undefined, fallbackId: string): string {
  if (!token?.symbol) return `${fallbackId.slice(0, 4)}…${fallbackId.slice(-4)}`;
  return token.isStellarAsset && token.symbol === "native" ? "XLM" : token.symbol;
}

/** Formats an amount in a token's smallest unit as a decimal string. */
export function formatAmount(amount: bigint, decimals: number | null): string {
  if (decimals === null || decimals <= 0) return amount.toString();
  const scale = 10n ** BigInt(decimals);
  const whole = amount / scale;
  const fraction = (amount % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}

import { Address, Asset, Keypair, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { chunk } from "./keys.js";
import { MAX_KEYS_PER_REQUEST } from "./networks.js";
import type { TokenInfo } from "./types.js";

/** An address and a token it may hold. */
export interface Holding {
  address: string;
  token: string;
}

const holdingKey = (holding: Holding): string => `${holding.address}:${holding.token}`;

/**
 * The classic asset behind a Stellar Asset Contract, read from the contract's
 * name: `native`, or `CODE:ISSUER`. Null when the name is neither.
 */
export function assetOf(token: TokenInfo): Asset | null {
  if (!token.isStellarAsset || !token.name) return null;
  if (token.name === "native") return Asset.native();
  const [code, issuer] = token.name.split(":");
  if (!code || !issuer) return null;
  try {
    return new Asset(code, issuer);
  } catch {
    return null;
  }
}

/** The ledger key holding `address`'s balance of a Stellar Asset Contract token. */
function balanceKey(address: string, token: TokenInfo, asset: Asset): xdr.LedgerKey {
  if (address.startsWith("G")) {
    const accountId = Keypair.fromPublicKey(address).xdrAccountId();
    return asset.isNative()
      ? xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))
      : xdr.LedgerKey.trustline(
          new xdr.LedgerKeyTrustLine({ accountId, asset: asset.toTrustLineXDRObject() }),
        );
  }
  // A contract holds an asset in the token's own storage, not in a trustline.
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(token.id).toScAddress(),
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Balance"), Address.fromString(address).toScVal()]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

/**
 * Reads balances of Stellar Asset Contract tokens straight from ledger state,
 * in the token's smallest unit. A holding with no balance entry is zero.
 * Holdings of other tokens are left out of the result.
 *
 * For the native asset this is the whole account balance, reserves included.
 */
export async function readBalances(
  server: rpc.Server,
  holdings: readonly Holding[],
  tokens: ReadonlyMap<string, TokenInfo>,
): Promise<Map<string, bigint>> {
  const wanted: { holding: Holding; key: xdr.LedgerKey }[] = [];
  const seen = new Set<string>();
  for (const holding of holdings) {
    const token = tokens.get(holding.token);
    const asset = token ? assetOf(token) : null;
    if (!token || !asset || seen.has(holdingKey(holding))) continue;
    seen.add(holdingKey(holding));
    wanted.push({ holding, key: balanceKey(holding.address, token, asset) });
  }

  const balances = new Map<string, bigint>();
  for (const group of chunk(wanted, MAX_KEYS_PER_REQUEST)) {
    const byKey = new Map(group.map((item) => [item.key.toXDR("base64"), item.holding]));
    const response = await server.getLedgerEntries(...group.map((item) => item.key));
    for (const entry of response.entries) {
      const holding = byKey.get(entry.key.toXDR("base64"));
      if (!holding) continue;
      if (entry.val.type === "account") {
        balances.set(holdingKey(holding), entry.val.account.balance);
      } else if (entry.val.type === "trustline") {
        balances.set(holdingKey(holding), entry.val.trustLine.balance);
      } else if (entry.val.type === "contractData") {
        const value = scValToNative(entry.val.contractData.val) as { amount?: unknown };
        if (typeof value.amount === "bigint") balances.set(holdingKey(holding), value.amount);
      }
    }
    // No entry in the ledger means the holder has none of the token.
    for (const { holding } of group) {
      if (!balances.has(holdingKey(holding))) balances.set(holdingKey(holding), 0n);
    }
  }
  return balances;
}

/** Looks up one balance in the result of `readBalances`. */
export function balanceOf(balances: ReadonlyMap<string, bigint>, holding: Holding): bigint | null {
  return balances.get(holdingKey(holding)) ?? null;
}

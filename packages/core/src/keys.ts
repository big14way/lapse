import { Address, xdr } from "@stellar/stellar-sdk";

/**
 * The ledger key under which a Stellar Asset Contract stores the allowance
 * `owner` granted to `spender`.
 *
 * The built-in token keeps it in temporary storage at
 * `DataKey::Allowance(AllowanceDataKey { from, spender })`, which encodes as
 * the vector `[Symbol("Allowance"), { from, spender }]`. Tokens deployed from
 * Wasm choose their own layout, so this key is only valid for Stellar Asset
 * Contracts.
 */
export function sacAllowanceKey(token: string, owner: string, spender: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(token).toScAddress(),
      key: xdr.ScVal.scvVec([
        xdr.ScVal.scvSymbol("Allowance"),
        // Map keys must be in sorted order: "from" sorts before "spender".
        xdr.ScVal.scvMap([
          new xdr.ScMapEntry({
            key: xdr.ScVal.scvSymbol("from"),
            val: Address.fromString(owner).toScVal(),
          }),
          new xdr.ScMapEntry({
            key: xdr.ScVal.scvSymbol("spender"),
            val: Address.fromString(spender).toScVal(),
          }),
        ]),
      ]),
      durability: xdr.ContractDataDurability.temporary,
    }),
  );
}

/** The ledger key of a contract's instance entry, which says what code it runs. */
export function instanceKey(contract: string): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: Address.fromString(contract).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

/** Splits a list into consecutive chunks of at most `size` items. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("chunk size must be a positive integer");
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

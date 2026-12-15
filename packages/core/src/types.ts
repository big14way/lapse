/** A token contract and an address it may have been asked to let spend. */
export interface Pair {
  token: string;
  spender: string;
}

/** What is known about a token contract. */
export interface TokenInfo {
  id: string;
  /** True for a Stellar Asset Contract, false for a token deployed from Wasm. */
  isStellarAsset: boolean;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
}

/** An allowance that is open right now. */
export interface Allowance {
  token: string;
  spender: string;
  /** Amount the spender may still take, in the token's smallest unit. */
  amount: bigint;
  /** Last ledger at which the allowance is valid, or null when the token does not expose it. */
  liveUntilLedger: number | null;
  /** Approximate time of that ledger, or null when it is unknown. */
  expiresAt: Date | null;
  /** True when the amount is the largest a token can hold: the spender is not limited at all. */
  unlimited: boolean;
}

/** One `approve` event read from the network. */
export interface ApproveEvent {
  id: string;
  ledger: number;
  closedAt: string;
  txHash: string;
  token: string;
  from: string;
  spender: string;
  amount: bigint;
  liveUntilLedger: number | null;
}

/** The largest amount an `i128` can hold. Apps approve it to mean "no limit". */
export const I128_MAX = (1n << 127n) - 1n;

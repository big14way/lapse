/**
 * The shapes the browser receives. Amounts travel as strings: JSON has no big
 * integers, and a token amount does not fit a JavaScript number.
 */
export type NetworkName = "testnet" | "mainnet";

export interface FindingView {
  token: string;
  tokenLabel: string;
  decimals: number | null;
  spender: string;
  /** "account" when someone holds the spender's key, "contract" when code decides. */
  spenderKind: "account" | "contract";
  /** The function that can replace the spender's code, when its interface has one. */
  spenderUpgradeFunction: string | null;
  /** False when the spender's interface could not be read at all. */
  spenderInterfaceRead: boolean;
  amount: string;
  amountText: string;
  unlimited: boolean;
  liveUntilLedger: number | null;
  /** ISO time the allowance stops being valid, when known. */
  expiresAt: string | null;
  balance: string | null;
  inReach: string | null;
  inReachText: string | null;
}

export interface InspectionView {
  network: NetworkName;
  owner: string;
  latestLedger: number;
  pairsChecked: number;
  /** True when a batch contract exists on this network, so one signature closes up to `batchSize`. */
  batchAvailable: boolean;
  batchSize: number;
  findings: FindingView[];
}

export interface ApiError {
  error: string;
}

/** A transaction waiting for the wallet's signature. */
export interface PendingTransaction {
  /** The unsigned transaction, base64 XDR. */
  xdr: string;
  /** How many allowances this transaction closes or opens. */
  count: number;
}

export interface RevokeRequest {
  network: NetworkName;
  owner: string;
  items: { token: string; spender: string }[];
}

export interface RevokePlan {
  networkPassphrase: string;
  transactions: PendingTransaction[];
  /** The allowances the demo transaction opens, so they can be read back without a search. */
  pairs?: { token: string; spender: string }[];
}

/** POST /api/allowances: read these pairs again for one account. */
export interface RecheckRequest {
  network: NetworkName;
  address: string;
  pairs: { token: string; spender: string }[];
}

export interface SubmitResult {
  hash: string;
  /** "success" once the ledger has applied it, "failed" when it was rejected or reverted. */
  status: "success" | "failed" | "pending";
  detail: string | null;
}

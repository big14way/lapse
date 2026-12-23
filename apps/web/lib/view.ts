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
  /** The name StellarExpert's public directory lists for the spender, when it lists one. */
  spenderName: string | null;
  /** The website that directory lists for it. */
  spenderDomain: string | null;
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

/** A call waiting for a contract account's signature. Mirrors `PendingCall` in @lapse/core. */
export interface PendingOwnerCall {
  draft: string;
  entries: { xdr: string; payload: string }[];
  validUntilLedger: number;
}

/** POST /api/owner: one step of acting for a contract account. `payer` covers the fee. */
export type OwnerRequest =
  | { step: "airdrop"; payer: string }
  | { step: "create"; payer: string; publicKey: string }
  | { step: "fund"; payer: string; account: string }
  | {
      step: "prepare";
      payer: string;
      network: NetworkName;
      owner: string;
      action: "close" | "demo";
      items?: { token: string; spender: string }[];
    }
  | {
      step: "finish";
      payer: string;
      network: NetworkName;
      owner: string;
      pending: PendingOwnerCall;
      signatures: string[];
    };

export type OwnerResponse =
  | { ok: true }
  | { xdr: string; accountId?: string }
  | {
      pending: PendingOwnerCall;
      /** How many allowances this call closes or opens. */
      count: number;
      /** Allowances that did not fit and need another call. */
      rest: { token: string; spender: string }[];
      pairs?: { token: string; spender: string }[];
    };

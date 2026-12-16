import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { post } from "./api";
import type { Pair } from "./format";
import type { OwnerResponse, SubmitResult } from "./view";

/**
 * A post-quantum account kept in this browser, on Testnet.
 *
 * Lapse does not connect to the few wallets that hold an ML-DSA key (each
 * signs in its own format), so the page keeps one itself. Two things are
 * stored in the browser's local storage:
 *
 *   - the 32-byte seed of the ML-DSA-65 key that controls the account, and
 *   - the secret of a throwaway ordinary account that pays the network fees,
 *     because a contract account cannot be the source of a transaction.
 *
 * Neither leaves the browser. The server only ever sees the public key, the
 * two addresses and finished signatures. This is fine for test XLM and is
 * why the feature is offered on Testnet only.
 */

const STORAGE_KEY = "lapse.mldsa.testnet.v1";
const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";

interface Stored {
  /** Seed of the ML-DSA-65 key, hex. */
  seed: string;
  /** The fee account: address and secret. */
  payer: string;
  payerSecret: string;
  /** The ML-DSA account's address, once its creation was prepared. */
  account: string | null;
  airdropped: boolean;
  created: boolean;
  funded: boolean;
}

export type Report = (message: string) => void;

export interface Outcome {
  results: SubmitResult[];
  /** How many allowances were closed or opened. */
  count: number;
  /** The allowances a demo opened. */
  pairs: Pair[];
}

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const fromHex = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/.{2}/g) ?? [], (pair) => Number.parseInt(pair, 16));

function read(): Stored | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Stored) : null;
  } catch {
    return null;
  }
}

function write(stored: Stored): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
}

/** The address of the ML-DSA account this browser holds, when it is fully set up. */
export function storedMlDsaAccount(): string | null {
  const stored = read();
  return stored?.account && stored.created && stored.funded ? stored.account : null;
}

/** The fee account that pays for the stored ML-DSA account. */
export function storedFeeAccount(): string | null {
  return read()?.payer ?? null;
}

/** Removes the key and the fee account from this browser. The account can then no longer be used. */
export function forgetMlDsaAccount(): void {
  window.localStorage.removeItem(STORAGE_KEY);
}

/** Signs a transaction with the fee account and sends it. Throws unless the ledger applied it. */
async function send(stored: Stored, xdr: string): Promise<SubmitResult> {
  const { Keypair, TransactionBuilder } = await import("@stellar/stellar-sdk");
  const transaction = TransactionBuilder.fromXDR(xdr, TESTNET_PASSPHRASE);
  transaction.sign(Keypair.fromSecret(stored.payerSecret));
  const result = await post<SubmitResult>("/api/submit", { network: "testnet", xdr: transaction.toXDR() });
  if (result.status === "failed") {
    throw new Error(result.detail ?? "The network did not accept the transaction. Nothing was changed.");
  }
  if (result.status === "pending") {
    throw new Error("The network has not confirmed the transaction yet. Wait a moment and try again.");
  }
  return result;
}

/**
 * Creates the ML-DSA account, or finishes creating it when an earlier try
 * stopped half way: a fee account funded by Friendbot, the account contract
 * with a new key, and 100 test XLM in it. Returns the account's address.
 */
export async function createMlDsaAccount(report: Report): Promise<string> {
  let stored = read();
  if (!stored) {
    const { Keypair } = await import("@stellar/stellar-sdk");
    const payer = Keypair.random();
    stored = {
      seed: toHex(crypto.getRandomValues(new Uint8Array(32))),
      payer: payer.publicKey(),
      payerSecret: payer.secret(),
      account: null,
      airdropped: false,
      created: false,
      funded: false,
    };
    write(stored);
  }
  if (!stored.airdropped) {
    report("Asking Friendbot for test XLM to pay fees…");
    await post<OwnerResponse>("/api/owner", { step: "airdrop", payer: stored.payer });
    stored.airdropped = true;
    write(stored);
  }
  if (!stored.created) {
    report("Making an ML-DSA-65 key and creating the account…");
    const { publicKey } = ml_dsa65.keygen(fromHex(stored.seed));
    const made = await post<{ xdr: string; accountId: string }>("/api/owner", {
      step: "create",
      payer: stored.payer,
      publicKey: toHex(publicKey),
    });
    await send(stored, made.xdr);
    stored.account = made.accountId;
    stored.created = true;
    write(stored);
  }
  if (!stored.funded && stored.account) {
    report("Giving the account 100 test XLM…");
    const fund = await post<{ xdr: string }>("/api/owner", {
      step: "fund",
      payer: stored.payer,
      account: stored.account,
    });
    await send(stored, fund.xdr);
    stored.funded = true;
    write(stored);
  }
  if (!stored.account) throw new Error("The account could not be created. Try again.");
  return stored.account;
}

/**
 * Closes allowances of the stored account, or opens the six demo ones.
 * Each call is signed twice by different keys for different reasons: the
 * ML-DSA key authorizes it, the fee account pays for it.
 */
export async function actAsMlDsaAccount(
  action: "close" | "demo",
  items: Pair[],
  report: Report,
): Promise<Outcome> {
  const stored = read();
  if (!stored?.account) throw new Error("This browser holds no ML-DSA account.");
  const { secretKey } = ml_dsa65.keygen(fromHex(stored.seed));
  const outcome: Outcome = { results: [], count: 0, pairs: [] };

  let rest = items;
  do {
    report("Preparing the call…");
    const prepared = await post<Extract<OwnerResponse, { pending: unknown }>>("/api/owner", {
      step: "prepare",
      payer: stored.payer,
      network: "testnet",
      owner: stored.account,
      action,
      items: rest,
    });
    report("Signing with ML-DSA-65…");
    const signatures = prepared.pending.entries.map((entry) =>
      toHex(ml_dsa65.sign(fromHex(entry.payload), secretKey)),
    );
    const finished = await post<{ xdr: string }>("/api/owner", {
      step: "finish",
      payer: stored.payer,
      network: "testnet",
      owner: stored.account,
      pending: prepared.pending,
      signatures,
    });
    report("Sending to the network…");
    outcome.results.push(await send(stored, finished.xdr));
    outcome.count += prepared.count;
    outcome.pairs.push(...(prepared.pairs ?? []));
    rest = prepared.rest;
  } while (rest.length > 0);
  return outcome;
}

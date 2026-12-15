import {
  Account,
  authorizeEntry,
  Operation,
  rpc,
  TransactionBuilder,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import type { NetworkConfig } from "./networks.js";

/**
 * Calls authorized by a contract account.
 *
 * An ordinary account authorizes a call by signing the transaction it is the
 * source of. A contract account (a `C…` address) cannot be a transaction's
 * source and has no ed25519 key. It authorizes by signing an authorization
 * entry: a hash that binds the network, a one-time nonce, an expiry ledger,
 * its own address and the exact calls. Its contract then checks that
 * signature in `__check_auth`, with whatever scheme it implements.
 *
 * So two parties take part. The owner signs the entry; a payer, any ordinary
 * account, is the source of the transaction and covers the fee.
 */

/** Base fee offered per transaction, in stroops. The resource fee is added by simulation. */
const BASE_FEE = "1000";

/** Seconds a built transaction stays valid, so there is time to sign it. */
const SIGNING_WINDOW_SECONDS = 300;

/** Ledgers an owner's signature stays valid: about ten minutes. */
const SIGNATURE_LIFETIME_LEDGERS = 120;

/** An authorization entry waiting for its owner's signature. */
export interface PendingEntry {
  /** The unsigned entry, base64 XDR. */
  xdr: string;
  /** The 32 bytes the owner signs, hex. */
  payload: string;
}

/** A call that needs a contract account's signature before it can be sent. */
export interface PendingCall {
  /** The transaction without the owner's signature, base64 XDR. */
  draft: string;
  /** The entries the owner must sign. One for an ordinary call. */
  entries: PendingEntry[];
  /** The ledger after which the owner's signature is no longer accepted. */
  validUntilLedger: number;
}

/**
 * Produces the value a contract account expects as its signature, from the
 * 32-byte payload. Its shape is whatever the account's `__check_auth` takes.
 */
export type OwnerSigner = (payload: Uint8Array) => xdr.ScVal | Promise<xdr.ScVal>;

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** The single contract call a transaction carries, as it was built. */
function hostFunctionOf(transaction: Transaction): xdr.HostFunction {
  const [operation] = transaction.operations;
  if (transaction.operations.length !== 1 || operation?.type !== "invokeHostFunction") {
    throw new Error("expected a transaction with one contract call");
  }
  return operation.func;
}

/**
 * Simulates `operation` with `payer` as the source and returns what `owner`
 * has to sign for it.
 */
export async function prepareOwnerCall(
  server: rpc.Server,
  network: NetworkConfig,
  payer: string,
  owner: string,
  operation: xdr.Operation,
): Promise<PendingCall> {
  const account = await server.getAccount(payer);
  const draft = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(operation)
    .setTimeout(SIGNING_WINDOW_SECONDS)
    .build();

  const simulation = await server.simulateTransaction(draft);
  if (rpc.Api.isSimulationError(simulation)) {
    throw new Error(`the call would fail: ${simulation.error}`);
  }
  const validUntilLedger = simulation.latestLedger + SIGNATURE_LIFETIME_LEDGERS;
  const entries: PendingEntry[] = [];
  for (const entry of simulation.result?.auth ?? []) {
    let payload: Uint8Array | null = null;
    // Run the SDK's own signing path with a signer that only records the payload.
    await authorizeEntry(
      entry,
      async (_preimage, bytes) => {
        payload = bytes;
        return { signatureScVal: xdr.ScVal.scvVoid() };
      },
      validUntilLedger,
      network.passphrase,
      owner,
    );
    if (payload === null) throw new Error("the call needs an authorization Lapse cannot build");
    entries.push({ xdr: entry.toXDR("base64"), payload: toHex(payload) });
  }
  if (entries.length === 0) throw new Error(`the call does not ask ${owner} to authorize anything`);
  return { draft: draft.toXDR(), entries, validUntilLedger };
}

/**
 * Puts the owner's signatures into a prepared call and returns the
 * transaction for the payer to sign and send.
 *
 * The call is simulated again with the signatures in place: this time the
 * network runs the account's own signature check, so the fee covers it and a
 * signature the account would refuse is caught here, before anything is sent.
 */
export async function finishOwnerCall(
  server: rpc.Server,
  network: NetworkConfig,
  owner: string,
  pending: PendingCall,
  signatures: readonly xdr.ScVal[],
): Promise<Transaction> {
  if (signatures.length !== pending.entries.length) {
    throw new Error("one signature is needed for each entry");
  }
  const draft = TransactionBuilder.fromXDR(pending.draft, network.passphrase) as Transaction;
  const auth = await Promise.all(
    pending.entries.map((entry, i) =>
      authorizeEntry(
        xdr.SorobanAuthorizationEntry.fromXDR(entry.xdr, "base64"),
        async () => ({ signatureScVal: signatures[i]! }),
        pending.validUntilLedger,
        network.passphrase,
        owner,
      ),
    ),
  );

  // Same source and sequence number as the draft; only the authorization is new.
  const account = new Account(draft.source, (BigInt(draft.sequence) - 1n).toString());
  const signed = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: hostFunctionOf(draft), auth }))
    .setTimeout(SIGNING_WINDOW_SECONDS)
    .build();

  const simulation = await server.simulateTransaction(signed);
  if (rpc.Api.isSimulationError(simulation)) {
    throw new Error(`the account did not accept the signature: ${simulation.error}`);
  }
  return rpc.assembleTransaction(signed, simulation).build();
}

/** Prepares a call, signs it with `sign` and returns the transaction for the payer. */
export async function buildOwnerCall(
  server: rpc.Server,
  network: NetworkConfig,
  payer: string,
  owner: string,
  operation: xdr.Operation,
  sign: OwnerSigner,
): Promise<Transaction> {
  const pending = await prepareOwnerCall(server, network, payer, owner, operation);
  const signatures: xdr.ScVal[] = [];
  for (const entry of pending.entries) {
    signatures.push(await sign(Uint8Array.from(Buffer.from(entry.payload, "hex"))));
  }
  return finishOwnerCall(server, network, owner, pending, signatures);
}

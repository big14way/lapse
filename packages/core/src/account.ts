import {
  Address,
  Contract,
  nativeToScVal,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import { MLDSA_PUBLIC_KEY_LENGTH } from "./mldsa.js";
import type { NetworkConfig } from "./networks.js";

/**
 * Creating and funding an ML-DSA account (`contracts/mldsa-account`).
 *
 * The account is a contract, so an ordinary account has to create it and pay
 * for that. The creator gets no power over it: the only thing that can
 * authorize for the new account is the ML-DSA key given here.
 */

const BASE_FEE = "1000";
const SIGNING_WINDOW_SECONDS = 300;

const fromHex = (hex: string): Uint8Array => Uint8Array.from(Buffer.from(hex, "hex"));

/**
 * Builds the transaction that creates an ML-DSA account controlled by
 * `publicKey`, with `payer` as its source, and returns it with the address
 * the account will have.
 *
 * The address follows from the payer and the salt. The salt is the SHA-256
 * of the public key, so one payer creates one account per key.
 */
export async function buildCreateMlDsaAccount(
  server: rpc.Server,
  network: NetworkConfig,
  payer: string,
  publicKey: Uint8Array,
): Promise<{ transaction: Transaction; accountId: string }> {
  if (network.mlDsaAccountWasmHash === null) {
    throw new Error(`ML-DSA accounts are not available on ${network.name}.`);
  }
  if (publicKey.length !== MLDSA_PUBLIC_KEY_LENGTH) {
    throw new Error("an ML-DSA-65 public key is 1,952 bytes");
  }
  const salt = new Uint8Array(await crypto.subtle.digest("SHA-256", Uint8Array.from(publicKey)));
  const account = await server.getAccount(payer);
  const draft = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(
      Operation.createCustomContract({
        address: Address.fromString(payer),
        wasmHash: fromHex(network.mlDsaAccountWasmHash),
        salt,
        constructorArgs: [xdr.ScVal.scvBytes(Buffer.from(publicKey))],
      }),
    )
    .setTimeout(SIGNING_WINDOW_SECONDS)
    .build();

  const simulation = await server.simulateTransaction(draft);
  if (rpc.Api.isSimulationError(simulation)) {
    throw new Error(`the account could not be created: ${simulation.error}`);
  }
  const created: unknown = simulation.result ? scValToNative(simulation.result.retval) : null;
  if (typeof created !== "string") throw new Error("the network did not say which address the account gets");
  return { transaction: rpc.assembleTransaction(draft, simulation).build(), accountId: created };
}

/**
 * Builds the transaction that moves `amount` of a token from `payer`, an
 * ordinary account and the source of the transaction, to any address. Used to
 * give a new contract account something to hold.
 */
export async function buildTransfer(
  server: rpc.Server,
  network: NetworkConfig,
  payer: string,
  token: string,
  to: string,
  amount: bigint,
): Promise<Transaction> {
  const account = await server.getAccount(payer);
  const draft = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: network.passphrase,
  })
    .addOperation(
      new Contract(token).call(
        "transfer",
        Address.fromString(payer).toScVal(),
        Address.fromString(to).toScVal(),
        nativeToScVal(amount, { type: "i128" }),
      ),
    )
    .setTimeout(SIGNING_WINDOW_SECONDS)
    .build();
  return server.prepareTransaction(draft);
}

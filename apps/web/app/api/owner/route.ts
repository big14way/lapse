import { NextResponse } from "next/server";
import { StrKey, xdr } from "@stellar/stellar-sdk";
import {
  MAX_ITEMS_PER_BATCH,
  MLDSA_PUBLIC_KEY_LENGTH,
  MLDSA_SIGNATURE_LENGTH,
  NETWORKS,
  buildCreateMlDsaAccount,
  buildTransfer,
  demoGrants,
  demoOperation,
  finishOwnerCall,
  mlDsaSignatureToScVal,
  prepareOwnerCall,
  revokeOperations,
  type NetworkConfig,
  type PendingCall,
} from "@lapse/core";
import { body, isAddress, networkOf, serverFor } from "@/lib/server";
import type { ApiError, OwnerRequest, OwnerResponse } from "@/lib/view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Test XLM a new ML-DSA account is given by its payer, in stroops: 100 XLM. */
const STARTING_BALANCE = 100_0000000n;

/** The most allowances one request may ask to close. */
const MAX_ITEMS = 200;

const isHex = (value: unknown, bytes: number): value is string =>
  typeof value === "string" && value.length === bytes * 2 && /^[0-9a-f]+$/.test(value);
const fromHex = (hex: string): Uint8Array => Uint8Array.from(Buffer.from(hex, "hex"));
const fail = (error: string, status = 400): NextResponse<ApiError> => NextResponse.json({ error }, { status });

function isPending(value: unknown): value is PendingCall {
  const pending = value as PendingCall | null;
  return (
    typeof pending?.draft === "string" &&
    pending.draft.length < 100_000 &&
    Number.isInteger(pending.validUntilLedger) &&
    Array.isArray(pending.entries) &&
    pending.entries.length > 0 &&
    pending.entries.length <= 4 &&
    pending.entries.every((entry) => typeof entry?.xdr === "string" && isHex(entry?.payload, 32))
  );
}

/** The native asset's contract on a network, where test XLM is moved. */
async function nativeToken(network: NetworkConfig): Promise<string> {
  const { Asset } = await import("@stellar/stellar-sdk");
  return Asset.native().contractId(network.passphrase);
}

/**
 * POST /api/owner: the steps of acting for a contract account, which
 * authorizes with its own signature while a separate payer covers the fee.
 * Nothing is signed or sent here. Each step returns something for the
 * browser to sign: the payer signs transactions, the owner signs payloads.
 *
 *   airdrop  ask Friendbot for test XLM for a new payer (Testnet)
 *   create   the transaction that creates an ML-DSA account (Testnet)
 *   fund     the transaction that gives it 100 test XLM (Testnet)
 *   prepare  what the owner must sign to close allowances or open the demo ones
 *   finish   the transaction for the payer, with the owner's signatures inside
 */
export async function POST(request: Request): Promise<NextResponse<OwnerResponse | ApiError>> {
  const input = await body<OwnerRequest>(request);
  if (!input || typeof input.step !== "string") return fail("The request is not complete.");
  if (!StrKey.isValidEd25519PublicKey(input.payer)) return fail("The fee account is not valid.");

  try {
    if (input.step === "airdrop" || input.step === "create" || input.step === "fund") {
      const network = NETWORKS.testnet;
      const server = serverFor(network);
      if (input.step === "airdrop") {
        await server.requestAirdrop(input.payer);
        return NextResponse.json({ ok: true });
      }
      if (input.step === "create") {
        if (!isHex(input.publicKey, MLDSA_PUBLIC_KEY_LENGTH)) return fail("The public key is not valid.");
        const { transaction, accountId } = await buildCreateMlDsaAccount(
          server,
          network,
          input.payer,
          fromHex(input.publicKey),
        );
        return NextResponse.json({ xdr: transaction.toXDR(), accountId });
      }
      if (!StrKey.isValidContract(input.account)) return fail("The account is not valid.");
      const transaction = await buildTransfer(
        server,
        network,
        input.payer,
        await nativeToken(network),
        input.account,
        STARTING_BALANCE,
      );
      return NextResponse.json({ xdr: transaction.toXDR() });
    }

    const network = networkOf(input.network ?? null);
    if (!network) return fail("The network is testnet or mainnet.");
    if (!StrKey.isValidContract(input.owner)) {
      return fail("This step is for a contract account (an address that starts with C).");
    }
    const server = serverFor(network);

    if (input.step === "prepare") {
      if (input.action === "demo") {
        if (network.name !== "testnet") return fail("The demo runs on Testnet.");
        const { sequence } = await server.getLatestLedger();
        const grants = demoGrants(network, sequence);
        const pending = await prepareOwnerCall(
          server,
          network,
          input.payer,
          input.owner,
          demoOperation(network, input.owner, grants),
        );
        return NextResponse.json({
          pending,
          count: grants.length,
          rest: [],
          pairs: grants.map(({ token, spender }) => ({ token, spender })),
        });
      }
      const items = Array.isArray(input.items) ? input.items : [];
      if (items.length === 0 || items.length > MAX_ITEMS) {
        return fail(`Choose between 1 and ${MAX_ITEMS} allowances to close.`);
      }
      if (!items.every((item) => StrKey.isValidContract(item?.token) && isAddress(item?.spender))) {
        return fail("One of the allowances is not valid.");
      }
      // One call per request: the next one needs the payer's next sequence number.
      const [first] = revokeOperations(network, input.owner, items);
      if (!first) return fail("There is nothing to close.");
      const taken = network.batchRevokeId === null ? 1 : Math.min(items.length, MAX_ITEMS_PER_BATCH);
      const pending = await prepareOwnerCall(server, network, input.payer, input.owner, first.operation);
      return NextResponse.json({ pending, count: first.count, rest: items.slice(taken) });
    }

    if (input.step === "finish") {
      if (!isPending(input.pending)) return fail("The prepared call is not valid.");
      const signatures = Array.isArray(input.signatures) ? input.signatures : [];
      if (
        signatures.length !== input.pending.entries.length ||
        !signatures.every((signature) => isHex(signature, MLDSA_SIGNATURE_LENGTH))
      ) {
        return fail("The signature is not an ML-DSA-65 signature.");
      }
      const values: xdr.ScVal[] = signatures.map((signature) => mlDsaSignatureToScVal(fromHex(signature)));
      try {
        // The account checks the signature here, in simulation, before anything can be sent.
        const transaction = await finishOwnerCall(server, network, input.owner, input.pending, values);
        return NextResponse.json({ xdr: transaction.toXDR() });
      } catch (error) {
        console.error("owner finish", error);
        return fail("The account did not accept this signature, or the call went out of date. Nothing was sent.");
      }
    }

    return fail("Unknown step.");
  } catch (error) {
    console.error("owner", input.step, error);
    return fail("The network refused this step. Nothing was changed; try again in a moment.", 502);
  }
}

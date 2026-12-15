import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { buildRevokeTransactions, planRevoke } from "@lapse/core";
import { body, isAddress, networkOf, serverFor } from "@/lib/server";
import type { ApiError, RevokePlan, RevokeRequest } from "@/lib/view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** The most allowances one request may ask to close: four full batches. */
const MAX_ITEMS = 200;

/**
 * POST /api/revoke: builds the unsigned transactions that close the given
 * allowances. Nothing is signed or sent here; the wallet does that.
 */
export async function POST(request: Request): Promise<NextResponse<RevokePlan | ApiError>> {
  const input = await body<RevokeRequest>(request);
  const network = networkOf(input?.network ?? null);
  if (!input || !network) return NextResponse.json({ error: "The request is not complete." }, { status: 400 });

  if (!StrKey.isValidEd25519PublicKey(input.owner)) {
    return NextResponse.json(
      { error: "Closing allowances needs an ordinary account (an address that starts with G)." },
      { status: 400 },
    );
  }
  const items = Array.isArray(input.items) ? input.items : [];
  if (items.length === 0 || items.length > MAX_ITEMS) {
    return NextResponse.json(
      { error: `Choose between 1 and ${MAX_ITEMS} allowances to close.` },
      { status: 400 },
    );
  }
  if (!items.every((item) => StrKey.isValidContract(item?.token) && isAddress(item?.spender))) {
    return NextResponse.json({ error: "One of the allowances is not valid." }, { status: 400 });
  }

  try {
    const groups = planRevoke(network, items);
    const transactions = await buildRevokeTransactions(serverFor(network), network, input.owner, items);
    return NextResponse.json({
      networkPassphrase: network.passphrase,
      transactions: transactions.map((transaction, i) => ({
        xdr: transaction.toXDR(),
        count: groups[i]?.length ?? 1,
      })),
    });
  } catch (error) {
    console.error("revoke", network.name, error);
    return NextResponse.json(
      { error: "The transaction could not be prepared. Nothing was changed; try again in a moment." },
      { status: 502 },
    );
  }
}

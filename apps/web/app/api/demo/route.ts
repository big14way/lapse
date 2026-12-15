import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { NETWORKS, buildDemoTransaction } from "@lapse/core";
import { body, serverFor } from "@/lib/server";
import type { ApiError, RevokePlan } from "@/lib/view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/demo: builds the unsigned Testnet transaction that opens six
 * allowances of test XLM for the given account, so there is something to close.
 */
export async function POST(request: Request): Promise<NextResponse<RevokePlan | ApiError>> {
  const input = await body<{ owner: string }>(request);
  const network = NETWORKS.testnet;
  if (!input || !StrKey.isValidEd25519PublicKey(input.owner)) {
    return NextResponse.json(
      { error: "The demo needs an ordinary Testnet account (an address that starts with G)." },
      { status: 400 },
    );
  }
  try {
    const { transaction, grants } = await buildDemoTransaction(serverFor(network), network, input.owner);
    return NextResponse.json({
      networkPassphrase: network.passphrase,
      transactions: [{ xdr: transaction.toXDR(), count: grants.length }],
      pairs: grants.map(({ token, spender }) => ({ token, spender })),
    });
  } catch (error) {
    console.error("demo", error);
    return NextResponse.json(
      {
        error:
          "The demo transaction could not be prepared. Check the account exists on Testnet and holds some test XLM.",
      },
      { status: 502 },
    );
  }
}

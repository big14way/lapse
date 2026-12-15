import { NextResponse } from "next/server";
import { StrKey } from "@stellar/stellar-sdk";
import { body, inspect, isAddress, networkOf } from "@/lib/server";
import type { ApiError, InspectionView, RecheckRequest } from "@/lib/view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** GET /api/allowances?address=G…&network=testnet|mainnet: the open allowances of one account. */
export async function GET(request: Request): Promise<NextResponse<InspectionView | ApiError>> {
  const params = new URL(request.url).searchParams;
  const address = (params.get("address") ?? "").trim();
  const network = networkOf(params.get("network") ?? "mainnet");

  if (!network) return NextResponse.json({ error: "The network is testnet or mainnet." }, { status: 400 });
  if (!isAddress(address)) {
    return NextResponse.json(
      { error: "That is not a Stellar address. It starts with G or C and is 56 characters long." },
      { status: 400 },
    );
  }

  try {
    return NextResponse.json(await inspect(network, address));
  } catch (error) {
    console.error("allowances", network.name, error);
    return NextResponse.json(
      { error: "The network did not answer. Nothing was changed; try again in a moment." },
      { status: 502 },
    );
  }
}

/** The most pairs one re-check reads: one ledger request. */
const MAX_PAIRS = 200;

/**
 * POST /api/allowances: reads the given token and spender pairs again for one
 * account. The page uses it after a transaction, when it already knows which
 * allowances to look at.
 */
export async function POST(request: Request): Promise<NextResponse<InspectionView | ApiError>> {
  const input = await body<RecheckRequest>(request);
  const network = networkOf(input?.network ?? null);
  const pairs = Array.isArray(input?.pairs) ? input.pairs : [];
  if (!input || !network || !isAddress(input.address) || pairs.length > MAX_PAIRS) {
    return NextResponse.json({ error: "The request is not complete." }, { status: 400 });
  }
  if (!pairs.every((pair) => StrKey.isValidContract(pair?.token) && isAddress(pair?.spender))) {
    return NextResponse.json({ error: "One of the allowances is not valid." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await inspect(
        network,
        input.address,
        pairs.map(({ token, spender }) => ({ token, spender })),
      ),
    );
  } catch (error) {
    console.error("recheck", network.name, error);
    return NextResponse.json(
      { error: "The network did not answer. Nothing was changed; try again in a moment." },
      { status: 502 },
    );
  }
}

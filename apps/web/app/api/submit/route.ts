import { NextResponse } from "next/server";
import { body, networkOf, submit } from "@/lib/server";
import type { ApiError, NetworkName, SubmitResult } from "@/lib/view";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST /api/submit: sends a transaction the wallet has signed and reports what the ledger did with it. */
export async function POST(request: Request): Promise<NextResponse<SubmitResult | ApiError>> {
  const input = await body<{ network: NetworkName; xdr: string }>(request);
  const network = networkOf(input?.network ?? null);
  if (!input || !network || typeof input.xdr !== "string" || input.xdr.length > 200_000) {
    return NextResponse.json({ error: "The request is not complete." }, { status: 400 });
  }
  try {
    return NextResponse.json(await submit(network, input.xdr));
  } catch (error) {
    console.error("submit", network.name, error);
    return NextResponse.json(
      { error: "The transaction could not be sent. Check the wallet signed it for the right network." },
      { status: 502 },
    );
  }
}

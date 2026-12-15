import { NextResponse } from "next/server";
import { inspect, isAddress, networkOf } from "@/lib/server";
import type { ApiError, InspectionView } from "@/lib/view";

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

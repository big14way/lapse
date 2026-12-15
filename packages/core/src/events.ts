import { Address, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { ApproveEvent } from "./types.js";

/** The first topic of every SEP-41 `approve` event, as the RPC filter expects it. */
const APPROVE_TOPIC = xdr.ScVal.scvSymbol("approve").toXDR("base64");

/** The most events one `getEvents` request returns. */
const PAGE_SIZE = 1000;

export interface ScanOptions {
  /** First ledger to read. Must be inside the RPC's retention window. */
  startLedger: number;
  /** Last ledger to read. Defaults to the latest ledger at the time of the scan. */
  endLedger?: number;
  /** Only return approvals granted by this address. */
  owner?: string;
  /** Called after every request with the ledger the scan has reached. */
  onProgress?: (reachedLedger: number, eventsSoFar: number) => void;
  /** Stops the scan after this many requests. Defaults to 5,000. */
  maxRequests?: number;
  /** How many times one request is tried before the scan gives up. Defaults to 5. */
  attempts?: number;
}

/**
 * Turns a raw contract event into an approval, or returns null when it is not
 * a SEP-41 `approve` event.
 *
 * SEP-41 fixes the shape: topics `["approve", from, spender]` and data
 * `[amount, live_until_ledger]`. Stellar Asset Contracts add the asset as a
 * fourth topic. Anything else that happens to use the same first topic is
 * skipped.
 */
export function decodeApproveEvent(event: rpc.Api.EventResponse): ApproveEvent | null {
  const [, fromTopic, spenderTopic] = event.topic;
  if (!event.contractId || !fromTopic || !spenderTopic) return null;

  let from: unknown;
  let spender: unknown;
  let data: unknown;
  try {
    from = scValToNative(fromTopic);
    spender = scValToNative(spenderTopic);
    data = scValToNative(event.value);
  } catch {
    return null;
  }
  if (typeof from !== "string" || typeof spender !== "string") return null;

  let amount: unknown;
  let liveUntil: unknown = null;
  if (Array.isArray(data)) {
    [amount, liveUntil = null] = data;
  } else {
    amount = data;
  }
  if (typeof amount !== "bigint") return null;

  return {
    id: event.id,
    ledger: event.ledger,
    closedAt: event.ledgerClosedAt,
    txHash: event.txHash,
    token: event.contractId.contractId(),
    from,
    spender,
    amount,
    liveUntilLedger: typeof liveUntil === "number" ? liveUntil : null,
  };
}

/**
 * The ledger a paging cursor points at. A cursor is `<toid>-<index>`, and the
 * upper 32 bits of the toid are the ledger sequence.
 */
export function cursorLedger(cursor: string): number {
  const toid = cursor.split("-")[0];
  if (!toid || !/^\d+$/.test(toid)) throw new Error(`unreadable event cursor: ${cursor}`);
  return Number(BigInt(toid) >> 32n);
}

/** Runs a request, trying again with a growing pause when the connection fails. */
async function withRetries<T>(attempts: number, request: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }
}

/**
 * Reads every `approve` event in a ledger range, oldest first.
 *
 * The RPC scans a bounded number of ledgers per request, so a page with few
 * events, or none, does not mean the range is finished. The scan follows the
 * cursor until it passes `endLedger` or stops moving.
 */
export async function* scanApproveEvents(
  server: rpc.Server,
  options: ScanOptions,
): AsyncGenerator<ApproveEvent, void, void> {
  const topics = options.owner
    ? [APPROVE_TOPIC, Address.fromString(options.owner).toScVal().toXDR("base64"), "**"]
    : [APPROVE_TOPIC, "**"];
  const filters: rpc.Api.EventFilter[] = [{ type: "contract", topics: [topics] }];
  const maxRequests = options.maxRequests ?? 5000;

  let cursor: string | null = null;
  let endLedger = options.endLedger ?? null;
  let seen = 0;

  for (let request = 0; request < maxRequests; request++) {
    const page = await withRetries(options.attempts ?? 5, () =>
      server.getEvents(
        cursor === null
          ? { filters, startLedger: options.startLedger, limit: PAGE_SIZE }
          : { filters, cursor, limit: PAGE_SIZE },
      ),
    );
    endLedger ??= page.latestLedger;

    for (const raw of page.events) {
      if (raw.ledger > endLedger) return;
      const event = decodeApproveEvent(raw);
      if (event) {
        seen++;
        yield event;
      }
    }

    const reached = cursorLedger(page.cursor);
    options.onProgress?.(Math.min(reached, endLedger), seen);
    if (page.cursor === cursor || reached >= endLedger) return;
    cursor = page.cursor;
  }
  throw new Error(`event scan did not finish within ${maxRequests} requests`);
}

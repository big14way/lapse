import { Address, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { inParallel, withRetries } from "./pace.js";
import type { ApproveEvent } from "./types.js";

/** The first topic of every SEP-41 `approve` event, as the RPC filter expects it. */
const APPROVE_TOPIC = xdr.ScVal.scvSymbol("approve").toXDR("base64");

/** The most events one `getEvents` request returns. */
const PAGE_SIZE = 1000;

/** How many parts of a range are read at the same time. */
const PARTS_AT_ONCE = 4;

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

/**
 * Reads the `approve` events of a ledger range into a list, oldest first,
 * with the range cut into `segments` equal parts that are read at the same
 * time, four of them at once.
 *
 * One request covers a bounded number of ledgers, so a week of history takes
 * a dozen requests one after another. Reading the parts side by side gives the
 * same events in a fraction of the time. Each ledger belongs to exactly one
 * part, so no event is returned twice.
 */
export async function collectApproveEvents(
  server: rpc.Server,
  options: Omit<ScanOptions, "onProgress"> & { endLedger: number },
  segments = 8,
): Promise<ApproveEvent[]> {
  const total = options.endLedger - options.startLedger + 1;
  if (total <= 0) return [];
  const parts = Math.max(1, Math.min(Math.floor(segments), total));
  const size = Math.ceil(total / parts);

  const ranges: { startLedger: number; endLedger: number }[] = [];
  for (let start = options.startLedger; start <= options.endLedger; start += size) {
    ranges.push({ startLedger: start, endLedger: Math.min(start + size - 1, options.endLedger) });
  }
  const found = await inParallel(ranges, PARTS_AT_ONCE, async (range) => {
    const events: ApproveEvent[] = [];
    for await (const event of scanApproveEvents(server, { ...options, ...range })) {
      events.push(event);
    }
    return events;
  });
  return found.flat();
}

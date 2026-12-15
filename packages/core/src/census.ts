import { SECONDS_PER_LEDGER } from "./networks.js";
import { I128_MAX, type ApproveEvent, type Pair } from "./types.js";

/** How long an approval was set to last, from the ledger it was made in. */
export const LIFETIME_BUCKETS = [
  { label: "up to 1 minute", maxSeconds: 60 },
  { label: "up to 1 hour", maxSeconds: 3600 },
  { label: "up to 1 day", maxSeconds: 86_400 },
  { label: "up to 7 days", maxSeconds: 7 * 86_400 },
  { label: "up to 30 days", maxSeconds: 30 * 86_400 },
  { label: "up to 90 days", maxSeconds: 90 * 86_400 },
  // The network caps an allowance's life at about 180 days, so nothing lasts longer.
  { label: "more than 90 days", maxSeconds: Infinity },
] as const;

/** An allowance as its owner last set it, according to the events. */
export interface Grant extends Pair {
  from: string;
  amount: bigint;
  liveUntilLedger: number | null;
  ledger: number;
}

export interface SpenderCount {
  spender: string;
  approvals: number;
  accounts: number;
}

export interface CensusSummary {
  fromLedger: number;
  toLedger: number;
  days: number;
  /** Every `approve` event in the range. */
  approvals: number;
  /** Approvals with amount zero: the owner closing an allowance. */
  revocations: number;
  /** Approvals for the largest possible amount. */
  unlimited: number;
  approvers: number;
  /** Approvers that are ordinary accounts (`G…`), as opposed to contracts. */
  accountApprovers: number;
  spenders: number;
  tokens: number;
  /** The single busiest approver and how many approvals it made. */
  busiestApprover: { address: string; approvals: number } | null;
  /** Non-zero approvals by how long they were set to last. */
  lifetimes: { label: string; approvals: number }[];
  /** Non-zero approvals whose expiry could not be read from the event. */
  lifetimeUnknown: number;
  /** Approvals per UTC day, oldest first. The first and last day are partial. */
  perDay: { date: string; approvals: number; revocations: number }[];
  /** Spenders by how many different accounts approved them. */
  topSpenders: SpenderCount[];
  /**
   * Allowances that should still be open at `toLedger`: for each
   * (owner, token, spender) the most recent approval, when it is above zero
   * and not yet expired.
   */
  expectedOpen: Grant[];
}

const count = <K>(map: Map<K, number>, key: K): void => {
  map.set(key, (map.get(key) ?? 0) + 1);
};

/** Summarizes the `approve` events of a ledger range. The events may be in any order. */
export function summarize(
  events: readonly ApproveEvent[],
  range: { fromLedger: number; toLedger: number },
): CensusSummary {
  const perApprover = new Map<string, number>();
  const perSpender = new Map<string, { approvals: number; accounts: Set<string> }>();
  const tokens = new Set<string>();
  const lifetimes = LIFETIME_BUCKETS.map((bucket) => ({ label: bucket.label, approvals: 0 }));
  const latest = new Map<string, ApproveEvent>();
  let revocations = 0;
  let unlimited = 0;
  let lifetimeUnknown = 0;

  const days = new Map<string, { approvals: number; revocations: number }>();

  for (const event of events) {
    const date = event.closedAt.slice(0, 10);
    const day = days.get(date) ?? { approvals: 0, revocations: 0 };
    day.approvals++;
    if (event.amount === 0n) day.revocations++;
    days.set(date, day);
    tokens.add(event.token);
    count(perApprover, event.from);

    const key = `${event.from}:${event.token}:${event.spender}`;
    const previous = latest.get(key);
    if (!previous || event.ledger > previous.ledger || (event.ledger === previous.ledger && event.id > previous.id)) {
      latest.set(key, event);
    }

    if (event.amount === 0n) {
      revocations++;
      continue;
    }
    if (event.amount === I128_MAX) unlimited++;

    const spender = perSpender.get(event.spender) ?? { approvals: 0, accounts: new Set<string>() };
    spender.approvals++;
    spender.accounts.add(event.from);
    perSpender.set(event.spender, spender);

    if (event.liveUntilLedger === null) {
      lifetimeUnknown++;
    } else {
      const seconds = (event.liveUntilLedger - event.ledger) * SECONDS_PER_LEDGER;
      const index = LIFETIME_BUCKETS.findIndex((bucket) => seconds <= bucket.maxSeconds);
      lifetimes[index]!.approvals++;
    }
  }

  const busiest = [...perApprover.entries()].sort((a, b) => b[1] - a[1])[0];
  const expectedOpen: Grant[] = [...latest.values()]
    .filter(
      (event) =>
        event.amount > 0n &&
        (event.liveUntilLedger === null || event.liveUntilLedger >= range.toLedger),
    )
    .map(({ from, token, spender, amount, liveUntilLedger, ledger }) => ({
      from,
      token,
      spender,
      amount,
      liveUntilLedger,
      ledger,
    }));

  return {
    fromLedger: range.fromLedger,
    toLedger: range.toLedger,
    days: ((range.toLedger - range.fromLedger) * SECONDS_PER_LEDGER) / 86_400,
    approvals: events.length,
    revocations,
    unlimited,
    approvers: perApprover.size,
    accountApprovers: [...perApprover.keys()].filter((address) => address.startsWith("G")).length,
    spenders: perSpender.size,
    tokens: tokens.size,
    busiestApprover: busiest ? { address: busiest[0], approvals: busiest[1] } : null,
    lifetimes,
    lifetimeUnknown,
    perDay: [...days.entries()]
      .map(([date, day]) => ({ date, ...day }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    topSpenders: [...perSpender.entries()]
      .map(([spender, value]) => ({
        spender,
        approvals: value.approvals,
        accounts: value.accounts.size,
      }))
      .sort((a, b) => b.accounts - a.accounts || b.approvals - a.approvals),
    expectedOpen,
  };
}

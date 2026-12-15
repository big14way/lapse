import { describe, expect, it } from "vitest";
import { I128_MAX, summarize, type ApproveEvent } from "../src/index.js";

const TOKEN = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const ALICE = "GDX4KLVI4ZJCKOAR4IYKAT4VOZ3BHHGGGFWRAP3ICC5WHYLMZI7EZNEY";
const BOB = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const VAULT = "CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL";
const ROUTER = "CAVDNBQZ6CK4S6R3QZRWXXNJZSH62BNSV5T3DQA37T6PVDLMDTZF4T7E";
const DEX = "CDTJ74TD7LU2MA5RFZ7RYOR2LRVEAYJHOXVAYTDRNTUZAOG3VHR73CWU";

let next = 0;
function approval(overrides: Partial<ApproveEvent>): ApproveEvent {
  next++;
  return {
    id: String(next).padStart(6, "0"),
    ledger: 1000,
    closedAt: "2026-12-15T00:00:00Z",
    txHash: "00",
    token: TOKEN,
    from: ALICE,
    spender: ROUTER,
    amount: 10n,
    liveUntilLedger: 1000 + 17_280, // one day at 5 seconds a ledger
    ...overrides,
  };
}

const range = { fromLedger: 1000, toLedger: 2000 };

describe("summarize", () => {
  it("counts approvals, revocations and unlimited approvals", () => {
    const summary = summarize(
      [
        approval({}),
        approval({ amount: I128_MAX, spender: DEX }),
        approval({ amount: 0n, spender: DEX, ledger: 1500 }),
      ],
      range,
    );
    expect(summary.approvals).toBe(3);
    expect(summary.revocations).toBe(1);
    expect(summary.unlimited).toBe(1);
  });

  it("counts approvers, telling accounts from contracts", () => {
    const summary = summarize(
      [approval({}), approval({ from: BOB }), approval({ from: VAULT }), approval({ from: BOB })],
      range,
    );
    expect(summary.approvers).toBe(3);
    expect(summary.accountApprovers).toBe(2);
    expect(summary.busiestApprover).toEqual({ address: BOB, approvals: 2 });
  });

  it("sorts lifetimes into buckets and leaves revocations out", () => {
    const summary = summarize(
      [
        approval({ liveUntilLedger: 1000 + 12 }), // 1 minute
        approval({ liveUntilLedger: 1000 + 13 }), // just over: up to 1 hour
        approval({ liveUntilLedger: 1000 + 17_280 * 180 }), // the network maximum
        approval({ liveUntilLedger: null }),
        approval({ amount: 0n, liveUntilLedger: 0 }),
      ],
      range,
    );
    const by = Object.fromEntries(summary.lifetimes.map((b) => [b.label, b.approvals]));
    expect(by["up to 1 minute"]).toBe(1);
    expect(by["up to 1 hour"]).toBe(1);
    expect(by["more than 90 days"]).toBe(1);
    expect(summary.lifetimeUnknown).toBe(1);
    expect(summary.lifetimes.reduce((sum, b) => sum + b.approvals, 0)).toBe(3);
  });

  it("ranks spenders by how many different accounts approved them", () => {
    const summary = summarize(
      [
        approval({ spender: DEX }),
        approval({ spender: DEX }),
        approval({ spender: DEX }),
        approval({ spender: ROUTER }),
        approval({ spender: ROUTER, from: BOB }),
      ],
      range,
    );
    expect(summary.topSpenders).toEqual([
      { spender: ROUTER, approvals: 2, accounts: 2 },
      { spender: DEX, approvals: 3, accounts: 1 },
    ]);
    expect(summary.spenders).toBe(2);
  });

  it("expects an allowance to be open only when its latest approval is above zero and unexpired", () => {
    const summary = summarize(
      [
        // Open: approved and still valid at the end of the range.
        approval({ spender: ROUTER, ledger: 1100, liveUntilLedger: 5000 }),
        // Closed again by a later zero approval.
        approval({ spender: DEX, ledger: 1100, liveUntilLedger: 5000 }),
        approval({ spender: DEX, ledger: 1200, amount: 0n }),
        // Expired before the end of the range.
        approval({ from: BOB, ledger: 1100, liveUntilLedger: 1500 }),
        // Re-approved after a revocation, events given out of order.
        approval({ from: BOB, spender: DEX, ledger: 1300, amount: 7n, liveUntilLedger: 9000 }),
        approval({ from: BOB, spender: DEX, ledger: 1200, amount: 0n }),
      ],
      range,
    );
    expect(summary.expectedOpen.map((g) => `${g.from}>${g.spender}:${g.amount}`).sort()).toEqual(
      [`${ALICE}>${ROUTER}:10`, `${BOB}>${DEX}:7`].sort(),
    );
  });

  it("counts approvals per day, oldest first", () => {
    const summary = summarize(
      [
        approval({ closedAt: "2026-12-10T23:59:59Z" }),
        approval({ closedAt: "2026-12-09T00:00:01Z", amount: 0n }),
        approval({ closedAt: "2026-12-10T08:00:00Z" }),
      ],
      range,
    );
    expect(summary.perDay).toEqual([
      { date: "2026-12-09", approvals: 1, revocations: 1 },
      { date: "2026-12-10", approvals: 2, revocations: 0 },
    ]);
  });

  it("reports the range and its length in days", () => {
    const summary = summarize([], { fromLedger: 0, toLedger: 17_280 * 7 });
    expect(summary.days).toBe(7);
    expect(summary.approvals).toBe(0);
    expect(summary.busiestApprover).toBeNull();
    expect(summary.expectedOpen).toEqual([]);
  });
});

describe("surveySpenders", () => {
  it("counts upgradeable contracts and the open allowances they hold", async () => {
    const { surveySpenders } = await import("../src/index.js");
    const survey = surveySpenders(
      [
        { id: "A", kind: "contract", functions: ["upgrade", "swap"], upgradeFunction: "upgrade" },
        { id: "B", kind: "contract", functions: ["swap"], upgradeFunction: null },
        { id: "C", kind: "contract", functions: null, upgradeFunction: null },
        { id: "G", kind: "account", functions: null, upgradeFunction: null },
      ],
      [
        { spender: "A", allowances: 40, owners: 40, unlimited: 0 },
        { spender: "B", allowances: 5, owners: 4, unlimited: 1 },
      ],
    );
    expect(survey).toEqual({
      contracts: 3,
      read: 2,
      accounts: 1,
      upgradeable: 1,
      openHeldByUpgradeable: 40,
    });
  });
});

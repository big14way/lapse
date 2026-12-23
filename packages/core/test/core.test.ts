import { Address, Contract, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import {
  candidatePairs,
  chunk,
  collectApproveEvents,
  cursorLedger,
  decodeApproveEvent,
  emptyRegistry,
  fetchNames,
  formatAmount,
  I128_MAX,
  inParallel,
  instanceKey,
  itemToScVal,
  mergeEvents,
  nameIndex,
  NETWORKS,
  parseDirectoryEntry,
  planRevoke,
  registrySpenders,
  registryTokens,
  sacAllowanceKey,
  tokenLabel,
  uniquePairs,
  withRetries,
  type ApproveEvent,
  type Pair,
} from "../src/index.js";

// Real Testnet addresses used while building Lapse.
const XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const OTHER_TOKEN = "CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL";
const OWNER = "GDX4KLVI4ZJCKOAR4IYKAT4VOZ3BHHGGGFWRAP3ICC5WHYLMZI7EZNEY";
const SPENDER_A = "GA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJVSGZ";
const SPENDER_B = "GDDH4TTDYSY436CQ6CUPMRMG4RLKZPFN7BVACFW5MCJRKP3VWAFEXXT6";

function rawApprove(overrides: Partial<rpc.Api.EventResponse> = {}): rpc.Api.EventResponse {
  return {
    id: "0026911493140516864-0000000001",
    type: "contract",
    ledger: 6265465,
    ledgerClosedAt: "2026-12-15T16:20:00Z",
    transactionIndex: 1,
    operationIndex: 0,
    txHash: "c1fa384063e37d161b64e94e7d1c93a709ebb3a17750644bb94bd1063ef29b4e",
    contractId: new Contract(XLM),
    topic: [
      xdr.ScVal.scvSymbol("approve"),
      Address.fromString(OWNER).toScVal(),
      Address.fromString(SPENDER_A).toScVal(),
      xdr.ScVal.scvString("native"),
    ],
    value: xdr.ScVal.scvVec([nativeToScVal(12345678n, { type: "i128" }), xdr.ScVal.scvU32(6315465)]),
    ...overrides,
  };
}

function approval(overrides: Partial<ApproveEvent> = {}): ApproveEvent {
  return {
    id: "1",
    ledger: 100,
    closedAt: "2026-12-15T00:00:00Z",
    txHash: "00",
    token: XLM,
    from: OWNER,
    spender: SPENDER_A,
    amount: 5n,
    liveUntilLedger: 200,
    ...overrides,
  };
}

describe("ledger keys", () => {
  it("builds the Stellar Asset Contract allowance key the network stores", () => {
    const key = sacAllowanceKey(XLM, OWNER, SPENDER_A);
    expect(key.type).toBe("contractData");
    if (key.type !== "contractData") return;
    expect(key.contractData.durability).toBe(xdr.ContractDataDurability.temporary);
    expect(scValToNative(key.contractData.key)).toEqual([
      "Allowance",
      { from: OWNER, spender: SPENDER_A },
    ]);
    // This exact key returned the allowance opened in Testnet transaction c1fa3840….
    expect(key.toXDR("base64")).toMatchInlineSnapshot(`"AAAABgAAAAHXkotywnA8z+r365/0701QSlWouXn8m0UOoshCtNHOYQAAABAAAAABAAAAAgAAAA8AAAAJQWxsb3dhbmNlAAAAAAAAEQAAAAEAAAACAAAADwAAAARmcm9tAAAAEgAAAAAAAAAA78UuqOZSJTgR4jCgT5V2dhOcxjFtED9oELtj4WzKPkwAAAAPAAAAB3NwZW5kZXIAAAAAEgAAAAAAAAAAPww0v5OtDZlx0EzMkPcFURyDiq2XNKSi+w16A/x/6JoAAAAA"`);
  });

  it("gives different keys for different spenders and owners", () => {
    const base = sacAllowanceKey(XLM, OWNER, SPENDER_A).toXDR("base64");
    expect(sacAllowanceKey(XLM, OWNER, SPENDER_B).toXDR("base64")).not.toBe(base);
    expect(sacAllowanceKey(XLM, SPENDER_B, SPENDER_A).toXDR("base64")).not.toBe(base);
    expect(sacAllowanceKey(OTHER_TOKEN, OWNER, SPENDER_A).toXDR("base64")).not.toBe(base);
  });

  it("builds the persistent instance key of a contract", () => {
    const key = instanceKey(XLM);
    if (key.type !== "contractData") throw new Error("wrong key type");
    expect(key.contractData.durability).toBe(xdr.ContractDataDurability.persistent);
    expect(key.contractData.key.type).toBe("scvLedgerKeyContractInstance");
  });
});

describe("chunk", () => {
  it("splits into groups of at most the given size, in order", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
    expect(chunk([1, 2], 5)).toEqual([[1, 2]]);
  });

  it("refuses a size that is not a positive integer", () => {
    expect(() => chunk([1], 0)).toThrow(RangeError);
    expect(() => chunk([1], 1.5)).toThrow(RangeError);
  });
});

describe("approve events", () => {
  it("decodes a Stellar Asset Contract approval", () => {
    expect(decodeApproveEvent(rawApprove())).toEqual({
      id: "0026911493140516864-0000000001",
      ledger: 6265465,
      closedAt: "2026-12-15T16:20:00Z",
      txHash: "c1fa384063e37d161b64e94e7d1c93a709ebb3a17750644bb94bd1063ef29b4e",
      token: XLM,
      from: OWNER,
      spender: SPENDER_A,
      amount: 12345678n,
      liveUntilLedger: 6315465,
    });
  });

  it("decodes an approval without the asset topic", () => {
    const event = decodeApproveEvent(rawApprove({ topic: rawApprove().topic.slice(0, 3) }));
    expect(event?.spender).toBe(SPENDER_A);
  });

  it("keeps the amount when the data is a bare number", () => {
    const event = decodeApproveEvent(rawApprove({ value: nativeToScVal(7n, { type: "i128" }) }));
    expect(event?.amount).toBe(7n);
    expect(event?.liveUntilLedger).toBeNull();
  });

  it("skips events that only share the first topic", () => {
    expect(decodeApproveEvent(rawApprove({ topic: [xdr.ScVal.scvSymbol("approve")] }))).toBeNull();
    expect(
      decodeApproveEvent(
        rawApprove({
          topic: [xdr.ScVal.scvSymbol("approve"), xdr.ScVal.scvU32(1), xdr.ScVal.scvU32(2)],
        }),
      ),
    ).toBeNull();
    expect(decodeApproveEvent(rawApprove({ value: xdr.ScVal.scvString("yes") }))).toBeNull();
    const { contractId: _dropped, ...withoutContract } = rawApprove();
    expect(decodeApproveEvent(withoutContract)).toBeNull();
  });

  it("reads the ledger out of a paging cursor", () => {
    expect(cursorLedger(`${(BigInt(6265706) << 32n).toString().padStart(19, "0")}-0000000001`)).toBe(6265706);
    expect(cursorLedger(`${BigInt(123) << 32n}-0000000000`)).toBe(123);
    expect(() => cursorLedger("not-a-cursor")).toThrow();
  });
});

/**
 * A stand-in for the RPC's event endpoint: one approval in each of the given
 * ledgers, and at most `ledgersPerRequest` ledgers looked at per request, the
 * way the real one bounds a request.
 */
function fakeEventServer(ledgers: number[], latestLedger: number, ledgersPerRequest: number) {
  const cursorAt = (ledger: number) => `${(BigInt(ledger) << 32n).toString().padStart(19, "0")}-0000000000`;
  const requests: number[] = [];
  const server = {
    getEvents: async (request: { startLedger?: number; cursor?: string }) => {
      const from = request.cursor ? cursorLedger(request.cursor) + 1 : request.startLedger!;
      requests.push(from);
      const to = Math.min(from + ledgersPerRequest - 1, latestLedger);
      return {
        latestLedger,
        cursor: cursorAt(to),
        events: ledgers
          .filter((ledger) => ledger >= from && ledger <= to)
          .map((ledger) => rawApprove({ id: cursorAt(ledger), ledger })),
      };
    },
  } as unknown as rpc.Server;
  return { server, requests };
}

describe("reading a range in parts", () => {
  const ledgers = [1000, 1001, 1499, 1500, 2750, 3999, 4000, 4005];

  it("returns every event once, oldest first, whatever the number of parts", async () => {
    for (const segments of [1, 3, 8]) {
      const { server } = fakeEventServer(ledgers, 5000, 400);
      const events = await collectApproveEvents(server, { startLedger: 1000, endLedger: 4000 }, segments);
      expect(events.map((event) => event.ledger)).toEqual([1000, 1001, 1499, 1500, 2750, 3999, 4000]);
    }
  });

  it("starts each part at its own ledger", async () => {
    const { server, requests } = fakeEventServer(ledgers, 5000, 10_000);
    await collectApproveEvents(server, { startLedger: 1000, endLedger: 3999 }, 3);
    expect([...requests].sort((a, b) => a - b)).toEqual([1000, 2000, 3000]);
  });

  it("returns nothing for an empty range", async () => {
    const { server, requests } = fakeEventServer(ledgers, 5000, 400);
    expect(await collectApproveEvents(server, { startLedger: 2000, endLedger: 1999 })).toEqual([]);
    expect(requests).toEqual([]);
  });
});

describe("pacing requests", () => {
  it("keeps results in order and never runs more than the limit at once", async () => {
    let running = 0;
    let most = 0;
    const results = await inParallel([5, 1, 4, 2, 3], 2, async (value) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, value));
      running--;
      return value * 10;
    });
    expect(results).toEqual([50, 10, 40, 20, 30]);
    expect(most).toBe(2);
  });

  it("tries a failed request again, and gives up after the last attempt", async () => {
    let calls = 0;
    const flaky = async () => {
      if (++calls < 3) throw new Error("refused");
      return "ok";
    };
    expect(await withRetries(3, flaky, 1)).toBe("ok");
    expect(calls).toBe(3);
    await expect(withRetries(2, () => Promise.reject(new Error("refused")), 1)).rejects.toThrow("refused");
  });
});

describe("registry", () => {
  const range = { fromLedger: 100, toLedger: 300 };

  it("counts approvals per pair and remembers the latest ledger", () => {
    const registry = mergeEvents(
      emptyRegistry("testnet"),
      [approval({ ledger: 120 }), approval({ ledger: 180 }), approval({ spender: SPENDER_B })],
      range,
    );
    expect(registry.entries).toEqual([
      { token: XLM, spender: SPENDER_A, approvals: 2, lastLedger: 180 },
      { token: XLM, spender: SPENDER_B, approvals: 1, lastLedger: 100 },
    ]);
    expect(registry.fromLedger).toBe(100);
    expect(registry.toLedger).toBe(300);
  });

  it("ignores zero approvals, which close an allowance", () => {
    const registry = mergeEvents(emptyRegistry("testnet"), [approval({ amount: 0n })], range);
    expect(registry.entries).toEqual([]);
  });

  it("widens the covered range and leaves the input untouched", () => {
    const first = mergeEvents(emptyRegistry("testnet"), [approval()], range);
    const second = mergeEvents(first, [approval({ ledger: 400 })], { fromLedger: 301, toLedger: 500 });
    expect(second.fromLedger).toBe(100);
    expect(second.toLedger).toBe(500);
    expect(second.entries[0]?.approvals).toBe(2);
    expect(first.entries[0]?.approvals).toBe(1);
  });

  it("lists tokens and spenders once each", () => {
    const registry = mergeEvents(
      emptyRegistry("testnet"),
      [approval(), approval({ spender: SPENDER_B }), approval({ token: OTHER_TOKEN })],
      range,
    );
    expect(registryTokens(registry).sort()).toEqual([OTHER_TOKEN, XLM].sort());
    expect(registrySpenders(registry).sort()).toEqual([SPENDER_A, SPENDER_B].sort());
  });

  it("checks every spender on asset contracts, and only seen pairs on other tokens", () => {
    const registry = mergeEvents(
      emptyRegistry("testnet"),
      [approval(), approval({ token: OTHER_TOKEN, spender: SPENDER_B })],
      range,
    );
    const pairs = candidatePairs(registry, (token) => token === XLM);
    expect(pairs).toContainEqual({ token: XLM, spender: SPENDER_A });
    expect(pairs).toContainEqual({ token: XLM, spender: SPENDER_B });
    expect(pairs).toContainEqual({ token: OTHER_TOKEN, spender: SPENDER_B });
    expect(pairs).not.toContainEqual({ token: OTHER_TOKEN, spender: SPENDER_A });
    expect(pairs).toHaveLength(3);
  });

  it("adds the account's own recent pairs, without duplicates", () => {
    const extra: Pair[] = [
      { token: OTHER_TOKEN, spender: SPENDER_A },
      { token: OTHER_TOKEN, spender: SPENDER_A },
    ];
    expect(candidatePairs(emptyRegistry("testnet"), () => false, extra)).toEqual([extra[0]]);
    expect(uniquePairs(extra)).toHaveLength(1);
  });
});

describe("revoke plan", () => {
  const pairs = (count: number): Pair[] =>
    Array.from({ length: count }, (_, i) => ({
      token: XLM,
      spender: Address.contract(Buffer.alloc(32, i + 1)).toString(),
    }));

  it("closes a single allowance on the token itself", () => {
    expect(planRevoke(NETWORKS.testnet, pairs(1))).toHaveLength(1);
  });

  it("puts up to 50 allowances in one batch call and splits beyond that", () => {
    expect(planRevoke(NETWORKS.testnet, pairs(50)).map((group) => group.length)).toEqual([50]);
    expect(planRevoke(NETWORKS.testnet, pairs(120)).map((group) => group.length)).toEqual([50, 50, 20]);
  });

  it("falls back to one call per allowance where the batch contract is not deployed", () => {
    expect(planRevoke({ ...NETWORKS.testnet, batchRevokeId: null }, pairs(3))).toHaveLength(3);
  });

  it("drops duplicates and handles an empty list", () => {
    const [one] = pairs(1);
    expect(planRevoke(NETWORKS.testnet, [one!, one!])).toEqual([[one]]);
    expect(planRevoke(NETWORKS.testnet, [])).toEqual([]);
  });

  it("encodes an item as the contract's struct, keys in sorted order", () => {
    const value = itemToScVal({ token: XLM, spender: SPENDER_A });
    expect(scValToNative(value)).toEqual({ spender: SPENDER_A, token: XLM });
    if (value.type !== "scvMap") throw new Error("wrong value type");
    expect((value.map ?? []).map((entry) => scValToNative(entry.key))).toEqual(["spender", "token"]);
  });
});

describe("display", () => {
  it("formats amounts with the token's decimals", () => {
    expect(formatAmount(12345678n, 7)).toBe("1.2345678");
    expect(formatAmount(10000000n, 7)).toBe("1");
    expect(formatAmount(5n, 7)).toBe("0.0000005");
    expect(formatAmount(1500n, 2)).toBe("15");
    expect(formatAmount(42n, null)).toBe("42");
    expect(formatAmount(I128_MAX, 0)).toBe("170141183460469231731687303715884105727");
  });

  it("labels tokens by symbol, the native asset as XLM, unknown ones by id", () => {
    const sac = { id: XLM, isStellarAsset: true, name: "native", decimals: 7 };
    expect(tokenLabel({ ...sac, symbol: "native" }, XLM)).toBe("XLM");
    expect(tokenLabel({ ...sac, symbol: "USDC" }, XLM)).toBe("USDC");
    expect(tokenLabel({ ...sac, isStellarAsset: false, symbol: "native" }, XLM)).toBe("native");
    expect(tokenLabel(undefined, XLM)).toBe("CDLZ…CYSC");
  });
});

describe("spenders", () => {
  it("recognizes the functions that replace a contract's code", async () => {
    const { findUpgradeFunction } = await import("../src/index.js");
    const fn = (name: string, takesHash = false) => ({ name, takesHash });
    expect(findUpgradeFunction([fn("swap"), fn("upgrade", true), fn("deposit")])).toBe("upgrade");
    expect(findUpgradeFunction([fn("update_wasm", true)])).toBe("update_wasm");
    expect(findUpgradeFunction([fn("set_wasm_hash", true)])).toBe("set_wasm_hash");
    // Named like an upgrade but takes no hash: it updates something else.
    expect(findUpgradeFunction([fn("update"), fn("upgrade_tier")])).toBeNull();
    // Takes 32 bytes but is not named like an upgrade: a salt or a key.
    expect(findUpgradeFunction([fn("deploy", true), fn("set_authority", true)])).toBeNull();
    expect(findUpgradeFunction([])).toBeNull();
  });
});

describe("inspect", () => {
  it("puts in reach the smaller of balance and allowance", async () => {
    const { reach } = await import("../src/index.js");
    expect(reach(100n, 40n)).toBe(40n);
    expect(reach(25n, 40n)).toBe(25n);
    expect(reach(0n, 40n)).toBe(0n);
    expect(reach(null, 40n)).toBeNull();
  });

  it("lists unlimited allowances first, then upgradeable spenders, then the latest expiry", async () => {
    const { byExposure } = await import("../src/index.js");
    const finding = (spender: string, unlimited: boolean, liveUntilLedger: number) => ({
      token: "T",
      spender,
      amount: 1n,
      liveUntilLedger,
      expiresAt: null,
      unlimited,
      balance: null,
      inReach: null,
    });
    const spenders = new Map([
      ["fixed", { id: "fixed", kind: "contract" as const, functions: ["swap"], upgradeFunction: null }],
      ["changes", { id: "changes", kind: "contract" as const, functions: ["upgrade"], upgradeFunction: "upgrade" }],
    ]);
    const sorted = [
      finding("fixed", false, 900),
      finding("fixed", false, 100),
      finding("changes", false, 50),
      finding("fixed", true, 10),
    ].sort(byExposure(spenders));
    expect(sorted.map((f) => `${f.spender}:${f.liveUntilLedger}`)).toEqual([
      "fixed:10",
      "changes:50",
      "fixed:900",
      "fixed:100",
    ]);
  });
});

describe("demo", () => {
  it("opens six test allowances that expire within the network's limit", async () => {
    const { demoGrants, NETWORKS, I128_MAX } = await import("../src/index.js");
    const grants = demoGrants(NETWORKS.testnet, 1_000_000);
    expect(grants).toHaveLength(6);
    expect(new Set(grants.map((g) => g.spender)).size).toBe(6);
    expect(grants.filter((g) => g.amount === I128_MAX)).toHaveLength(1);
    expect(new Set(grants.map((g) => g.token)).size).toBe(1);
    // An allowance cannot outlive the longest entry lifetime, 3,110,400 ledgers.
    for (const grant of grants) {
      expect(grant.liveUntilLedger).toBeGreaterThan(1_000_000);
      expect(grant.liveUntilLedger - 1_000_000).toBeLessThan(3_110_400);
    }
  });

  it("encodes a grant as a map with sorted keys", async () => {
    const { grantToScVal } = await import("../src/index.js");
    const { scValToNative } = await import("@stellar/stellar-sdk");
    const value = grantToScVal({
      token: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      spender: "GDX4KLVI4ZJCKOAR4IYKAT4VOZ3BHHGGGFWRAP3ICC5WHYLMZI7EZNEY",
      amount: 70n,
      liveUntilLedger: 123,
    });
    expect(Object.keys(scValToNative(value) as object)).toEqual([
      "amount",
      "live_until_ledger",
      "spender",
      "token",
    ]);
    expect((scValToNative(value) as { amount: bigint }).amount).toBe(70n);
  });
});

describe("published names", () => {
  const id = "CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL";

  it("reads a directory entry for the address asked about", () => {
    expect(
      parseDirectoryEntry(id, { address: id, name: " Circle  CCTP ", domain: "Circle.com", tags: ["application"] }),
    ).toEqual({ id, name: "Circle CCTP", domain: "circle.com" });
  });

  it("refuses an entry for another address, an empty name and a domain that is not one", () => {
    expect(parseDirectoryEntry(id, { address: "GOTHER", name: "Circle CCTP" })).toBeNull();
    expect(parseDirectoryEntry(id, { address: id, name: "   " })).toBeNull();
    expect(parseDirectoryEntry(id, { error: "Not found", status: 404 })).toBeNull();
    expect(parseDirectoryEntry(id, { address: id, name: "X", domain: "javascript:alert(1)" })).toEqual({
      id,
      name: "X",
      domain: null,
    });
  });

  it("keeps only the addresses the directory knows, and asks for each once", async () => {
    const asked: string[] = [];
    const fetcher = (async (url: string | URL | Request) => {
      asked.push(String(url));
      return String(url).endsWith(id)
        ? new Response(JSON.stringify({ address: id, name: "Circle CCTP", domain: "circle.com" }))
        : new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
    }) as typeof fetch;
    const names = await fetchNames([id, "CUNKNOWN"], { fetcher });
    expect(names).toEqual([{ id, name: "Circle CCTP", domain: "circle.com" }]);
    expect(asked).toHaveLength(2);
    expect(nameIndex(names).get(id)?.name).toBe("Circle CCTP");
  });
});

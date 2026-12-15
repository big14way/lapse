import { balanceOf } from "./balances.js";
import type { CensusSummary } from "./census.js";
import { SECONDS_PER_LEDGER } from "./networks.js";
import { formatAmount, tokenLabel } from "./tokens.js";
import { I128_MAX, type TokenInfo } from "./types.js";
import type { OpenGrant } from "./verify.js";

/** What open allowances on one token add up to. */
export interface TokenExposure {
  token: string;
  label: string;
  decimals: number | null;
  /** Open allowances on this token. */
  allowances: number;
  /** Accounts with at least one. */
  accounts: number;
  /** Of those accounts, how many hold a balance a spender could take from now. */
  accountsAtRisk: number;
  /**
   * Sum over accounts of what spenders could take right now: the account's
   * balance, or the total of its open allowances if that is smaller.
   */
  reachable: bigint;
}

/** The open allowances one spender holds. */
export interface SpenderHoldings {
  spender: string;
  allowances: number;
  owners: number;
  unlimited: number;
}

export interface OpenStats {
  allowances: number;
  accounts: number;
  /** Open allowances per spender, the spender with most owners first. */
  spenders: SpenderHoldings[];
  unlimited: number;
  unlimitedAccounts: number;
  /** Open allowances that stay valid for more than 30 days from the ledger they were checked at. */
  longLived: number;
  exposure: TokenExposure[];
}

/** Adds up the open allowances per token and what they expose. */
export function openStats(
  open: readonly OpenGrant[],
  latestLedger: number,
  tokens: ReadonlyMap<string, TokenInfo>,
  balances: ReadonlyMap<string, bigint>,
): OpenStats {
  const perToken = new Map<string, Map<string, bigint>>();
  const counts = new Map<string, number>();
  for (const grant of open) {
    const accounts = perToken.get(grant.token) ?? new Map<string, bigint>();
    accounts.set(grant.from, (accounts.get(grant.from) ?? 0n) + grant.currentAmount);
    perToken.set(grant.token, accounts);
    counts.set(grant.token, (counts.get(grant.token) ?? 0) + 1);
  }

  const exposure: TokenExposure[] = [...perToken.entries()].map(([token, accounts]) => {
    let reachable = 0n;
    let accountsAtRisk = 0;
    for (const [address, approved] of accounts) {
      const balance = balanceOf(balances, { address, token }) ?? 0n;
      const amount = balance < approved ? balance : approved;
      if (amount > 0n) accountsAtRisk++;
      reachable += amount;
    }
    const info = tokens.get(token);
    return {
      token,
      label: tokenLabel(info, token),
      decimals: info?.decimals ?? null,
      allowances: counts.get(token) ?? 0,
      accounts: accounts.size,
      accountsAtRisk,
      reachable,
    };
  });
  exposure.sort((a, b) => b.accounts - a.accounts || b.allowances - a.allowances);

  const perSpender = new Map<string, { allowances: number; owners: Set<string>; unlimited: number }>();
  for (const grant of open) {
    const held = perSpender.get(grant.spender) ?? { allowances: 0, owners: new Set<string>(), unlimited: 0 };
    held.allowances++;
    held.owners.add(grant.from);
    if (grant.currentAmount === I128_MAX) held.unlimited++;
    perSpender.set(grant.spender, held);
  }
  const spenders: SpenderHoldings[] = [...perSpender.entries()]
    .map(([spender, held]) => ({
      spender,
      allowances: held.allowances,
      owners: held.owners.size,
      unlimited: held.unlimited,
    }))
    .sort((a, b) => b.owners - a.owners || b.allowances - a.allowances);

  const unlimited = open.filter((grant) => grant.currentAmount === I128_MAX);
  const thirtyDays = (30 * 86_400) / SECONDS_PER_LEDGER;
  return {
    allowances: open.length,
    accounts: new Set(open.map((grant) => grant.from)).size,
    spenders,
    unlimited: unlimited.length,
    unlimitedAccounts: new Set(unlimited.map((grant) => grant.from)).size,
    longLived: open.filter((grant) => grant.currentLiveUntilLedger - latestLedger > thirtyDays).length,
    exposure,
  };
}

const n = (value: number): string => value.toLocaleString("en-US");
const percent = (part: number, whole: number): string =>
  whole === 0 ? "0%" : `${((100 * part) / whole).toFixed(1)}%`;
const short = (address: string): string => `${address.slice(0, 6)}…${address.slice(-4)}`;
const grouped = (amount: bigint, decimals: number | null): string => {
  const [whole = "0", fraction] = formatAmount(amount, decimals).split(".");
  const wholeGrouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction ? `${wholeGrouped}.${fraction.slice(0, 2)}` : wholeGrouped;
};

/** Says in words how much of the picture one spender accounts for. */
function concentration(stats: OpenStats): string[] {
  const [largest, ...others] = stats.spenders;
  if (!largest || stats.allowances === 0) return [];
  const restAllowances = others.reduce((sum, row) => sum + row.allowances, 0);
  const restUnlimited = others.reduce((sum, row) => sum + row.unlimited, 0);
  return [
    `One spender holds ${n(largest.allowances)} of the ${n(stats.allowances)} open allowances ` +
      `(${percent(largest.allowances, stats.allowances)}), from ${n(largest.owners)} owners. ` +
      `The other ${n(others.length)} spenders hold ${n(restAllowances)} between them, ${n(restUnlimited)} of those with no limit. ` +
      "Read every total in this file with that in mind: it describes one large application and a long tail, not thousands of unrelated cases.",
    "",
  ];
}

/** What reading every spender's interface showed. */
export interface SpenderSurvey {
  /** Spenders that are contracts, and how many of those had a readable interface. */
  contracts: number;
  read: number;
  /** Spenders that are ordinary accounts: someone holds their key. */
  accounts: number;
  /** Contracts whose interface has a function that replaces their code. */
  upgradeable: number;
  /** Open allowances held by those contracts. */
  openHeldByUpgradeable: number;
}

/** Counts, among the spenders that hold open allowances and the ones seen in events, which can change. */
export function surveySpenders(
  spenders: readonly { id: string; kind: string; functions: string[] | null; upgradeFunction: string | null }[],
  holdings: readonly SpenderHoldings[],
): SpenderSurvey {
  const contracts = spenders.filter((spender) => spender.kind === "contract");
  const upgradeable = new Set(
    contracts.filter((spender) => spender.upgradeFunction !== null).map((spender) => spender.id),
  );
  return {
    contracts: contracts.length,
    read: contracts.filter((spender) => spender.functions !== null).length,
    accounts: spenders.length - contracts.length,
    upgradeable: upgradeable.size,
    openHeldByUpgradeable: holdings
      .filter((row) => upgradeable.has(row.spender))
      .reduce((sum, row) => sum + row.allowances, 0),
  };
}

export interface ReportInput {
  /** Present when `lapse spenders` has been run for this network. */
  survey?: SpenderSurvey;
  network: string;
  rpcUrl: string;
  generatedAt: Date;
  summary: CensusSummary;
  verifiedAtLedger: number;
  checked: number;
  notChecked: number;
  stats: OpenStats;
}

function surveySection(survey: SpenderSurvey | undefined, stats: OpenStats): string[] {
  if (!survey) return [];
  return [
    "## Can the spender change?",
    "",
    "An allowance is given to an address, not to the code that runs there today. For every spender seen in the period, the interface embedded in its Wasm was read (`lapse spenders`).",
    "",
    "| | |",
    "| --- | ---: |",
    `| Spenders that are contracts | ${n(survey.contracts)} (${n(survey.read)} with a readable interface) |`,
    `| of which have a function that replaces their own code | ${n(survey.upgradeable)} |`,
    `| Open allowances held by those contracts | ${n(survey.openHeldByUpgradeable)} of ${n(stats.allowances)} (${percent(survey.openHeldByUpgradeable, stats.allowances)}) |`,
    `| Spenders that are ordinary accounts, where a person holds the key | ${n(survey.accounts)} |`,
    "",
    "A contract counts when one of its functions is named like an upgrade (`upgrade`, `update_wasm` and the like) and takes a 32-byte argument, the shape of a new code hash. The check can miss a contract that replaces its code under another name. A contract with no such function may still be controlled through settings its admin can change.",
    "",
  ];
}

/** Writes the census as a Markdown document. */
export function renderCensus(input: ReportInput): string {
  const { summary, stats } = input;
  const nonZero = summary.approvals - summary.revocations;
  const busiest = summary.busiestApprover;
  const lines: string[] = [];
  const add = (...text: string[]): void => void lines.push(...text);

  add(
    `# Census of token allowances on Stellar ${input.network}`,
    "",
    `Generated ${input.generatedAt.toISOString().slice(0, 10)} from \`${input.rpcUrl}\` by \`lapse census\`. ` +
      "Every figure below comes from that run. To reproduce it, see the end of this file.",
    "",
    "## What was read",
    "",
    `Every SEP-41 \`approve\` event in ledgers ${n(summary.fromLedger)} to ${n(summary.toLedger)}, ` +
      `about ${summary.days.toFixed(1)} days, which is as far back as the RPC keeps events.`,
    "",
    "| | |",
    "| --- | ---: |",
    `| Approvals | ${n(summary.approvals)} |`,
    `| of which set an allowance above zero | ${n(nonZero)} |`,
    `| of which closed one (amount zero) | ${n(summary.revocations)} (${percent(summary.revocations, summary.approvals)}) |`,
    `| Approvals for the largest possible amount | ${n(summary.unlimited)} |`,
    `| Addresses that approved | ${n(summary.approvers)} |`,
    `| of which ordinary accounts (\`G…\`) | ${n(summary.accountApprovers)} |`,
    `| Spenders approved | ${n(summary.spenders)} |`,
    `| Tokens | ${n(summary.tokens)} |`,
    "",
  );
  if (busiest) {
    add(
      `One address, \`${short(busiest.address)}\`, made ${n(busiest.approvals)} of the approvals ` +
        `(${percent(busiest.approvals, summary.approvals)}). The counts of accounts below are not affected by it; the counts of approvals are.`,
      "",
    );
  }

  add(
    "## How long approvals are set to last",
    "",
    "From the ledger an approval was made in to its expiry ledger, at 5 seconds a ledger.",
    "",
    "| Lifetime | Approvals | Share |",
    "| --- | ---: | ---: |",
    ...summary.lifetimes.map(
      (bucket) => `| ${bucket.label} | ${n(bucket.approvals)} | ${percent(bucket.approvals, nonZero)} |`,
    ),
  );
  if (summary.lifetimeUnknown > 0) {
    add(`| not stated in the event | ${n(summary.lifetimeUnknown)} | ${percent(summary.lifetimeUnknown, nonZero)} |`);
  }

  add(
    "",
    "## What is still open",
    "",
    `For each (owner, token, spender) the latest approval was taken. ${n(summary.expectedOpen.length)} of them were above zero and not yet expired. ` +
      `Events do not show what a spender has used since, so each allowance on a Stellar Asset Contract was then read from ledger state at ledger ${n(input.verifiedAtLedger)} (${n(input.checked)} read` +
      (input.notChecked > 0
        ? `; ${n(input.notChecked)} on tokens deployed from Wasm were not checked, because their storage layout is their own).`
        : ")."),
    "",
    "| | |",
    "| --- | ---: |",
    `| Allowances open right now | ${n(stats.allowances)} |`,
    `| Accounts and contracts that have at least one | ${n(stats.accounts)} |`,
    `| Open allowances with no limit | ${n(stats.unlimited)}, across ${n(stats.unlimitedAccounts)} owners |`,
    `| Open allowances valid for more than 30 more days | ${n(stats.longLived)} (${percent(stats.longLived, stats.allowances)}) |`,
    "",
    "## Who holds them",
    "",
    ...concentration(stats),
    "| Spender | Open allowances | Owners | With no limit |",
    "| --- | ---: | ---: | ---: |",
    ...stats.spenders
      .slice(0, 10)
      .map(
        (row) =>
          `| \`${row.spender}\` | ${n(row.allowances)} | ${n(row.owners)} | ${n(row.unlimited)} |`,
      ),
    "",
    ...surveySection(input.survey, stats),
    "## What spenders could take right now",
    "",
    "For each owner and token: the owner's balance, or the total of its open allowances on that token if that is smaller. Read from ledger state, in token units. For XLM the balance includes the account's reserve.",
    "",
    "| Token | Open allowances | Owners | Owners with a balance in reach | In reach |",
    "| --- | ---: | ---: | ---: | ---: |",
    ...stats.exposure
      .slice(0, 12)
      .map(
        (row) =>
          `| ${row.label} | ${n(row.allowances)} | ${n(row.accounts)} | ${n(row.accountsAtRisk)} | ${grouped(row.reachable, row.decimals)} |`,
      ),
    "",
    "## Spenders",
    "",
    "The contracts most accounts approved in the period.",
    "",
    "| Spender | Accounts | Approvals |",
    "| --- | ---: | ---: |",
    ...summary.topSpenders
      .slice(0, 12)
      .map((row) => `| \`${row.spender}\` | ${n(row.accounts)} | ${n(row.approvals)} |`),
    "",
    "## What this does not show",
    "",
    "- Allowances approved before the first ledger above and never renewed. They exist, and Lapse finds them for a given account, but a census from events cannot count them.",
    "- Whether a spender is safe. An open allowance is a permission, not a loss. No theft through an allowance is known on Stellar.",
    "- Value in dollars. Amounts are in token units.",
    "",
    "## Reproduce",
    "",
    "```sh",
    "pnpm install && pnpm build",
    `node packages/core/dist/cli.js scan --network ${input.network} --events approvals.jsonl`,
    `node packages/core/dist/cli.js census --network ${input.network} --events approvals.jsonl`,
    "```",
    "",
    "The numbers move with the ledger: a later run reads a later week.",
    "",
  );
  return lines.join("\n");
}

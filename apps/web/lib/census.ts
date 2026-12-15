import census from "@lapse/core/data/census.mainnet.json";
import spenderList from "@lapse/core/data/spenders.mainnet.json";

/**
 * The Mainnet census, as the pages show it. Every figure here is read from
 * the file `lapse census` wrote; nothing is typed in by hand.
 */
const { summary, open } = census;
const survey = census.spenderSurvey;

const upgradeable = new Set(
  spenderList.filter((spender) => spender.upgradeFunction !== null).map((spender) => spender.id),
);

export const n = (value: number): string => value.toLocaleString("en-US");
export const percent = (part: number, whole: number, digits = 1): string =>
  `${((100 * part) / whole).toFixed(digits)}%`;
export const shortAddress = (address: string): string =>
  `${address.slice(0, 6)}…${address.slice(-4)}`;

const usdc = open.exposure.find((row) => row.label === "USDC");
const usdcReach = usdc ? Number(BigInt(usdc.reachable) / 10n ** BigInt(usdc.decimals ?? 7)) : 0;

/** 2034467 → "2.03M". */
const compact = (value: number): string =>
  value >= 1_000_000 ? `${(Math.floor(value / 10_000) / 100).toFixed(2)}M` : n(value);

const [largest, ...others] = open.spenders;

/** Share of all open allowances held by the first k spenders, for k = 1…: how concentrated they are. */
const cumulativeShare = open.spenders.reduce<number[]>((acc, row) => {
  acc.push((acc.at(-1) ?? 0) + row.allowances / open.allowances);
  return acc;
}, []);

export const CENSUS = {
  date: census.generatedAt.slice(0, 10),
  dateText: new Date(census.generatedAt).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }),
  days: Math.round(summary.days),
  fromLedger: summary.fromLedger,
  toLedger: summary.toLedger,
  approvals: summary.approvals,
  revocations: summary.revocations,
  revokedShare: percent(summary.revocations, summary.approvals),
  accounts: summary.accountApprovers,
  spenders: summary.spenders,
  tokens: summary.tokens,
  openAllowances: open.allowances,
  owners: open.accounts,
  unlimited: open.unlimited,
  unlimitedOwners: open.unlimitedAccounts,
  usdcReach,
  usdcReachText: compact(usdcReach),
  usdcOwnersAtRisk: usdc?.accountsAtRisk ?? 0,
  contracts: survey?.contracts ?? 0,
  upgradeable: survey?.upgradeable ?? 0,
  heldByUpgradeable: survey?.openHeldByUpgradeable ?? 0,
  heldByUpgradeableShare: percent(survey?.openHeldByUpgradeable ?? 0, open.allowances),
  largestOwners: largest?.owners ?? 0,
  otherSpenders: others.length,
  otherAllowances: others.reduce((sum, row) => sum + row.allowances, 0),
  lifetimes: summary.lifetimes,
  perDay: summary.perDay,
  /** Open allowances of the 16 largest spenders, largest first. */
  perSpender: open.spenders.slice(0, 16).map((row) => row.allowances),
  cumulativeShare,
  topSpenders: open.spenders.slice(0, 3).map((row) => ({
    id: row.spender,
    short: shortAddress(row.spender),
    allowances: row.allowances,
    owners: row.owners,
    upgradeable: upgradeable.has(row.spender),
  })),
  tokenLabels: open.exposure.map((row) => row.label).slice(0, 8),
} as const;

export const LINKS = {
  repo: "https://github.com/big14way/lapse",
  census: "https://github.com/big14way/lapse/blob/main/CENSUS.md",
  readme: "https://github.com/big14way/lapse#readme",
  whyContract: "https://github.com/big14way/lapse#why-a-contract",
  howMany: "https://github.com/big14way/lapse#how-many-fit-in-one-call",
  noIndexer: "https://github.com/big14way/lapse#how-it-finds-allowances-without-an-indexer",
  batchContract:
    "https://stellar.expert/explorer/testnet/contract/CCWYQXL3VFOD6ZS2UR22BMXEZ2EFLJ7DXKGXSD25CRGWVZGYOHSMWJVL",
  close50:
    "https://stellar.expert/explorer/testnet/tx/deb00e4030d2a40c1b8472bfe5a5ae2039ff475822e3889dbdc21f5697fea771",
  close6:
    "https://stellar.expert/explorer/testnet/tx/e0ff4958ed8ad4b64e94e76f49f88c425f18c3de5fbf5444cd963640bc84b592",
} as const;

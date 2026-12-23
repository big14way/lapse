#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { rpc } from "@stellar/stellar-sdk";
import { scanApproveEvents } from "./events.js";
import { findAllowances } from "./find.js";
import { NETWORKS, type NetworkName } from "./networks.js";
import { readBalances } from "./balances.js";
import { summarize } from "./census.js";
import { inspectAccount } from "./inspect.js";
import { DIRECTORY_URL, fetchNames, nameIndex, type AddressName, type NameFile } from "./names.js";
import { emptyRegistry, mergeEvents, registrySpenders, registryTokens, type Registry } from "./registry.js";
import { readSpender, type SpenderInfo } from "./spenders.js";
import { openStats, renderCensus, surveySpenders } from "./report.js";
import { readTokens } from "./tokens.js";
import { verifyOpen } from "./verify.js";
import { buildRevokeTransactions } from "./revoke.js";
import { formatAmount, tokenLabel } from "./tokens.js";
import type { ApproveEvent, TokenInfo } from "./types.js";

const USAGE = `Usage:
  lapse allowances <address> [--network testnet|mainnet] [--registry <file>] [--json]
      Lists the open allowances of an account.

  lapse revoke <address> [--network testnet|mainnet] [--registry <file>]
      Prints the unsigned transactions, one base64 XDR per line, that close
      every open allowance of an account. Sign and send them with any wallet
      or with the Stellar CLI:
        lapse revoke <address> | stellar tx sign --sign-with-key <key> | stellar tx send

  lapse spenders [--network testnet|mainnet] [--registry <file>]
      Reads the interface of every spender in the registry and records
      which of them can have their code replaced.

  lapse names [--network mainnet] [--registry <file>]
      Asks StellarExpert's public directory for a published name for every
      spender in the registry and saves the ones it has, so a list can show
      "Circle CCTP" beside the address. The directory covers Mainnet.

  lapse tokens [--network testnet|mainnet] [--registry <file>]
      Reads the symbol and decimals of every token in the registry and saves
      them, so later reads do not ask the network for them again.

  lapse census [--network testnet|mainnet] --events <file> [--registry <file>] [--out <file>]
      Summarizes the approvals saved by "scan --events", checks against
      ledger state which allowances are still open and what they expose, and
      writes the result as Markdown (default CENSUS.md) and JSON.

  lapse scan [--network testnet|mainnet] [--registry <file>] [--from <ledger>] [--events <file>]
      Reads approve events from the RPC's event window and adds the
      (token, spender) pairs it finds to the registry file. With --events,
      every approval is also appended to that file, one JSON object per line,
      and an interrupted scan picks up where the file ends.
`;

const dataDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "data");
const defaultRegistryPath = (network: NetworkName): string =>
  resolve(dataDir, `registry.${network}.json`);

function loadRegistry(path: string, network: NetworkName): Registry {
  if (!existsSync(path)) return emptyRegistry(network);
  const registry = JSON.parse(readFileSync(path, "utf8")) as Registry;
  if (registry.network !== network) {
    throw new Error(`${path} is a ${registry.network} registry, not ${network}`);
  }
  return registry;
}

/** JSON has no big integers, so amounts are written as strings. */
const plain = (_key: string, value: unknown): unknown =>
  typeof value === "bigint" ? value.toString() : value;

/** Reads spender details saved by "lapse spenders". */
function loadSpenders(path: string): Map<string, SpenderInfo> {
  if (!existsSync(path)) return new Map();
  const infos = JSON.parse(readFileSync(path, "utf8")) as SpenderInfo[];
  return new Map(infos.map((info) => [info.id, info]));
}

/** Reads the published names saved by "lapse names". */
function loadNames(path: string): Map<string, AddressName> {
  if (!existsSync(path)) return new Map();
  return nameIndex((JSON.parse(readFileSync(path, "utf8")) as NameFile).names);
}

/** Reads token details saved by "lapse tokens". */
function loadTokens(path: string): Map<string, TokenInfo> {
  if (!existsSync(path)) return new Map();
  const infos = JSON.parse(readFileSync(path, "utf8")) as TokenInfo[];
  return new Map(infos.map((info) => [info.id, info]));
}

/** Reads approvals saved by an earlier scan, one JSON object per line. */
function loadEvents(path: string): ApproveEvent[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => {
      const event = JSON.parse(line) as Omit<ApproveEvent, "amount"> & { amount: string };
      return { ...event, amount: BigInt(event.amount) };
    });
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      network: { type: "string", default: "testnet" },
      registry: { type: "string" },
      from: { type: "string" },
      events: { type: "string" },
      out: { type: "string" },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command, address] = positionals;
  if (values.help || !command) {
    process.stdout.write(USAGE);
    return;
  }
  if (values.network !== "testnet" && values.network !== "mainnet") {
    throw new Error(`unknown network: ${values.network}`);
  }
  const network = NETWORKS[values.network];
  const registryPath = values.registry ? resolve(values.registry) : defaultRegistryPath(network.name);
  const spendersPath = resolve(dataDir, `spenders.${network.name}.json`);
  const tokensPath = resolve(dataDir, `tokens.${network.name}.json`);
  const namesPath = resolve(dataDir, `names.${network.name}.json`);
  const server = new rpc.Server(network.rpcUrl);

  if (command === "allowances") {
    if (!address) throw new Error("allowances needs an address");
    const registry = loadRegistry(registryPath, network.name);
    const report = await inspectAccount(server, network, address, registry, {
      knownSpenders: loadSpenders(spendersPath),
      knownTokens: loadTokens(tokensPath),
    });
    const names = loadNames(namesPath);

    if (values.json) {
      const findings = report.findings.map((finding) => ({
        ...finding,
        tokenLabel: tokenLabel(report.tokens.get(finding.token), finding.token),
        spenderName: names.get(finding.spender)?.name ?? null,
        spenderUpgradeFunction: report.spenders.get(finding.spender)?.upgradeFunction ?? null,
      }));
      process.stdout.write(`${JSON.stringify(findings, plain, 2)}\n`);
      return;
    }
    console.log(
      `${report.findings.length} open allowance(s) for ${address} on ${network.name} ` +
        `at ledger ${report.latestLedger} (${report.pairsChecked} pairs checked)`,
    );
    for (const finding of report.findings) {
      const token = report.tokens.get(finding.token);
      const label = tokenLabel(token, finding.token);
      const decimals = token?.decimals ?? null;
      const amount = finding.unlimited ? "unlimited" : formatAmount(finding.amount, decimals);
      const expiry = finding.expiresAt
        ? `until ledger ${finding.liveUntilLedger} (~${finding.expiresAt.toISOString().slice(0, 10)})`
        : "expiry unknown";
      const named = names.get(finding.spender);
      const who = named ? `${named.name} (${finding.spender})` : finding.spender;
      console.log(`  ${amount} ${label}  ->  ${who}  ${expiry}`);
      if (finding.inReach !== null) {
        console.log(`      in reach now: ${formatAmount(finding.inReach, decimals)} ${label}`);
      }
      const upgrade = report.spenders.get(finding.spender)?.upgradeFunction;
      if (upgrade) console.log(`      this spender's code can be replaced (function "${upgrade}")`);
    }
    return;
  }

  if (command === "names") {
    if (network.name !== "mainnet") throw new Error("the directory names Mainnet addresses: use --network mainnet");
    const ids = registrySpenders(loadRegistry(registryPath, network.name));
    const names = await fetchNames(ids, {
      pauseMs: 250,
      onProgress: (done) => process.stderr.write(`\r  spender ${done} of ${ids.length}`),
    });
    process.stderr.write("\n");
    const file: NameFile = { source: DIRECTORY_URL, readAt: new Date().toISOString(), names };
    mkdirSync(dirname(namesPath), { recursive: true });
    writeFileSync(namesPath, `${JSON.stringify(file, null, 2)}\n`);
    console.log(`${names.length} of ${ids.length} spenders have a published name: ${namesPath}`);
    return;
  }

  if (command === "tokens") {
    const registry = loadRegistry(registryPath, network.name);
    const infos = [...(await readTokens(server, network, registryTokens(registry))).values()];
    infos.sort((a, b) => a.id.localeCompare(b.id));
    mkdirSync(dirname(tokensPath), { recursive: true });
    writeFileSync(tokensPath, `${JSON.stringify(infos, null, 2)}\n`);
    const assets = infos.filter((info) => info.isStellarAsset).length;
    console.log(
      `${infos.length} tokens: ${assets} Stellar Asset Contracts, ${infos.length - assets} other: ${tokensPath}`,
    );
    return;
  }

  if (command === "spenders") {
    const registry = loadRegistry(registryPath, network.name);
    const ids = registrySpenders(registry);
    const infos: SpenderInfo[] = [];
    for (const [i, id] of ids.entries()) {
      process.stderr.write(`\r  spender ${i + 1} of ${ids.length}`);
      infos.push(await readSpender(server, id));
    }
    process.stderr.write("\n");
    mkdirSync(dirname(spendersPath), { recursive: true });
    writeFileSync(spendersPath, `${JSON.stringify(infos, null, 2)}\n`);
    const contracts = infos.filter((info) => info.kind === "contract");
    const read = contracts.filter((info) => info.functions !== null);
    const upgradeable = read.filter((info) => info.upgradeFunction !== null);
    console.log(
      `${infos.length} spenders: ${contracts.length} contracts, ${read.length} with a readable interface, ` +
        `${upgradeable.length} of those can have their code replaced: ${spendersPath}`,
    );
    return;
  }

  if (command === "revoke") {
    if (!address) throw new Error("revoke needs an address");
    const registry = loadRegistry(registryPath, network.name);
    const found = await findAllowances(server, network, address, registry);
    const transactions = await buildRevokeTransactions(server, network, address, found.allowances);
    console.error(
      `${found.allowances.length} open allowance(s), ${transactions.length} transaction(s) to sign`,
    );
    for (const transaction of transactions) console.log(transaction.toXDR());
    return;
  }

  if (command === "scan") {
    const registry = loadRegistry(registryPath, network.name);
    const health = await server.getHealth();
    const eventsPath = values.events ? resolve(values.events) : null;
    const events: ApproveEvent[] = eventsPath ? loadEvents(eventsPath) : [];
    const known = new Set(events.map((event) => event.id));
    const resumeFrom = events.reduce((max, event) => Math.max(max, event.ledger), 0);

    // With --events the file is the record of what was read, so a new file
    // starts at the oldest ledger the RPC keeps. Without it, only the registry
    // is updated and the scan continues where the registry ends.
    const firstLedger = values.from
      ? Number(values.from)
      : eventsPath
        ? 0
        : (registry.toLedger ?? 0) + 1;
    const windowStart = health.oldestLedger + 20;
    const rangeStart = Math.max(firstLedger, windowStart);
    // Re-read the last saved ledger: it may have been only partly written.
    const fromLedger = Math.max(rangeStart, resumeFrom);
    const toLedger = health.latestLedger;
    if (resumeFrom > 0) console.error(`resuming at ledger ${fromLedger} with ${events.length} saved`);

    for await (const event of scanApproveEvents(server, {
      startLedger: fromLedger,
      endLedger: toLedger,
      onProgress: (reached, seen) =>
        process.stderr.write(`\r  ledger ${reached} of ${toLedger}, ${seen} approvals read`),
    })) {
      if (known.has(event.id)) continue;
      known.add(event.id);
      events.push(event);
      if (eventsPath) appendFileSync(eventsPath, `${JSON.stringify(event, plain)}\n`);
    }
    process.stderr.write("\n");

    const covered = { fromLedger: Math.min(rangeStart, events[0]?.ledger ?? rangeStart), toLedger };
    const merged = mergeEvents(registry, events, covered);
    mkdirSync(dirname(registryPath), { recursive: true });
    writeFileSync(registryPath, `${JSON.stringify(merged, null, 2)}\n`);
    console.log(
      `${events.length} approvals in ledgers ${covered.fromLedger}–${toLedger}; ` +
        `registry now holds ${merged.entries.length} (token, spender) pairs: ${registryPath}`,
    );
    return;
  }

  if (command === "census") {
    if (!values.events) throw new Error("census needs --events <file> written by scan");
    const registry = loadRegistry(registryPath, network.name);
    const events = loadEvents(resolve(values.events));
    if (events.length === 0) throw new Error(`no approvals in ${values.events}`);
    const ledgers = events.map((event) => event.ledger);
    // The census covers the events it was given, not everything the registry
    // has ever seen.
    const range = {
      fromLedger: ledgers.reduce((a, b) => Math.min(a, b)),
      toLedger: ledgers.reduce((a, b) => Math.max(a, b)),
    };

    const summary = summarize(events, range);
    console.error(`${summary.approvals} approvals, ${summary.expectedOpen.length} expected open`);
    const tokens = await readTokens(server, network, [...new Set(events.map((event) => event.token))]);
    const verified = await verifyOpen(server, summary.expectedOpen, tokens, (done, total) =>
      process.stderr.write(`\r  allowances read: ${done} of ${total}`),
    );
    process.stderr.write("\n");
    const balances = await readBalances(
      server,
      verified.open.map((grant) => ({ address: grant.from, token: grant.token })),
      tokens,
    );
    const stats = openStats(verified.open, verified.latestLedger, tokens, balances);

    const surveyed = [...loadSpenders(spendersPath).values()];
    const survey = surveyed.length > 0 ? surveySpenders(surveyed, stats.spenders) : null;

    const report = renderCensus({
      ...(survey ? { survey } : {}),
      network: network.name,
      rpcUrl: network.rpcUrl,
      generatedAt: new Date(),
      summary,
      verifiedAtLedger: verified.latestLedger,
      checked: verified.checked,
      notChecked: verified.notChecked,
      stats,
    });
    const outPath = resolve(values.out ?? "CENSUS.md");
    writeFileSync(outPath, report);
    // The numbers go next to a report written elsewhere, so checking the
    // census does not replace the file the site reads.
    const jsonPath = values.out
      ? `${outPath.replace(/\.md$/i, "")}.json`
      : resolve(dataDir, `census.${network.name}.json`);
    mkdirSync(dirname(jsonPath), { recursive: true });
    const { expectedOpen, ...counts } = summary;
    writeFileSync(
      jsonPath,
      `${JSON.stringify(
        {
          network: network.name,
          generatedAt: new Date().toISOString(),
          verifiedAtLedger: verified.latestLedger,
          summary: { ...counts, expectedOpen: expectedOpen.length },
          checked: verified.checked,
          notChecked: verified.notChecked,
          open: stats,
          spenderSurvey: survey,
        },
        plain,
        2,
      )}\n`,
    );
    console.log(
      `${stats.allowances} allowances open across ${stats.accounts} owners; wrote ${outPath} and ${jsonPath}`,
    );
    return;
  }

  throw new Error(`unknown command: ${command}\n${USAGE}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

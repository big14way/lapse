#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { rpc } from "@stellar/stellar-sdk";
import { scanApproveEvents } from "./events.js";
import { findAllowances } from "./find.js";
import { NETWORKS, type NetworkName } from "./networks.js";
import { emptyRegistry, mergeEvents, type Registry } from "./registry.js";
import { buildRevokeTransactions } from "./revoke.js";
import { formatAmount, tokenLabel } from "./tokens.js";
import type { ApproveEvent } from "./types.js";

const USAGE = `Usage:
  lapse allowances <address> [--network testnet|mainnet] [--registry <file>] [--json]
      Lists the open allowances of an account.

  lapse revoke <address> [--network testnet|mainnet] [--registry <file>]
      Prints the unsigned transactions, one base64 XDR per line, that close
      every open allowance of an account. Sign and send them with any wallet
      or with the Stellar CLI:
        lapse revoke <address> | stellar tx sign --sign-with-key <key> | stellar tx send

  lapse scan [--network testnet|mainnet] [--registry <file>] [--from <ledger>]
      Reads approve events from the RPC's event window and adds the
      (token, spender) pairs it finds to the registry file.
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

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      network: { type: "string", default: "testnet" },
      registry: { type: "string" },
      from: { type: "string" },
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
  const server = new rpc.Server(network.rpcUrl);

  if (command === "allowances") {
    if (!address) throw new Error("allowances needs an address");
    const registry = loadRegistry(registryPath, network.name);
    const found = await findAllowances(server, network, address, registry);

    if (values.json) {
      const plain = (_key: string, value: unknown): unknown =>
        typeof value === "bigint" ? value.toString() : value;
      process.stdout.write(`${JSON.stringify(found.allowances, plain, 2)}\n`);
      return;
    }
    console.log(
      `${found.allowances.length} open allowance(s) for ${address} on ${network.name} ` +
        `at ledger ${found.latestLedger} (${found.pairsChecked} pairs checked)`,
    );
    for (const allowance of found.allowances) {
      const token = found.tokens.get(allowance.token);
      const amount = allowance.unlimited
        ? "unlimited"
        : formatAmount(allowance.amount, token?.decimals ?? null);
      const expiry = allowance.expiresAt
        ? `until ledger ${allowance.liveUntilLedger} (~${allowance.expiresAt.toISOString().slice(0, 10)})`
        : "expiry unknown";
      console.log(
        `  ${amount} ${tokenLabel(token, allowance.token)}  ->  ${allowance.spender}  ${expiry}`,
      );
    }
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
    const fromLedger = Math.max(
      values.from ? Number(values.from) : (registry.toLedger ?? 0) + 1,
      health.oldestLedger + 20,
    );
    const toLedger = health.latestLedger;
    const events: ApproveEvent[] = [];
    for await (const event of scanApproveEvents(server, {
      startLedger: fromLedger,
      endLedger: toLedger,
      onProgress: (reached, seen) =>
        process.stderr.write(`\r  ledger ${reached} of ${toLedger}, ${seen} approvals`),
    })) {
      events.push(event);
    }
    process.stderr.write("\n");
    const merged = mergeEvents(registry, events, { fromLedger, toLedger });
    mkdirSync(dirname(registryPath), { recursive: true });
    writeFileSync(registryPath, `${JSON.stringify(merged, null, 2)}\n`);
    console.log(
      `${events.length} approvals in ledgers ${fromLedger}–${toLedger}; ` +
        `registry now holds ${merged.entries.length} (token, spender) pairs: ${registryPath}`,
    );
    return;
  }

  throw new Error(`unknown command: ${command}\n${USAGE}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

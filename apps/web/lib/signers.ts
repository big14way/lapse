import { post } from "./api";
import type { Pair } from "./format";
import { actAsMlDsaAccount, type Outcome, type Report } from "./mldsa-account";
import type { NetworkName, RevokePlan, SubmitResult } from "./view";
import { signWithWallet } from "./wallet";

/**
 * Who signs. Lapse closes allowances for two kinds of owner:
 *
 *   - "wallet": an ordinary account. The wallet signs the transaction with
 *     its ed25519 key, and that signature also authorizes the call.
 *   - "mldsa": a contract account that authorizes with an ML-DSA-65 key held
 *     in this browser, while a fee account pays. Testnet only.
 *
 * The page does not care which one it has: it asks a signer to close a list
 * or to open the demo allowances and gets the same outcome back.
 */
export type Signer = { kind: "wallet"; address: string } | { kind: "mldsa"; address: string };

/** True when the signer can act on this network. */
export const worksOn = (signer: Signer, network: NetworkName): boolean =>
  signer.kind === "wallet" || network === "testnet";

/** Has the wallet sign each transaction of a plan in turn, and sends them. */
async function runWithWallet(
  network: NetworkName,
  account: string,
  plan: RevokePlan,
  report: Report,
): Promise<Outcome> {
  const outcome: Outcome = { results: [], count: 0, pairs: plan.pairs ?? [] };
  const total = plan.transactions.length;
  for (const [i, transaction] of plan.transactions.entries()) {
    const position = total > 1 ? ` (${i + 1} of ${total})` : "";
    report(`Waiting for your wallet${position}…`);
    const signed = await signWithWallet(network, account, transaction.xdr);
    report(`Sending to the network${position}…`);
    const result = await post<SubmitResult>("/api/submit", { network, xdr: signed });
    outcome.results.push(result);
    if (result.status === "failed") {
      throw new Error(result.detail ?? "The network did not accept the transaction. Nothing was changed.");
    }
    outcome.count += transaction.count;
  }
  return outcome;
}

/** Sets the given allowances of the signer's account to zero. */
export async function closeWith(
  signer: Signer,
  network: NetworkName,
  items: Pair[],
  report: Report,
): Promise<Outcome> {
  if (signer.kind === "mldsa") return actAsMlDsaAccount("close", items, report);
  report("Preparing the transaction…");
  const plan = await post<RevokePlan>("/api/revoke", { network, owner: signer.address, items });
  return runWithWallet(network, signer.address, plan, report);
}

/** Opens the six Testnet demo allowances for the signer's account. */
export async function openDemoWith(signer: Signer, report: Report): Promise<Outcome> {
  if (signer.kind === "mldsa") return actAsMlDsaAccount("demo", [], report);
  report("Preparing the transaction…");
  const plan = await post<RevokePlan>("/api/demo", { owner: signer.address });
  return runWithWallet("testnet", signer.address, plan, report);
}

export type { Outcome, Report };

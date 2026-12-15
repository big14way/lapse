import { n } from "./census";
import type { FindingView, NetworkName } from "./view";

/** Small helpers the app page shares: labels, links and dates. */

export const NETWORK_LABEL: Record<NetworkName, string> = { mainnet: "Mainnet", testnet: "Testnet" };
export const EXPLORER: Record<NetworkName, string> = {
  mainnet: "https://stellar.expert/explorer/public",
  testnet: "https://stellar.expert/explorer/testnet",
};

export type Pair = { token: string; spender: string };
export const keyOf = (pair: Pair): string => `${pair.token}:${pair.spender}`;
export const pairsOf = (findings: FindingView[]): Pair[] =>
  findings.map(({ token, spender }) => ({ token, spender }));
export const looksLikeAddress = (address: string): boolean => /^[GC][A-Z2-7]{55}$/.test(address);

export function addressLink(network: NetworkName, address: string): string {
  return `${EXPLORER[network]}/${address.startsWith("C") ? "contract" : "account"}/${address}`;
}

export function dateText(iso: string | null): string {
  if (!iso) return "an unknown date";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function daysLeft(iso: string | null): string | null {
  if (!iso) return null;
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "ends today";
  return days === 1 ? "1 day left" : `${n(days)} days left`;
}

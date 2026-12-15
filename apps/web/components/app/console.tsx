"use client";

import {
  ArrowUpRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  FileCode2,
  Infinity as InfinityIcon,
  ListChecks,
  Search,
  TimerReset,
  Wallet,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { EASE, Mark } from "@/components/ui";
import { n, shortAddress } from "@/lib/census";
import type {
  ApiError,
  FindingView,
  InspectionView,
  NetworkName,
  RevokePlan,
  SubmitResult,
} from "@/lib/view";
import { connectWallet, disconnectWallet, restoreWallet, signWithWallet } from "@/lib/wallet";

const NETWORK_LABEL: Record<NetworkName, string> = { mainnet: "Mainnet", testnet: "Testnet" };
const EXPLORER: Record<NetworkName, string> = {
  mainnet: "https://stellar.expert/explorer/public",
  testnet: "https://stellar.expert/explorer/testnet",
};

type Pair = { token: string; spender: string };
const keyOf = (pair: Pair): string => `${pair.token}:${pair.spender}`;
const pairsOf = (findings: FindingView[]): Pair[] =>
  findings.map(({ token, spender }) => ({ token, spender }));
const isAccount = (address: string): boolean => /^G[A-Z2-7]{55}$/.test(address);
const looksLikeAddress = (address: string): boolean => /^[GC][A-Z2-7]{55}$/.test(address);

function addressLink(network: NetworkName, address: string): string {
  return `${EXPLORER[network]}/${address.startsWith("C") ? "contract" : "account"}/${address}`;
}

function dateText(iso: string | null): string {
  if (!iso) return "an unknown date";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function daysLeft(iso: string | null): string | null {
  if (!iso) return null;
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "ends today";
  return days === 1 ? "1 day left" : `${n(days)} days left`;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error("The request did not reach Lapse. Check your connection and try again.");
  }
  const data = (await response.json().catch(() => null)) as T | ApiError | null;
  if (!response.ok || data === null) {
    throw new Error((data as ApiError | null)?.error ?? "Something went wrong. Nothing was changed.");
  }
  return data as T;
}

const post = <T,>(path: string, payload: unknown): Promise<T> =>
  api<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

type Read =
  | { state: "idle" }
  | { state: "loading"; address: string }
  | { state: "error"; address: string; message: string }
  | { state: "done"; view: InspectionView };

type Work =
  | { state: "none" }
  | { state: "confirm" }
  | { state: "running"; kind: "close" | "demo"; step: number; of: number; phase: "sign" | "send" }
  | { state: "failed"; message: string }
  | { state: "finished"; kind: "close" | "demo"; closed: number; results: SubmitResult[] };

/** The tool itself: read an address, list what is open, close what is chosen. */
export function Console() {
  const router = useRouter();
  const params = useSearchParams();
  const network: NetworkName = params.get("network") === "testnet" ? "testnet" : "mainnet";
  const addressParam = (params.get("address") ?? "").trim();

  const [input, setInput] = useState(addressParam);
  const [read, setRead] = useState<Read>({ state: "idle" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [wallet, setWallet] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [work, setWork] = useState<Work>({ state: "none" });
  const request = useRef(0);
  /** An address whose list is already on screen, so the URL can change to it without a second read. */
  const skipRead = useRef<string | null>(null);

  const go = useCallback(
    (next: { address?: string; network?: NetworkName }) => {
      const query = new URLSearchParams();
      const address = next.address ?? addressParam;
      const net = next.network ?? network;
      if (net === "testnet") query.set("network", "testnet");
      if (address) query.set("address", address);
      const text = query.toString();
      router.replace(text ? `/app?${text}` : "/app", { scroll: false });
    },
    [addressParam, network, router],
  );

  /**
   * Reads an address. With `only`, the given pairs are read again in place,
   * without the search and without clearing the screen.
   */
  const load = useCallback(async (address: string, net: NetworkName, only?: Pair[]) => {
    const id = ++request.current;
    if (!only) {
      setRead({ state: "loading", address });
      setSelected(new Set());
      setExpanded(null);
    }
    try {
      const view = only
        ? await post<InspectionView>("/api/allowances", { network: net, address, pairs: only })
        : await api<InspectionView>(`/api/allowances?network=${net}&address=${encodeURIComponent(address)}`);
      if (id !== request.current) return;
      setRead({ state: "done", view });
      setSelected((current) => {
        const open = new Set(view.findings.map(keyOf));
        return new Set([...current].filter((key) => open.has(key)));
      });
    } catch (error) {
      if (id !== request.current) return;
      setRead({ state: "error", address, message: (error as Error).message });
    }
  }, []);

  // The address in the URL is the one on screen: reading follows it.
  useEffect(() => {
    setInput(addressParam);
    if (skipRead.current === addressParam) {
      skipRead.current = null;
      return;
    }
    skipRead.current = null;
    if (looksLikeAddress(addressParam)) void load(addressParam, network);
    else if (addressParam)
      setRead({
        state: "error",
        address: addressParam,
        message: "That is not a Stellar address. It starts with G or C and is 56 characters long.",
      });
    else {
      request.current++;
      setRead({ state: "idle" });
    }
  }, [addressParam, network, load]);

  // A wallet connected on an earlier visit is picked up again.
  useEffect(() => {
    let alive = true;
    void restoreWallet(network).then((address) => {
      if (alive && address) setWallet(address);
    });
    return () => {
      alive = false;
    };
    // Only on first load: switching network keeps the same wallet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setWork({ state: "none" });
    const address = input.trim();
    if (address === addressParam && looksLikeAddress(address)) void load(address, network);
    else go({ address });
  };

  /** Opens the wallet picker. With `show`, an empty page then goes on to the wallet's own list. */
  const connect = async (show = true): Promise<string | null> => {
    setConnecting(true);
    const address = await connectWallet(network);
    setConnecting(false);
    if (address) {
      setWallet(address);
      if (show && !addressParam) go({ address });
    }
    return address;
  };

  const disconnect = async () => {
    await disconnectWallet(network);
    setWallet(null);
  };

  const view = read.state === "done" ? read.view : null;
  const findings = useMemo(() => view?.findings ?? [], [view]);
  const chosen = useMemo(
    () => (selected.size > 0 ? findings.filter((finding) => selected.has(keyOf(finding))) : findings),
    [findings, selected],
  );
  const owner = view?.owner ?? null;
  const ownsIt = wallet !== null && owner !== null && wallet === owner;
  const signatures = view
    ? view.batchAvailable
      ? Math.ceil(chosen.length / view.batchSize)
      : chosen.length
    : 0;

  /** Signs and sends each transaction of a plan in turn. Stops at the first one that does not go through. */
  const run = async (
    kind: "close" | "demo",
    plan: RevokePlan,
    account: string,
    known: Pair[],
  ): Promise<void> => {
    const results: SubmitResult[] = [];
    let closed = 0;
    for (const [i, transaction] of plan.transactions.entries()) {
      setWork({ state: "running", kind, step: i + 1, of: plan.transactions.length, phase: "sign" });
      const signed = await signWithWallet(network, account, transaction.xdr);
      setWork({ state: "running", kind, step: i + 1, of: plan.transactions.length, phase: "send" });
      const result = await post<SubmitResult>("/api/submit", { network, xdr: signed });
      results.push(result);
      if (result.status === "failed") {
        throw new Error(result.detail ?? "The network did not accept the transaction. Nothing was changed.");
      }
      closed += transaction.count;
    }
    await load(account, network, known);
    setWork({ state: "finished", kind, closed, results });
  };

  const close = async () => {
    if (!owner || !ownsIt) return;
    try {
      setWork({ state: "running", kind: "close", step: 1, of: signatures, phase: "sign" });
      const plan = await post<RevokePlan>("/api/revoke", {
        network,
        owner,
        items: chosen.map((finding) => ({ token: finding.token, spender: finding.spender })),
      });
      await run("close", plan, owner, pairsOf(findings));
    } catch (error) {
      setWork({ state: "failed", message: (error as Error).message });
      // Some of several transactions may have gone through: show what is open now.
      void load(owner, network, pairsOf(findings));
    }
  };

  const openDemo = async () => {
    const account = wallet ?? (await connect(false));
    if (!account) return;
    try {
      setWork({ state: "running", kind: "demo", step: 1, of: 1, phase: "sign" });
      const plan = await post<RevokePlan>("/api/demo", { owner: account });
      // What is already on screen for this account stays, next to the six new ones.
      const before = view?.owner === account ? pairsOf(findings) : [];
      await run("demo", plan, account, [...before, ...(plan.pairs ?? [])]);
      if (account !== addressParam) {
        skipRead.current = account;
        go({ address: account });
      }
    } catch (error) {
      setWork({ state: "failed", message: (error as Error).message });
    }
  };

  const toggle = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const busy = work.state === "running";
  const unlimited = findings.filter((finding) => finding.unlimited).length;
  const changeable = findings.filter((finding) => finding.spenderUpgradeFunction).length;
  const lastExpiry = findings.reduce<string | null>(
    (latest, finding) =>
      finding.expiresAt && (!latest || finding.expiresAt > latest) ? finding.expiresAt : latest,
    null,
  );

  return (
    <div className="min-h-screen bg-canvas">
      <header className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-3 px-6 pb-2 pt-5">
        <Link href="/" className="flex items-center gap-2 text-violet">
          <Mark size={26} />
          <span className="font-display text-[19px] font-semibold tracking-[-0.02em]">Lapse</span>
        </Link>
        <span className="flex-1" />
        <div className="flex rounded-[10px] bg-white p-1 card-shadow" role="group" aria-label="Network">
          {(["mainnet", "testnet"] as const).map((name) => (
            <button
              key={name}
              type="button"
              disabled={busy}
              onClick={() => {
                setWork({ state: "none" });
                go({ network: name });
              }}
              aria-pressed={network === name}
              className="h-8 rounded-[7px] px-3.5 text-[13px] font-medium transition-colors duration-300"
              style={
                network === name ? { background: "var(--ink)", color: "#fff" } : { color: "var(--muted)" }
              }
            >
              {NETWORK_LABEL[name]}
            </button>
          ))}
        </div>
        {wallet ? (
          <button
            type="button"
            onClick={disconnect}
            disabled={busy}
            title="Disconnect this wallet"
            className="btn btn-secondary btn-sm"
          >
            <span className="size-2 rounded-full bg-good" />
            <span className="font-mono text-[12px]">{shortAddress(wallet)}</span>
          </button>
        ) : (
          <button type="button" onClick={() => connect()} disabled={connecting} className="btn btn-primary btn-sm !px-5">
            <Wallet size={16} />
            {connecting ? "Opening…" : "Connect wallet"}
          </button>
        )}
      </header>

      <main className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 pb-24 pt-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-[clamp(28px,3.4vw,40px)] font-medium leading-[1.1] tracking-[-0.03em]">
            Open allowances
          </h1>
          <p className="t-body">
            Every address that can still move tokens out of an account on Stellar{" "}
            {NETWORK_LABEL[network]}, read from the ledger. Looking needs no wallet.
          </p>
        </div>

        <form onSubmit={onSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <label className="card-shadow flex h-[52px] flex-1 items-center gap-3 rounded-[14px] bg-white px-4">
            <Search size={18} className="shrink-0 text-violet" />
            <span className="sr-only">Stellar address</span>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Paste a Stellar address (G… or C…)"
              spellCheck={false}
              autoComplete="off"
              className="h-full min-w-0 flex-1 bg-transparent font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-[15px] placeholder:text-faint"
            />
          </label>
          <button
            type="submit"
            disabled={!input.trim() || read.state === "loading" || busy}
            className="btn btn-primary !h-[52px] !rounded-[14px]"
          >
            {read.state === "loading" ? "Reading…" : "Check"}
          </button>
          {wallet && wallet !== addressParam ? (
            <button
              type="button"
              onClick={() => {
                setWork({ state: "none" });
                go({ address: wallet });
              }}
              disabled={busy}
              className="btn btn-secondary !h-[52px] !rounded-[14px]"
            >
              Use my wallet
            </button>
          ) : null}
        </form>

        {read.state === "idle" ? (
          <Idle network={network} wallet={wallet} busy={busy} onDemo={openDemo} work={work} />
        ) : null}

        {read.state === "loading" ? <Loading network={network} /> : null}

        {read.state === "error" ? (
          <Notice tone="bad" title="That did not work">
            {read.message}
          </Notice>
        ) : null}

        {view ? (
          <>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <Figure
                icon={<ListChecks size={15} />}
                label="Open allowances"
                value={n(findings.length)}
                sub={`${n(view.pairsChecked)} token and spender pairs checked`}
              />
              <Figure
                icon={<InfinityIcon size={15} />}
                label="With no limit"
                value={n(unlimited)}
                sub={unlimited ? "can take the whole balance" : "every one has a cap"}
                alert={unlimited > 0}
              />
              <Figure
                icon={<FileCode2 size={15} />}
                label="Spender code can change"
                value={n(changeable)}
                sub={changeable ? "the contract has an upgrade function" : "none found"}
              />
              <Figure
                icon={<TimerReset size={15} />}
                label="Last one ends"
                value={findings.length ? dateText(lastExpiry) : "—"}
                sub={findings.length ? (daysLeft(lastExpiry) ?? "") : "nothing is open"}
                small
              />
            </div>

            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start">
              <section className="flex min-w-0 flex-1 flex-col gap-2.5 rounded-[20px] bg-white p-4 card-shadow">
                <div className="flex items-center gap-3 px-1 pb-1">
                  <h2 className="flex-1 text-[15px] font-medium leading-[1.3]">
                    {findings.length
                      ? `What can still spend from ${shortAddress(view.owner)}`
                      : `Nothing can spend from ${shortAddress(view.owner)}`}
                  </h2>
                  {findings.length > 1 ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setSelected(
                          selected.size === findings.length ? new Set() : new Set(findings.map(keyOf)),
                        )
                      }
                      className="font-mono text-[12px] font-medium text-violet"
                    >
                      {selected.size === findings.length ? "Clear selection" : "Select all"}
                    </button>
                  ) : null}
                </div>

                {findings.length === 0 ? (
                  <Empty network={network} view={view} wallet={wallet} busy={busy} onDemo={openDemo} />
                ) : (
                  <ul className="flex flex-col gap-2">
                    <AnimatePresence initial={false}>
                      {findings.map((finding) => (
                        <Row
                          key={keyOf(finding)}
                          finding={finding}
                          network={network}
                          checked={selected.has(keyOf(finding))}
                          open={expanded === keyOf(finding)}
                          disabled={busy}
                          onCheck={() => toggle(keyOf(finding))}
                          onOpen={() => setExpanded(expanded === keyOf(finding) ? null : keyOf(finding))}
                        />
                      ))}
                    </AnimatePresence>
                  </ul>
                )}
              </section>

              <aside className="flex flex-col gap-4 rounded-[20px] bg-ink p-5 text-white lg:sticky lg:top-6 lg:w-[340px]">
                <Action
                  network={network}
                  view={view}
                  chosen={chosen.length}
                  all={selected.size === 0}
                  signatures={signatures}
                  wallet={wallet}
                  ownsIt={ownsIt}
                  connecting={connecting}
                  work={work}
                  onConnect={() => connect()}
                  onConfirm={() => setWork({ state: "confirm" })}
                  onCancel={() => setWork({ state: "none" })}
                  onClose={close}
                  onUseWallet={() => {
                    setWork({ state: "none" });
                    if (wallet) go({ address: wallet });
                  }}
                />
              </aside>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}

function Figure({
  icon,
  label,
  value,
  sub,
  alert = false,
  small = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  sub: string;
  alert?: boolean;
  small?: boolean;
}) {
  return (
    <div className="flex min-h-[132px] flex-col gap-2 rounded-[18px] bg-white p-4 card-shadow">
      <p className="flex items-center gap-2 text-[13px] font-medium leading-[1.3]">
        <span className="grid size-6 place-items-center rounded-md bg-canvas">{icon}</span>
        {label}
      </p>
      <p
        className={`mt-auto font-display leading-none tracking-[-0.03em] ${small ? "text-[24px]" : "text-[36px]"}`}
        style={alert ? { color: "var(--red)" } : undefined}
      >
        {value}
      </p>
      <p className="text-[12px] leading-[1.4] text-faint">{sub}</p>
    </div>
  );
}

function Notice({ tone, title, children }: { tone: "bad" | "good"; title: string; children: ReactNode }) {
  const Icon = tone === "bad" ? CircleAlert : CircleCheck;
  return (
    <div className="flex items-start gap-3 rounded-[18px] bg-white p-5 card-shadow" role="status">
      <Icon size={20} className={tone === "bad" ? "mt-0.5 text-bad" : "mt-0.5 text-good"} />
      <div className="flex flex-col gap-1">
        <p className="text-[15px] font-medium leading-[1.3]">{title}</p>
        <p className="t-body">{children}</p>
      </div>
    </div>
  );
}

function Loading({ network }: { network: NetworkName }) {
  return (
    <div className="flex flex-col gap-3.5" aria-busy="true">
      <p className="t-mono text-violet" role="status">
        Reading the ledger
        {network === "mainnet" ? ". Mainnet has many spenders to ask about, so this takes several seconds." : "…"}
      </p>
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-[132px] rounded-[18px]" />
        ))}
      </div>
      <div className="flex flex-col gap-2 rounded-[20px] bg-white p-4 card-shadow">
        {[0, 1, 2].map((i) => (
          <div key={i} className="skeleton h-[68px] rounded-[14px]" />
        ))}
      </div>
    </div>
  );
}

function DemoButton({
  wallet,
  busy,
  onDemo,
  dark = false,
}: {
  wallet: string | null;
  busy: boolean;
  onDemo: () => void;
  dark?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2.5">
      <button type="button" onClick={onDemo} disabled={busy} className="btn btn-primary w-fit">
        {wallet ? "Open 6 demo allowances" : "Connect a wallet and open 6"}
      </button>
      <p className={`text-[12px] leading-[1.5] ${dark ? "text-white/50" : "text-faint"}`}>
        One signature on Testnet. It approves six small amounts of test XLM to throwaway addresses, so there
        is something to close. The account needs test XLM:{" "}
        <a
          href="https://lab.stellar.org/account/fund"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          fund it in Stellar Lab
        </a>
        .
      </p>
    </div>
  );
}

function Progress({ work }: { work: Work }) {
  if (work.state === "running") {
    return (
      <p className="flex items-center gap-2.5 text-[14px] leading-[1.4]" role="status">
        <span className="spin size-4 rounded-full border-2 border-current border-t-transparent" />
        {work.phase === "sign"
          ? `Waiting for your wallet${work.of > 1 ? ` (${work.step} of ${work.of})` : ""}…`
          : `Sending to the network${work.of > 1 ? ` (${work.step} of ${work.of})` : ""}…`}
      </p>
    );
  }
  if (work.state === "failed") {
    return (
      <p className="flex items-start gap-2 text-[14px] leading-[1.45] text-[#ff9ea1]" role="alert">
        <CircleAlert size={16} className="mt-0.5 shrink-0" />
        {work.message}
      </p>
    );
  }
  return null;
}

function Idle({
  network,
  wallet,
  busy,
  onDemo,
  work,
}: {
  network: NetworkName;
  wallet: string | null;
  busy: boolean;
  onDemo: () => void;
  work: Work;
}) {
  const steps = [
    { title: "Paste", text: "Any account or contract address. Nothing is signed to look." },
    { title: "Read", text: "Each known spender is checked against the token's own storage." },
    { title: "Close", text: "Tick what you no longer want and sign once." },
  ];
  return (
    <div className="grid gap-3.5 lg:grid-cols-[1fr_340px]">
      <div className="grid gap-3.5 sm:grid-cols-3">
        {steps.map((step, i) => (
          <div key={step.title} className="flex min-h-[160px] flex-col gap-2 rounded-[18px] bg-white p-5 card-shadow">
            <p className="t-mono text-violet">0{i + 1}</p>
            <p className="mt-auto font-display text-[20px] font-medium leading-[1.2] tracking-[-0.02em]">
              {step.title}
            </p>
            <p className="text-[14px] leading-[1.5] text-muted">{step.text}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-[20px] bg-ink p-5 text-white">
        <p className="t-mono font-medium uppercase text-lime">Testnet demo</p>
        <p className="font-display text-[20px] font-medium leading-[1.2] tracking-[-0.02em]">
          No allowances of your own? Open six on Testnet and close them.
        </p>
        {network === "testnet" ? (
          <>
            <DemoButton wallet={wallet} busy={busy} onDemo={onDemo} dark />
            <Progress work={work} />
          </>
        ) : (
          <Link href="/app?network=testnet" className="btn btn-primary w-fit">
            Switch to Testnet
          </Link>
        )}
      </div>
    </div>
  );
}

function Empty({
  network,
  view,
  wallet,
  busy,
  onDemo,
}: {
  network: NetworkName;
  view: InspectionView;
  wallet: string | null;
  busy: boolean;
  onDemo: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-[14px] bg-canvas p-6">
      <span className="grid size-11 place-items-center rounded-full bg-[#e6f6ee] text-good">
        <Check size={20} />
      </span>
      <div className="flex flex-col gap-1.5">
        <p className="font-display text-[20px] font-medium leading-[1.2] tracking-[-0.02em]">
          No open allowance found.
        </p>
        <p className="t-body max-w-[560px]">
          {view.pairsChecked > 0
            ? `Lapse asked about ${n(view.pairsChecked)} token and spender pairs and none holds an allowance from this address.`
            : "This address has no recent approvals to follow up."}{" "}
          An allowance to a spender Lapse has never seen would not show here.
        </p>
      </div>
      {network === "testnet" && (!wallet || wallet === view.owner) ? (
        <DemoButton wallet={wallet} busy={busy} onDemo={onDemo} />
      ) : null}
    </div>
  );
}

function Tag({ tone, children }: { tone: "bad" | "violet" | "plain"; children: ReactNode }) {
  const style =
    tone === "bad"
      ? { background: "#fdecec", color: "var(--red)" }
      : tone === "violet"
        ? { background: "var(--violet-soft)", color: "var(--violet)" }
        : { background: "var(--canvas)", color: "var(--muted)" };
  return (
    <span className="pill" style={style}>
      {children}
    </span>
  );
}

function Row({
  finding,
  network,
  checked,
  open,
  disabled,
  onCheck,
  onOpen,
}: {
  finding: FindingView;
  network: NetworkName;
  checked: boolean;
  open: boolean;
  disabled: boolean;
  onCheck: () => void;
  onOpen: () => void;
}) {
  const tone = finding.unlimited ? "var(--red)" : finding.spenderUpgradeFunction ? "var(--amber)" : "#c9cdd8";
  const left = daysLeft(finding.expiresAt);
  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginTop: -8 }}
      transition={{ duration: 0.5, ease: EASE }}
      className="overflow-hidden rounded-[14px] transition-colors duration-300"
      style={{ background: checked ? "var(--violet-soft)" : "var(--canvas)" }}
    >
      <div className="flex items-start gap-3 p-3.5">
        <label className="mt-0.5 grid size-6 shrink-0 cursor-pointer place-items-center">
          <input
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={onCheck}
            className="peer sr-only"
            aria-label={`Select the ${finding.tokenLabel} allowance of ${shortAddress(finding.spender)}`}
          />
          <span
            className="grid size-5 place-items-center rounded-md text-white transition-colors duration-200 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-violet"
            style={
              checked ? { background: "var(--violet)" } : { background: "#fff", boxShadow: "inset 0 0 0 1.5px #c9cdd8" }
            }
          >
            {checked ? <Check size={14} strokeWidth={3} /> : null}
          </span>
        </label>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] font-medium leading-[1.35]">
            <span className="size-2 shrink-0 rounded-full" style={{ background: tone }} />
            <span>
              {finding.unlimited ? "Any amount of" : finding.amountText} {finding.tokenLabel}
            </span>
            <span className="font-normal text-muted">to</span>
            <span className="font-mono text-[13px]">{shortAddress(finding.spender)}</span>
          </p>
          <p className="text-[13px] leading-[1.45] text-muted">
            Until {dateText(finding.expiresAt)}
            {left ? ` · ${left}` : ""}
            {finding.inReachText !== null
              ? ` · ${finding.inReachText} ${finding.tokenLabel} within reach now`
              : ""}
          </p>
          <p className="flex flex-wrap gap-1.5">
            {finding.unlimited ? <Tag tone="bad">No limit</Tag> : null}
            {finding.spenderUpgradeFunction ? <Tag tone="violet">Code can change</Tag> : null}
            {finding.spenderKind === "account" ? <Tag tone="plain">Spender is an account</Tag> : null}
            {finding.spenderKind === "contract" && !finding.spenderInterfaceRead ? (
              <Tag tone="plain">Code not read</Tag>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpen}
          aria-expanded={open}
          aria-label="Details"
          className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-ink transition-transform duration-300"
          style={{ transform: open ? "rotate(180deg)" : "none" }}
        >
          <ChevronDown size={16} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.4, ease: EASE }}
            className="overflow-hidden"
          >
            <dl className="grid gap-x-6 gap-y-2.5 px-3.5 pb-4 pl-[50px] text-[13px] leading-[1.45] sm:grid-cols-[120px_1fr]">
              <dt className="text-faint">Spender</dt>
              <dd className="min-w-0">
                <a
                  href={addressLink(network, finding.spender)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-full items-center gap-1 font-mono text-[12px] text-violet"
                >
                  <span className="truncate">{finding.spender}</span>
                  <ArrowUpRight size={13} className="shrink-0" />
                </a>
                <p className="text-muted">
                  {finding.spenderKind === "account"
                    ? "An ordinary account: whoever holds its key can move the tokens."
                    : finding.spenderUpgradeFunction
                      ? `A contract with a function named “${finding.spenderUpgradeFunction}” that takes a code hash, so its code can be replaced.`
                      : finding.spenderInterfaceRead
                        ? "A contract with no function that replaces its code."
                        : "A contract whose interface could not be read."}
                </p>
              </dd>
              <dt className="text-faint">Token</dt>
              <dd className="min-w-0">
                <a
                  href={addressLink(network, finding.token)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-full items-center gap-1 font-mono text-[12px] text-violet"
                >
                  <span className="truncate">{finding.token}</span>
                  <ArrowUpRight size={13} className="shrink-0" />
                </a>
              </dd>
              <dt className="text-faint">Amount</dt>
              <dd>
                {finding.unlimited
                  ? "No limit: the largest number the token can hold."
                  : `${finding.amountText} ${finding.tokenLabel}`}
              </dd>
              <dt className="text-faint">Valid until</dt>
              <dd>
                {finding.liveUntilLedger !== null
                  ? `Ledger ${n(finding.liveUntilLedger)}, about ${dateText(finding.expiresAt)}`
                  : "Not known"}
              </dd>
            </dl>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.li>
  );
}

function Action({
  network,
  view,
  chosen,
  all,
  signatures,
  wallet,
  ownsIt,
  connecting,
  work,
  onConnect,
  onConfirm,
  onCancel,
  onClose,
  onUseWallet,
}: {
  network: NetworkName;
  view: InspectionView;
  chosen: number;
  all: boolean;
  signatures: number;
  wallet: string | null;
  ownsIt: boolean;
  connecting: boolean;
  work: Work;
  onConnect: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
  onUseWallet: () => void;
}) {
  const count = view.findings.length;
  const noun = chosen === 1 ? "allowance" : "allowances";
  const signs = signatures === 1 ? "one signature" : `${n(signatures)} signatures`;

  if (work.state === "finished") {
    return (
      <>
        <p className="t-mono flex items-center gap-2 font-medium uppercase text-lime">
          <CircleCheck size={15} />
          {work.kind === "demo" ? "Opened" : "Closed"}
        </p>
        <p className="font-display text-[22px] font-medium leading-[1.2] tracking-[-0.02em]">
          {work.kind === "demo"
            ? `${n(work.closed)} demo allowances are open. Now close them.`
            : `${n(work.closed)} ${work.closed === 1 ? "allowance is" : "allowances are"} set to zero.`}
        </p>
        <ul className="flex flex-col gap-1.5">
          {work.results.map((result) => (
            <li key={result.hash}>
              <a
                href={`${EXPLORER[network]}/tx/${result.hash}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-[12px] text-white/75 underline-offset-2 hover:underline"
              >
                {result.hash.slice(0, 8)}…{result.hash.slice(-4)}
                {result.status === "pending" ? " · sent, not confirmed yet" : ""}
                <ArrowUpRight size={13} />
              </a>
            </li>
          ))}
        </ul>
        {count > 0 ? (
          <button type="button" onClick={onCancel} className="btn btn-primary w-full">
            {work.kind === "demo" ? "Choose what to close" : `${n(count)} still open`}
          </button>
        ) : null}
      </>
    );
  }

  if (count === 0) {
    return (
      <>
        <p className="t-mono font-medium uppercase text-lime">Nothing to close</p>
        <p className="text-[14px] leading-[1.5] text-white/70">
          When an allowance shows up here, this is where you close it.
        </p>
        <Progress work={work} />
      </>
    );
  }

  const heading = (
    <>
      <p className="t-mono font-medium uppercase text-lime">{all ? "Close all" : "Close selected"}</p>
      <p className="font-display text-[22px] font-medium leading-[1.2] tracking-[-0.02em]">
        {n(chosen)} {noun}, {signs}.
      </p>
      <p className="text-[14px] leading-[1.5] text-white/70">
        {view.batchAvailable
          ? `Each is set to zero in the same transaction. Either all ${chosen === 1 ? "" : `${n(chosen)} `}close or none does.`
          : "On Mainnet each allowance is closed by its own transaction for now. One signature for all of them works on Testnet."}
      </p>
    </>
  );

  if (!view.owner.startsWith("G")) {
    return (
      <>
        {heading}
        <p className="rounded-xl bg-night-3 p-3.5 text-[13px] leading-[1.5] text-white/70">
          This is a contract address. Lapse can show its allowances; closing them needs a call from the
          contract itself.
        </p>
      </>
    );
  }

  if (!wallet) {
    return (
      <>
        {heading}
        <button type="button" onClick={onConnect} disabled={connecting} className="btn btn-primary w-full">
          <Wallet size={16} />
          {connecting ? "Opening…" : "Connect wallet to close"}
        </button>
        <p className="text-[12px] leading-[1.5] text-white/50">
          You are looking without a wallet. Only the owner of {shortAddress(view.owner)} can close these.
        </p>
      </>
    );
  }

  if (!ownsIt) {
    return (
      <>
        {heading}
        <p className="rounded-xl bg-night-3 p-3.5 text-[13px] leading-[1.5] text-white/70">
          Your wallet is {shortAddress(wallet)}. This list belongs to {shortAddress(view.owner)}, and only
          its owner can close it.
        </p>
        <button type="button" onClick={onUseWallet} className="btn btn-secondary w-full">
          Show my wallet instead
        </button>
      </>
    );
  }

  if (work.state === "running") {
    return (
      <>
        {heading}
        <Progress work={work} />
      </>
    );
  }

  if (work.state === "confirm") {
    return (
      <>
        {heading}
        <p className="rounded-xl bg-night-3 p-3.5 text-[13px] leading-[1.5] text-white/70">
          Apps that still rely on {chosen === 1 ? "this allowance" : "these allowances"} will ask you to
          approve again. Your tokens do not move.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="btn btn-primary flex-1 !px-4">
            Sign and close {n(chosen)}
          </button>
          <button type="button" onClick={onCancel} className="btn btn-ghost !text-white/70">
            Cancel
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {heading}
      <button type="button" onClick={onConfirm} className="btn btn-primary w-full">
        {all ? `Close all ${n(chosen)}` : `Close ${n(chosen)} selected`}
      </button>
      <Progress work={work} />
      <p className="text-[12px] leading-[1.5] text-white/50">
        {all && count > 1 ? "Tick rows to close only some. " : ""}
        {isAccount(view.owner) ? "You pay only the network fee." : ""}
      </p>
    </>
  );
}

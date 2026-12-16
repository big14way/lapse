"use client";

import { FileCode2, Infinity as InfinityIcon, ListChecks, Search, TimerReset } from "lucide-react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { Mark } from "@/components/ui";
import { api, post } from "@/lib/api";
import { n, shortAddress } from "@/lib/census";
import {
  NETWORK_LABEL,
  dateText,
  daysLeft,
  keyOf,
  looksLikeAddress,
  pairsOf,
  type Pair,
} from "@/lib/format";
import {
  createMlDsaAccount,
  forgetMlDsaAccount,
  storedFeeAccount,
  storedMlDsaAccount,
} from "@/lib/mldsa-account";
import { closeWith, openDemoWith, worksOn, type Signer } from "@/lib/signers";
import type { InspectionView, NetworkName } from "@/lib/view";
import { connectWallet, disconnectWallet, restoreWallet } from "@/lib/wallet";
import { Action, Empty, Idle, Progress, SignerMenu, type SignerKind, type Work } from "./action";
import { Figure, Loading, Notice, Row } from "./parts";

type Read =
  | { state: "idle" }
  | { state: "loading"; address: string }
  | { state: "error"; address: string; message: string }
  | { state: "done"; view: InspectionView };

/** Which kind of signer was used last, so the page comes back the same way. */
const PREFERENCE_KEY = "lapse.signer";

/** The tool itself: read an address, list what is open, close what is chosen. */
export function Console() {
  const params = useSearchParams();
  const network: NetworkName = params.get("network") === "testnet" ? "testnet" : "mainnet";
  const addressParam = (params.get("address") ?? "").trim();

  const [input, setInput] = useState(addressParam);
  const [read, setRead] = useState<Read>({ state: "idle" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<string | null>(null);
  const [signer, setSigner] = useState<Signer | null>(null);
  const [feeAccount, setFeeAccount] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [menu, setMenu] = useState(false);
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
      // The page is already here and reads follow the URL, so the address bar
      // changes in place: a round trip to the server could lose what is on screen.
      window.history.replaceState(null, "", text ? `/app?${text}` : "/app");
    },
    [addressParam, network],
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

  // Whoever signed on an earlier visit is picked up again.
  useEffect(() => {
    let alive = true;
    const account = storedMlDsaAccount();
    if (account && window.localStorage.getItem(PREFERENCE_KEY) === "mldsa") {
      setSigner({ kind: "mldsa", address: account });
      setFeeAccount(storedFeeAccount());
      return;
    }
    void restoreWallet(network).then((address) => {
      if (alive && address) setSigner((current) => current ?? { kind: "wallet", address });
    });
    return () => {
      alive = false;
    };
    // Only on first load: switching network keeps the same signer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remember = (next: Signer): Signer => {
    setSigner(next);
    setFeeAccount(next.kind === "mldsa" ? storedFeeAccount() : null);
    window.localStorage.setItem(PREFERENCE_KEY, next.kind);
    return next;
  };

  /** Connects a signer of the given kind. For ML-DSA this creates the account the first time. */
  const connect = async (kind: SignerKind): Promise<Signer | null> => {
    setMenu(false);
    if (kind === "wallet") {
      setConnecting(true);
      const address = await connectWallet(network);
      setConnecting(false);
      return address ? remember({ kind: "wallet", address }) : null;
    }
    const existing = storedMlDsaAccount();
    if (existing) return remember({ kind: "mldsa", address: existing });
    try {
      const address = await createMlDsaAccount((message) =>
        setWork({ state: "running", kind: "setup", message }),
      );
      setWork({ state: "none" });
      return remember({ kind: "mldsa", address });
    } catch (error) {
      setWork({ state: "failed", message: (error as Error).message });
      return null;
    }
  };

  /** From the header menu: connect, then show that account's own list. */
  const connectAndShow = async (kind: SignerKind) => {
    const next = await connect(kind);
    if (next) go({ address: next.address, ...(next.kind === "mldsa" ? { network: "testnet" as const } : {}) });
  };

  const disconnect = async () => {
    setMenu(false);
    if (signer?.kind === "mldsa") forgetMlDsaAccount();
    else await disconnectWallet(network);
    window.localStorage.removeItem(PREFERENCE_KEY);
    setSigner(null);
    setFeeAccount(null);
  };

  const showMine = () => {
    setMenu(false);
    setWork({ state: "none" });
    if (signer) go({ address: signer.address });
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setWork({ state: "none" });
    const address = input.trim();
    if (address === addressParam && looksLikeAddress(address)) void load(address, network);
    else go({ address });
  };

  const view = read.state === "done" ? read.view : null;
  const findings = useMemo(() => view?.findings ?? [], [view]);
  const chosen = useMemo(
    () => (selected.size > 0 ? findings.filter((finding) => selected.has(keyOf(finding))) : findings),
    [findings, selected],
  );
  const signatures = view
    ? view.batchAvailable
      ? Math.ceil(chosen.length / view.batchSize)
      : chosen.length
    : 0;

  const close = async () => {
    if (!view || !signer || signer.address !== view.owner || !worksOn(signer, network)) return;
    const report = (message: string) => setWork({ state: "running", kind: "close", message });
    try {
      report("Preparing…");
      const outcome = await closeWith(signer, network, pairsOf(chosen), report);
      await load(view.owner, network, pairsOf(findings));
      setWork({ state: "finished", kind: "close", count: outcome.count, results: outcome.results });
    } catch (error) {
      setWork({ state: "failed", message: (error as Error).message });
      // Some of several transactions may have gone through: show what is open now.
      void load(view.owner, network, pairsOf(findings));
    }
  };

  /** Opens the six Testnet demo allowances, connecting a signer of `kind` first when none fits. */
  const openDemo = async (kind?: SignerKind) => {
    const fits = signer && worksOn(signer, "testnet") && (!kind || signer.kind === kind);
    const active = fits ? signer : await connect(kind ?? "wallet");
    if (!active) return;
    const report = (message: string) => setWork({ state: "running", kind: "demo", message });
    try {
      report("Preparing…");
      const outcome = await openDemoWith(active, report);
      // What is already on screen for this account stays, next to the six new ones.
      const before = view?.owner === active.address ? pairsOf(findings) : [];
      await load(active.address, "testnet", [...before, ...outcome.pairs]);
      setWork({ state: "finished", kind: "demo", count: outcome.count, results: outcome.results });
      if (active.address !== addressParam) {
        skipRead.current = active.address;
        go({ address: active.address, network: "testnet" });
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

  // The page is drawn on the server first. Until its script has loaded here,
  // the buttons stay disabled so that a click is never silently lost.
  const ready = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const busy = work.state === "running" || !ready;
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
        <div className="card-shadow flex rounded-[10px] bg-white p-1" role="group" aria-label="Network">
          {(["mainnet", "testnet"] as const).map((name) => {
            // A real link, so the switch also works before the page's script has loaded.
            // An ordinary account exists on both networks. A contract account
            // belongs to one, so its address is not carried across.
            const carried = name === network || !addressParam.startsWith("C") ? addressParam : "";
            const query = new URLSearchParams();
            if (name === "testnet") query.set("network", "testnet");
            if (carried) query.set("address", carried);
            const text = query.toString();
            return (
              <a
                key={name}
                href={text ? `/app?${text}` : "/app"}
                aria-current={network === name ? "true" : undefined}
                aria-disabled={busy || undefined}
                onClick={(event) => {
                  event.preventDefault();
                  if (busy) return;
                  setWork({ state: "none" });
                  go({ network: name, address: carried });
                }}
                className="flex h-8 items-center rounded-[7px] px-3.5 text-[13px] font-medium transition-colors duration-300"
                style={
                  network === name ? { background: "var(--ink)", color: "#fff" } : { color: "var(--muted)" }
                }
              >
                {NETWORK_LABEL[name]}
              </a>
            );
          })}
        </div>
        <SignerMenu
          network={network}
          signer={signer}
          feeAccount={feeAccount}
          busy={busy}
          connecting={connecting}
          open={menu}
          onToggle={() => setMenu((value) => !value)}
          onPick={connectAndShow}
          onShow={showMine}
          onDisconnect={disconnect}
        />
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
          <label className="card-shadow flex h-[52px] shrink-0 items-center gap-3 rounded-[14px] bg-white px-4 sm:flex-1">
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
          {signer && signer.address !== addressParam ? (
            <button
              type="button"
              onClick={showMine}
              disabled={busy}
              className="btn btn-secondary !h-[52px] !rounded-[14px]"
            >
              Show my account
            </button>
          ) : null}
        </form>

        {read.state === "idle" ? (
          <Idle network={network} signer={signer} busy={busy} work={work} onDemo={openDemo} />
        ) : null}

        {read.state !== "idle" && !view && (work.state === "running" || work.state === "failed") ? (
          <div className="card-shadow rounded-[14px] bg-white px-4 py-3">
            <Progress work={work} dark={false} />
          </div>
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
                  <Empty network={network} view={view} signer={signer} busy={busy} onDemo={openDemo} />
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
                  signer={signer}
                  work={work}
                  onConnect={() => {
                    window.scrollTo({ top: 0, behavior: "smooth" });
                    setMenu(true);
                  }}
                  onConfirm={() => setWork({ state: "confirm" })}
                  onCancel={() => setWork({ state: "none" })}
                  onClose={close}
                  onShowMine={showMine}
                />
              </aside>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}

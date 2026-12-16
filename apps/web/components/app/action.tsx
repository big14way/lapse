"use client";

import { ArrowUpRight, Check, CircleAlert, CircleCheck, KeyRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { n, shortAddress } from "@/lib/census";
import { EXPLORER } from "@/lib/format";
import { worksOn, type Signer } from "@/lib/signers";
import type { InspectionView, NetworkName, SubmitResult } from "@/lib/view";

/** What the page is doing for the user right now. */
export type Work =
  | { state: "none" }
  | { state: "confirm" }
  | { state: "running"; kind: "close" | "demo" | "setup"; message: string }
  | { state: "failed"; message: string }
  | { state: "finished"; kind: "close" | "demo"; count: number; results: SubmitResult[] };

export type SignerKind = Signer["kind"];

const SIGNER_NAME: Record<SignerKind, string> = { wallet: "Wallet", mldsa: "ML-DSA account" };

/** The line that says what is happening, or what went wrong. */
export function Progress({ work, dark = true }: { work: Work; dark?: boolean }) {
  if (work.state === "running") {
    return (
      <p className="flex items-center gap-2.5 text-[14px] leading-[1.4]" role="status">
        <span className="spin size-4 shrink-0 rounded-full border-2 border-current border-t-transparent" />
        {work.message}
      </p>
    );
  }
  if (work.state === "failed") {
    return (
      <p
        className={`flex items-start gap-2 text-[14px] leading-[1.45] ${dark ? "text-[#ff9ea1]" : "text-bad"}`}
        role="alert"
      >
        <CircleAlert size={16} className="mt-0.5 shrink-0" />
        {work.message}
      </p>
    );
  }
  return null;
}

/** The two ways to sign, as a pair of choices. Used by the header menu and by the demo cards. */
export function SignerChoices({
  network,
  busy,
  onPick,
  walletLabel = "Wallet",
  mldsaLabel = "Post-quantum account",
  dark = false,
}: {
  network: NetworkName;
  busy: boolean;
  onPick: (kind: SignerKind) => void;
  walletLabel?: string;
  mldsaLabel?: string;
  dark?: boolean;
}) {
  const card = dark ? "bg-night-3 hover:bg-[#24263c] text-white" : "bg-canvas hover:bg-[#eaedf4] text-ink";
  const sub = dark ? "text-white/55" : "text-muted";
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={() => onPick("wallet")}
        className={`flex items-start gap-3 rounded-[14px] p-3.5 text-left transition-colors duration-300 disabled:opacity-55 ${card}`}
      >
        <Wallet size={18} className="mt-0.5 shrink-0" />
        <span className="flex flex-col gap-0.5">
          <span className="text-[14px] font-medium leading-[1.3]">{walletLabel}</span>
          <span className={`text-[12px] leading-[1.45] ${sub}`}>
            {network === "testnet"
              ? "An ordinary account in a Stellar wallet such as xBull or Albedo. Signs with ed25519. LOBSTR signs for Mainnet only."
              : "An ordinary account in a Stellar wallet such as xBull, Albedo or LOBSTR. Signs with ed25519."}
          </span>
        </span>
      </button>
      <button
        type="button"
        disabled={busy || network !== "testnet"}
        onClick={() => onPick("mldsa")}
        className={`flex items-start gap-3 rounded-[14px] p-3.5 text-left transition-colors duration-300 disabled:opacity-55 ${card}`}
      >
        <KeyRound size={18} className="mt-0.5 shrink-0" />
        <span className="flex flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-2 text-[14px] font-medium leading-[1.3]">
            {mldsaLabel}
            <span className="pill bg-lime text-ink">Testnet</span>
          </span>
          <span className={`text-[12px] leading-[1.45] ${sub}`}>
            {network === "testnet"
              ? "A contract account that signs with ML-DSA-65. The key is made and kept in this browser."
              : "A contract account that signs with ML-DSA-65. Switch to Testnet to use it."}
          </span>
        </span>
      </button>
    </div>
  );
}

/** The header control: connect, or see who is connected and let go of it. */
export function SignerMenu({
  network,
  signer,
  feeAccount,
  busy,
  connecting,
  open,
  onToggle,
  onPick,
  onShow,
  onDisconnect,
}: {
  network: NetworkName;
  signer: Signer | null;
  feeAccount: string | null;
  busy: boolean;
  connecting: boolean;
  open: boolean;
  onToggle: () => void;
  onPick: (kind: SignerKind) => void;
  onShow: () => void;
  onDisconnect: () => void;
}) {
  const [sure, setSure] = useState(false);
  return (
    <div className="relative">
      {signer ? (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="btn btn-secondary btn-sm"
        >
          <span className="size-2 rounded-full bg-good" />
          {signer.kind === "mldsa" ? <span className="text-[12px] font-medium">ML-DSA</span> : null}
          <span className="font-mono text-[12px]">{shortAddress(signer.address)}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          disabled={connecting || busy}
          aria-expanded={open}
          className="btn btn-primary btn-sm !px-5"
        >
          <Wallet size={16} />
          {connecting ? "Opening…" : "Connect wallet"}
        </button>
      )}

      {open ? <button type="button" aria-label="Close menu" onClick={onToggle} className="fixed inset-0 z-10 cursor-default" /> : null}
      {open ? (
        <div className="card-shadow absolute right-0 top-[48px] z-20 flex w-[340px] max-w-[calc(100vw-48px)] flex-col gap-3 rounded-[18px] bg-white p-3.5">
          {signer ? (
            <>
              <div className="flex flex-col gap-1 px-1 pt-1">
                <p className="t-mono text-violet">{SIGNER_NAME[signer.kind]}</p>
                <p className="break-all font-mono text-[12px] leading-[1.5]">{signer.address}</p>
                {signer.kind === "mldsa" ? (
                  <p className="text-[12px] leading-[1.5] text-muted">
                    Signs with ML-DSA-65, a post-quantum scheme, on Testnet. The key is kept in this
                    browser.{feeAccount ? ` Fees are paid by ${shortAddress(feeAccount)}.` : ""} Switching to
                    a wallet keeps it for later.
                  </p>
                ) : (
                  <p className="text-[12px] leading-[1.5] text-muted">Signs with ed25519 in your wallet.</p>
                )}
              </div>
              <button type="button" onClick={onShow} disabled={busy} className="btn btn-secondary btn-sm w-full">
                Show its allowances
              </button>
              {signer.kind === "mldsa" ? (
                <button
                  type="button"
                  onClick={() => onPick("wallet")}
                  disabled={busy}
                  className="btn btn-primary btn-sm w-full"
                >
                  <Wallet size={15} />
                  Use a wallet instead
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onPick("mldsa")}
                  disabled={busy || network !== "testnet"}
                  title={network === "testnet" ? undefined : "Switch to Testnet to use it"}
                  className="btn btn-secondary btn-sm w-full"
                >
                  <KeyRound size={15} />
                  Use a post-quantum account
                </button>
              )}
              {signer.kind === "mldsa" && sure ? (
                <div className="flex flex-col gap-2 rounded-[12px] bg-[#fdecec] p-3">
                  <p className="text-[12px] leading-[1.5] text-bad">
                    The key exists only in this browser. Without it the account and its test XLM cannot be
                    used again.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSure(false);
                        onDisconnect();
                      }}
                      className="btn btn-sm flex-1 bg-bad text-white"
                    >
                      Remove the key
                    </button>
                    <button type="button" onClick={() => setSure(false)} className="btn btn-ghost btn-sm">
                      Keep
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => (signer.kind === "mldsa" ? setSure(true) : onDisconnect())}
                  className="btn btn-ghost btn-sm w-full"
                >
                  {signer.kind === "mldsa" ? "Forget this account" : "Disconnect"}
                </button>
              )}
            </>
          ) : (
            <>
              <p className="px-1 pt-1 text-[13px] leading-[1.45] text-muted">
                Choose what signs. Looking at an address needs neither.
              </p>
              <SignerChoices network={network} busy={busy} onPick={onPick} />
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** The Testnet try-out: open six allowances with either kind of signer. */
function DemoStart({
  network,
  signer,
  busy,
  onDemo,
  dark = false,
}: {
  network: NetworkName;
  signer: Signer | null;
  busy: boolean;
  onDemo: (kind?: SignerKind) => void;
  dark?: boolean;
}) {
  const note = dark ? "text-white/50" : "text-faint";
  if (signer && worksOn(signer, network)) {
    return (
      <div className="flex flex-col gap-2.5">
        <button type="button" onClick={() => onDemo()} disabled={busy} className="btn btn-primary w-fit">
          Open 6 demo allowances
        </button>
        <p className={`text-[12px] leading-[1.5] ${note}`}>
          {signer.kind === "mldsa" ? (
            "One ML-DSA signature. It approves six amounts of test XLM to throwaway addresses, so there is something to close."
          ) : (
            <>
              One signature on Testnet. It approves six amounts of test XLM to throwaway addresses, so
              there is something to close. The account needs test XLM:{" "}
              <a
                href="https://lab.stellar.org/account/fund"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2"
              >
                fund it in Stellar Lab
              </a>
              .
            </>
          )}
        </p>
      </div>
    );
  }
  return (
    <SignerChoices
      network={network}
      busy={busy}
      onPick={onDemo}
      walletLabel="With a wallet"
      mldsaLabel="With a post-quantum account"
      dark={dark}
    />
  );
}

/** What the page shows before an address is entered. */
export function Idle({
  network,
  signer,
  busy,
  work,
  onDemo,
}: {
  network: NetworkName;
  signer: Signer | null;
  busy: boolean;
  work: Work;
  onDemo: (kind?: SignerKind) => void;
}) {
  const steps = [
    { title: "Paste", text: "Any account or contract address. Nothing is signed to look." },
    { title: "Read", text: "Each known spender is checked against the token's own storage." },
    { title: "Close", text: "Tick what you no longer want and sign once." },
  ];
  return (
    <div className="grid gap-3.5 lg:grid-cols-[1fr_380px]">
      <div className="grid gap-3.5 sm:grid-cols-3">
        {steps.map((step, i) => (
          <div key={step.title} className="card-shadow flex min-h-[160px] flex-col gap-2 rounded-[18px] bg-white p-5">
            <p className="t-mono text-violet">0{i + 1}</p>
            <p className="mt-auto font-display text-[20px] font-medium leading-[1.2] tracking-[-0.02em]">
              {step.title}
            </p>
            <p className="text-[14px] leading-[1.5] text-muted">{step.text}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-[20px] bg-ink p-5 text-white">
        <p className="t-mono font-medium uppercase text-lime">Try it on Testnet</p>
        <p className="font-display text-[20px] font-medium leading-[1.2] tracking-[-0.02em]">
          Open six test allowances and close them with one signature.
        </p>
        {network === "testnet" ? (
          <>
            <DemoStart network={network} signer={signer} busy={busy} onDemo={onDemo} dark />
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

/** The list's empty state. */
export function Empty({
  network,
  view,
  signer,
  busy,
  onDemo,
}: {
  network: NetworkName;
  view: InspectionView;
  signer: Signer | null;
  busy: boolean;
  onDemo: (kind?: SignerKind) => void;
}) {
  const canDemo = network === "testnet" && (!signer || signer.address === view.owner);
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
      {canDemo ? (
        <div className="w-full max-w-[420px]">
          <DemoStart network={network} signer={signer} busy={busy} onDemo={onDemo} />
        </div>
      ) : null}
    </div>
  );
}

/** The dark card next to the list: what will be closed, by whom, and the button that does it. */
export function Action({
  network,
  view,
  chosen,
  all,
  signatures,
  signer,
  work,
  onConnect,
  onConfirm,
  onCancel,
  onClose,
  onShowMine,
}: {
  network: NetworkName;
  view: InspectionView;
  chosen: number;
  all: boolean;
  signatures: number;
  signer: Signer | null;
  work: Work;
  onConnect: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  onClose: () => void;
  onShowMine: () => void;
}) {
  const count = view.findings.length;
  const noun = chosen === 1 ? "allowance" : "allowances";
  const signs = signatures === 1 ? "one signature" : `${n(signatures)} signatures`;
  const ownsIt = signer !== null && signer.address === view.owner && worksOn(signer, network);
  const postQuantum = ownsIt && signer?.kind === "mldsa";

  if (work.state === "finished") {
    return (
      <>
        <p className="t-mono flex items-center gap-2 font-medium uppercase text-lime">
          <CircleCheck size={15} />
          {work.kind === "demo" ? "Opened" : "Closed"}
        </p>
        <p className="font-display text-[22px] font-medium leading-[1.2] tracking-[-0.02em]">
          {work.kind === "demo"
            ? `${n(work.count)} demo allowances are open. Now close them.`
            : `${n(work.count)} ${work.count === 1 ? "allowance is" : "allowances are"} set to zero.`}
        </p>
        {postQuantum ? (
          <p className="text-[13px] leading-[1.5] text-white/60">Authorized with an ML-DSA-65 signature.</p>
        ) : null}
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
          : "On Mainnet each allowance is closed by its own transaction. One signature for all of them works on Testnet, where the batch contract is deployed."}
      </p>
    </>
  );
  const box = "rounded-xl bg-night-3 p-3.5 text-[13px] leading-[1.5] text-white/70";

  if (!signer) {
    return (
      <>
        {heading}
        <button type="button" onClick={onConnect} className="btn btn-primary w-full">
          <Wallet size={16} />
          Connect to close
        </button>
        <p className="text-[12px] leading-[1.5] text-white/50">
          You are only looking. {shortAddress(view.owner)} is{" "}
          {view.owner.startsWith("C") ? "a contract account" : "an ordinary account"}, and only its own
          signer can close these.
        </p>
        <Progress work={work} />
      </>
    );
  }

  if (!ownsIt) {
    return (
      <>
        {heading}
        <p className={box}>
          {signer.address === view.owner
            ? "Your ML-DSA account lives on Testnet. Switch network to act for it."
            : `You are connected as ${shortAddress(signer.address)}. This list belongs to ${shortAddress(view.owner)}, and only its own signer can close it.`}
        </p>
        {signer.address !== view.owner ? (
          <button type="button" onClick={onShowMine} className="btn btn-secondary w-full">
            Show my account instead
          </button>
        ) : null}
        <Progress work={work} />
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
        <p className={box}>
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
        {postQuantum
          ? "The account signs with ML-DSA-65. Its fee account pays the network fee."
          : "You pay only the network fee."}
      </p>
    </>
  );
}

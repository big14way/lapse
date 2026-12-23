"use client";

import { ArrowUpRight, Check, ChevronDown, CircleAlert, CircleCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import { EASE } from "@/components/ui";
import { n, shortAddress } from "@/lib/census";
import { addressLink, dateText, daysLeft } from "@/lib/format";
import type { FindingView, NetworkName } from "@/lib/view";

/** The pieces of the app page that only draw: figures, notices, the loading state and a row of the list. */

export function Figure({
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

export function Notice({ tone, title, children }: { tone: "bad" | "good"; title: string; children: ReactNode }) {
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

export function Loading({ network }: { network: NetworkName }) {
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

export function Row({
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
            aria-label={`Select the ${finding.tokenLabel} allowance of ${finding.spenderName ?? shortAddress(finding.spender)}`}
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
            {finding.spenderName ? <span>{finding.spenderName}</span> : null}
            <span className={finding.spenderName ? "font-mono text-[12px] font-normal text-muted" : "font-mono text-[13px]"}>
              {shortAddress(finding.spender)}
            </span>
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
                {finding.spenderName ? (
                  <p className="text-ink">
                    Listed as {finding.spenderName}
                    {finding.spenderDomain ? ` (${finding.spenderDomain})` : ""} in StellarExpert&apos;s public
                    directory. A name says who the address is listed as, not that it is safe.
                  </p>
                ) : null}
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

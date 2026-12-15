"use client";

import { ClipboardPaste, ListChecks, PenLine, ScanSearch } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Photo } from "./photo";
import { EASE, Reveal } from "./ui";

const STEPS = [
  {
    name: "Paste",
    icon: ClipboardPaste,
    slot: "step-paste",
    alt: "Rows of numbered network ports with cables",
    title: "Any address, no wallet needed",
    body: "Paste a G… or C… address. Lapse only reads at this point, so you can check any account, not just your own.",
    metric: "0",
    metricLabel: "signatures to look",
  },
  {
    name: "Read",
    icon: ScanSearch,
    slot: "step-read",
    alt: "A narrow aisle between shelves of old files",
    title: "Straight from ledger state",
    body: "Each candidate allowance is read from the token contract's own storage through the public RPC, 200 entries per request.",
    metric: "200",
    metricLabel: "entries per request",
  },
  {
    name: "Choose",
    icon: ListChecks,
    slot: "step-choose",
    alt: "A hand ticking boxes on a handwritten checklist",
    title: "The riskiest ones come first",
    body: "Allowances with no limit lead the list, then spenders whose code can be replaced, then the ones that expire last.",
    metric: "50",
    metricLabel: "closed per transaction",
  },
  {
    name: "Sign",
    icon: PenLine,
    slot: "step-sign",
    alt: "A hand signing a sheet of paper with a pen",
    title: "One signature for all of them",
    body: "Your wallet signs one call to the batch contract. Every allowance you ticked is set to zero, or none is.",
    metric: "0.0186 XLM",
    metricLabel: "fee measured for 50 on Testnet",
  },
] as const;

/** Four panels on a dark ground; the chosen one opens wide, the others stand as narrow columns. */
export function Steps() {
  const [open, setOpen] = useState(0);
  return (
    <section id="how" data-nav="dark" className="bg-ink px-6 pb-[151px] pt-[200px] text-white">
      <Reveal className="mx-auto flex max-w-[1200px] flex-col gap-[105px]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="flex max-w-[640px] flex-col gap-4">
            <p className="t-eyebrow !normal-case !tracking-normal !text-lime">004 — HOW IT WORKS</p>
            <h2 className="t-title !font-medium">From an address to a closed allowance.</h2>
          </div>
          <p className="max-w-[280px] text-[15px] leading-[1.5] text-white/60">
            Four steps, no account to create and no indexer behind it.
          </p>
        </div>

        <div className="flex flex-col gap-3 lg:h-[540px] lg:flex-row">
          {STEPS.map((step, i) => {
            const isOpen = i === open;
            const Icon = step.icon;
            return (
              <motion.button
                key={step.name}
                type="button"
                layout
                onClick={() => setOpen(i)}
                onMouseEnter={() => setOpen(i)}
                aria-expanded={isOpen}
                transition={{ duration: 0.7, ease: EASE }}
                className="relative flex min-h-[150px] flex-col overflow-hidden rounded-3xl p-6 text-left"
                style={{
                  // Grow shares come after each panel's own 48px of padding: 714 and 150 wide in all.
                  flex: isOpen ? "666 1 0%" : "102 1 0%",
                  background: isOpen ? "var(--violet)" : "var(--night-2)",
                }}
              >
                <motion.span
                  layout="position"
                  className="t-mono font-medium"
                  style={{ color: isOpen ? "var(--lime)" : "rgba(255,255,255,0.5)" }}
                >
                  0{i + 1}
                </motion.span>

                <AnimatePresence mode="popLayout" initial={false}>
                  {isOpen ? (
                    <motion.div
                      key="open"
                      className="mt-auto flex flex-col gap-8 pt-10 sm:flex-row sm:items-end"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { duration: 0.5, delay: 0.25 } }}
                      exit={{ opacity: 0, transition: { duration: 0.15 } }}
                    >
                      <div className="relative hidden h-[400px] w-[334px] shrink-0 overflow-hidden rounded-2xl sm:block">
                        <Photo slot={step.slot} alt={step.alt} grayscale />
                      </div>
                      <div className="flex w-full max-w-[300px] flex-col gap-3.5">
                        <span className="t-mono font-medium uppercase text-white/70">{step.name}</span>
                        <span className="font-display text-[28px] font-medium leading-[1.1] tracking-[-0.02em]">
                          {step.title}
                        </span>
                        <span className="text-[15px] leading-[1.5] text-white/75">{step.body}</span>
                        <span className="flex flex-col gap-0.5 pt-5">
                          <span className="font-display text-[48px] font-normal leading-none tracking-[-0.03em] text-lime">
                            {step.metric}
                          </span>
                          <span className="text-[13px] text-white/60">{step.metricLabel}</span>
                        </span>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="closed"
                      className="mt-auto flex flex-col gap-3.5"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { duration: 0.4, delay: 0.2 } }}
                      exit={{ opacity: 0, transition: { duration: 0.1 } }}
                    >
                      <Icon size={22} strokeWidth={1.6} />
                      <span className="font-display text-[20px] font-medium leading-[1.2]">{step.name}</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}

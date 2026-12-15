"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CENSUS, n } from "@/lib/census";
import { Photo } from "./photo";
import { EASE, Reveal } from "./ui";

const c = CENSUS;

const FACTS = [
  {
    name: "Spender",
    count: `${c.spenders} spenders seen`,
    slot: "facts-spender",
    alt: "People crossing a street, seen from the waist down",
    text: "Who can take the tokens: a contract, where code decides, or an ordinary account, where a person holds the key.",
    notes: [
      { tag: "Read", line: "Spender is a contract" },
      { tag: "Read", line: `${c.contracts} of ${c.spenders} are contracts` },
    ],
  },
  {
    name: "Amount",
    count: `${c.unlimited} with no limit`,
    slot: "facts-amount",
    alt: "An open-plan office with a few people at a long table",
    text: "How much is left of what you approved, and how much of it your balance could actually cover today.",
    notes: [
      { tag: "Read", line: "No limit set" },
      { tag: "Read", line: "Balance within reach" },
    ],
  },
  {
    name: "Expiry",
    count: "Up to 180 days",
    slot: "facts-expiry",
    alt: "A clock under the iron roof of a railway station",
    text: "The ledger after which the allowance stops working by itself, shown as a date you can read.",
    notes: [
      { tag: "Read", line: "Valid until a set ledger" },
      { tag: "Read", line: "Shown as a calendar date" },
    ],
  },
  {
    name: "Code",
    count: `${c.upgradeable} of ${c.contracts} upgradeable`,
    slot: "facts-code",
    alt: "A screen of code, seen at an angle",
    text: "Whether the spender has a function that replaces its own code. If it does, you approved whatever it becomes.",
    notes: [
      { tag: "Read", line: "Has an upgrade function" },
      { tag: "Read", line: `Holds ${n(c.heldByUpgradeable)} open allowances` },
    ],
  },
] as const;

/** Four tabs over one large picture. The tabs advance by themselves until one is chosen. */
export function Facts() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto) return;
    const timer = setInterval(() => setActive((i) => (i + 1) % FACTS.length), 4200);
    return () => clearInterval(timer);
  }, [auto]);

  const fact = FACTS[active]!;

  return (
    <section className="bg-canvas px-6 pb-28 pt-[100px]">
      <Reveal className="mx-auto flex max-w-[1200px] flex-col gap-10">
        <div className="flex flex-col items-center gap-4">
          <p className="t-eyebrow !normal-case !tracking-normal">003 — WHAT IT SHOWS</p>
          <h2 className="t-title mx-auto max-w-[760px] text-center">Four facts about every allowance.</h2>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {FACTS.map((item, i) => (
            <button
              key={item.name}
              type="button"
              onClick={() => {
                setActive(i);
                setAuto(false);
              }}
              aria-pressed={i === active}
              className="flex flex-col gap-2.5 rounded-2xl px-5 pb-6 pt-5 text-left transition-colors duration-500"
              style={{
                background: i === active ? "#fff" : "transparent",
                boxShadow: i === active ? "none" : "inset 0 0 0 1px var(--line)",
              }}
            >
              <span className="flex items-center justify-between">
                <span className="t-mono text-faint">0{i + 1}</span>
                <span
                  className="size-2 rounded-full transition-colors duration-500"
                  style={
                    i === active
                      ? { background: "var(--violet)" }
                      : { boxShadow: "inset 0 0 0 1.5px var(--faint)" }
                  }
                />
              </span>
              <span className="font-display text-[28px] font-semibold leading-[1.25] tracking-[-0.02em]">
                {item.name}
              </span>
              <span className="t-mono uppercase text-muted">{item.count}</span>
            </button>
          ))}
        </div>

        <div
          className="relative h-[420px] overflow-hidden rounded-3xl lg:h-[540px]"
          style={{ boxShadow: "rgba(14,15,26,0.18) 0 30px 60px -30px" }}
        >
          <AnimatePresence mode="sync">
            <motion.div
              key={fact.slot}
              className="absolute inset-0"
              initial={{ opacity: 0, scale: 1.04 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: EASE }}
            >
              <Photo slot={fact.slot} alt={fact.alt} />
            </motion.div>
          </AnimatePresence>
          <span className="absolute left-5 top-5 rounded-lg bg-white px-3 py-2 font-mono text-[12px] uppercase leading-[1.4]">
            0{active + 1} / 04 · {fact.name}
          </span>
          <AnimatePresence mode="wait">
            <motion.div
              key={fact.name}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              <span className="card-shadow absolute left-8 top-[28%] flex flex-col gap-0.5 rounded-[10px] bg-white px-3.5 py-2.5">
                <span className="font-mono text-[12px] uppercase text-good">✓ {fact.notes[0].tag}</span>
                <span className="text-[14px] leading-[1.3]">{fact.notes[0].line}</span>
              </span>
              <span className="card-shadow absolute bottom-[22%] right-8 flex flex-col gap-0.5 rounded-[10px] bg-white px-3.5 py-2.5">
                <span className="font-mono text-[12px] uppercase text-good">✓ {fact.notes[1].tag}</span>
                <span className="text-[14px] leading-[1.3]">{fact.notes[1].line}</span>
              </span>
            </motion.div>
          </AnimatePresence>
          <span className="absolute bottom-5 left-5 flex items-center gap-2 rounded-lg bg-white px-3 py-2 font-mono text-[12px] uppercase leading-[1.4] text-good">
            <span className="size-1.5 rounded-full bg-good" />
            From the ledger
          </span>
        </div>

        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <p className="t-lead max-w-[560px]">{fact.text}</p>
          <Link href="/app" className="btn btn-primary shrink-0">
            Check an address
          </Link>
        </div>
      </Reveal>
    </section>
  );
}

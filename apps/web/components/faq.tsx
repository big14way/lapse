"use client";

import { Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { LINKS } from "@/lib/census";
import { EASE, Reveal } from "./ui";

const QUESTIONS = [
  {
    q: "Does Lapse ever hold my tokens or my key?",
    a: "No. It reads public ledger state and builds a transaction. Your wallet signs it, and the only thing that transaction can do is set allowances to zero. The one exception is the Testnet post-quantum account: its test key is made and stored in your browser, and never sent to Lapse.",
  },
  {
    q: "What is an allowance?",
    a: "A permission you give an address to move up to an amount of one of your tokens until a set ledger, without asking you again. It is how swaps, vaults and subscriptions pull funds.",
  },
  {
    q: "How does it find them without an indexer?",
    a: "It takes every spender seen on the network in the last week, plus your own recent approvals, and reads each candidate from the token contract's storage. The answer does not depend on having seen the approval itself.",
  },
  {
    q: "Can it miss one?",
    a: "Yes. An allowance to a spender that appears neither in the registry nor in your recent approvals is not found. The registry grows with every scan.",
  },
  {
    q: "What does closing cost?",
    a: "A network fee and nothing else. Closing 50 allowances in one transaction was measured at 0.0186 XLM on Testnet.",
  },
  {
    q: "Does it work with post-quantum accounts?",
    a: "Yes, on Testnet. A contract account can check its own kind of signature, and Lapse closes its allowances the same way: the account signs the call and a separate account pays the fee. The first signer built in is ML-DSA-65. Wallets that hold such a key are new and each signs in its own format, so Lapse does not connect to them yet: the app makes a test key and keeps it in your browser. Ordinary accounts still sign with ed25519.",
  },
  {
    q: "Does it work on Mainnet?",
    a: "Reading works on Mainnet and Testnet. Closing with one signature uses the batch contract, which is deployed on Testnet. On Mainnet Lapse deploys nothing: each allowance is closed with its own transaction, signed in your wallet.",
  },
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="bg-white px-6 py-28">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12 lg:flex-row lg:gap-20">
        <Reveal className="flex flex-col gap-10 lg:w-[380px]">
          <div className="flex flex-col gap-4">
            <p className="t-eyebrow !normal-case !tracking-normal">008 — FAQ</p>
            <h2 className="t-title">Questions people ask first</h2>
            <p className="t-lead">Straight answers on keys, cost and what it can miss.</p>
          </div>
          <div className="flex flex-col gap-[18px] rounded-[20px] bg-ink p-7">
            <p className="flex items-center gap-2.5 font-mono text-[12px] font-medium uppercase leading-[1.4] tracking-[0.06em] text-lime">
              <span className="live-dot size-2 rounded-full bg-lime" />
              Open source · MIT
            </p>
            <h3 className="font-display text-[18px] font-semibold leading-[1.35] tracking-[-0.01em] text-white">
              Every number on this page comes from a script in the repository.
            </h3>
            <a href={LINKS.repo} target="_blank" rel="noreferrer" className="btn btn-primary w-fit">
              Read the code
            </a>
          </div>
        </Reveal>

        <Reveal delay={0.08} className="flex flex-1 flex-col gap-2.5">
          {QUESTIONS.map((item, i) => {
            const isOpen = i === open;
            return (
              <div
                key={item.q}
                className="rounded-[20px] px-6 transition-[background-color,box-shadow] duration-500"
                style={{
                  background: isOpen ? "#fff" : "var(--canvas)",
                  boxShadow: isOpen ? "inset 0 0 0 1px var(--line)" : "none",
                }}
              >
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-4 py-[22px] text-left"
                >
                  <span className="w-7 font-mono text-[12px] font-medium tracking-[0.06em] text-violet">
                    0{i + 1}
                  </span>
                  <span className="flex-1 font-display text-[18px] font-semibold leading-[1.35] tracking-[-0.01em]">
                    {item.q}
                  </span>
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-full transition-[background-color,color,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      background: isOpen ? "var(--violet)" : "#fff",
                      color: isOpen ? "#fff" : "var(--ink)",
                      transform: isOpen ? "rotate(45deg)" : "none",
                    }}
                  >
                    <Plus size={16} />
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.5, ease: EASE }}
                      className="overflow-hidden"
                    >
                      <p className="t-body max-w-[560px] pb-[26px] pl-11">{item.a}</p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}

"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";

const TEXT =
  "An approval on Stellar outlives the tab you gave it in. It can stay open for 180 days, and the contract holding it can be rewritten. Lapse shows you the list and closes it.";

function Word({ word, range, progress }: { word: string; range: [number, number]; progress: MotionValue<number> }) {
  const color = useTransform(progress, range, ["#d7d9df", "#0e0f1a"]);
  return <motion.span style={{ color }}>{word} </motion.span>;
}

/** One statement, pinned while the page scrolls; its words turn from grey to ink as it goes. */
export function Manifesto() {
  const section = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: section, offset: ["start start", "end end"] });
  const words = TEXT.split(" ");

  return (
    <section ref={section} className="relative bg-white lg:h-[1624px]">
      <div className="top-0 flex min-h-[560px] items-center px-6 py-24 lg:sticky lg:h-screen lg:py-0">
        <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 lg:flex-row lg:gap-12">
          <p className="t-eyebrow w-[200px] shrink-0 pt-3 !normal-case !tracking-normal">001 — WHY LAPSE</p>
          <p className="max-w-[952px] font-display text-[clamp(30px,5vw,64px)] font-medium leading-[1.1] tracking-[-0.03em]">
            {words.map((word, i) =>
              reduced ? (
                <span key={i}>{word} </span>
              ) : (
                <Word
                  key={i}
                  word={word}
                  progress={scrollYProgress}
                  range={[(i / words.length) * 0.85, ((i + 1.5) / words.length) * 0.85]}
                />
              ),
            )}
          </p>
        </div>
      </div>
    </section>
  );
}

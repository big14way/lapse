"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** The reference's reveal: 14px of travel, 0.8s, on this curve. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Fades and lifts its children in, once, when they scroll into view. */
export function Reveal({
  children,
  delay = 0,
  y = 14,
  className,
  onLoad = false,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  /** Animate on page load instead of on scroll (the hero). */
  onLoad?: boolean;
}) {
  const reduced = useReducedMotion();
  const initial = { opacity: 0, y: reduced ? 0 : y };
  const shown = { opacity: 1, y: 0 };
  const transition = { duration: 0.8, delay, ease: EASE };
  return onLoad ? (
    <motion.div className={className} initial={initial} animate={shown} transition={transition}>
      {children}
    </motion.div>
  ) : (
    <motion.div
      className={className}
      initial={initial}
      whileInView={shown}
      viewport={{ once: true, margin: "-80px" }}
      transition={transition}
    >
      {children}
    </motion.div>
  );
}

/** The Lapse mark: a ring with a gap, the gap being the allowance that has run out. */
export function Mark({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" fill="none" className={className} aria-hidden>
      <path
        d="M13 3.5a9.5 9.5 0 1 0 9.5 9.5"
        stroke="currentColor"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path d="M13 8.2V13l3.3 2.4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
      <circle cx="20.2" cy="5.8" r="2.3" fill="currentColor" />
    </svg>
  );
}

export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`t-eyebrow ${className}`}>{children}</p>;
}

/** A white floating label with a small dot, as laid over the photographs. */
export function Chip({
  children,
  dot = "var(--violet)",
  className = "",
}: {
  children: ReactNode;
  dot?: string;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full bg-white/[0.92] px-3.5 py-2 font-mono text-[12px] font-medium leading-[1.2] text-ink backdrop-blur ${className}`}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ background: dot }} />
      {children}
    </span>
  );
}

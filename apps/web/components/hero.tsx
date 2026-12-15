"use client";

import { ArrowRight, FileCode2, ListChecks, Search, Undo2 } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import Link from "next/link";
import { useRef } from "react";
import { CENSUS, n } from "@/lib/census";
import { Reveal } from "./ui";
import { Area, Bars, Curve, Kpi, ListRow, Rail, Segments, WindowFrame } from "./window";

/** The app as the census fills it: every figure is from the Mainnet count. */
function CensusWindow() {
  const c = CENSUS;
  const normalized = (values: number[]): number[] => {
    const max = Math.max(...values, 1);
    return values.map((value) => value / max);
  };
  const perDay = normalized(c.perDay.map((day) => day.approvals));
  const closedPerDay = normalized(c.perDay.map((day) => day.revocations));
  const peakOf = (values: number[]): number => values.indexOf(Math.max(...values));

  return (
    <WindowFrame url="lapsehq.vercel.app/app">
      <div className="flex gap-5 bg-white p-4">
        <Rail />
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-1.5 pt-1.5">
          <div className="flex items-start gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="font-display text-[30px] font-medium leading-[1.1] tracking-[-0.02em]">
                Allowance overview
              </p>
              <p className="text-[13px] leading-[1.3] text-muted">
                Stellar Mainnet · {c.usdcReachText} USDC within reach of a spender right now
              </p>
            </div>
            <span className="hidden items-center gap-2 rounded-full bg-white px-3.5 py-2 text-[13px] shadow-[inset_0_0_0_1px_var(--line)] sm:flex">
              <span className="live-dot size-1.5 rounded-full bg-good" />
              Census of {c.dateText}
            </span>
          </div>

          <div className="flex items-center gap-2.5 rounded-full bg-canvas px-4 py-3">
            <Search size={15} className="text-violet" />
            <span className="flex-1 truncate text-[14px] leading-[1.3] text-muted">
              Paste a Stellar address to see what can still spend from it
            </span>
            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-[11px] text-faint">↵</span>
          </div>

          <div className="flex flex-col gap-3.5 lg:flex-row">
            <Kpi
              icon={<ListChecks size={14} />}
              label="Open allowances"
              value={n(c.openAllowances)}
              note={`${n(c.owners)} owners`}
              sub="right now"
            >
              <Bars
                log
                values={[...c.perSpender]}
                titles={c.perSpender.map((count, i) => `Spender ${i + 1}: ${n(count)} open allowances`)}
              />
            </Kpi>
            <Kpi
              icon={<FileCode2 size={14} />}
              label="Held by upgradeable code"
              value={c.heldByUpgradeableShare}
              note={`${c.upgradeable} of ${c.contracts}`}
              sub="spender contracts"
            >
              <Segments total={7} filled={Math.round((7 * c.heldByUpgradeable) / c.openAllowances)} />
            </Kpi>
            <Kpi
              icon={<Undo2 size={14} />}
              label="Closed by their owner"
              value={n(c.revocations)}
              note={c.revokedShare}
              sub={`of ${n(c.approvals)} approvals`}
            >
              <Curve values={closedPerDay} marker={peakOf(closedPerDay)} />
            </Kpi>
          </div>

          <div className="flex flex-col gap-3.5 pb-4 lg:flex-row">
            <div className="flex min-w-0 flex-[730] flex-col gap-2 rounded-[20px] bg-canvas p-4">
              <div className="flex items-center px-0.5 pb-1">
                <span className="flex-1 text-[15px] font-medium leading-[1.3]">
                  Spenders holding the most open allowances
                </span>
                <span className="text-[13px] text-muted">{c.otherSpenders + 1} in all</span>
              </div>
              {c.topSpenders.map((spender) => (
                <ListRow
                  key={spender.id}
                  tone={spender.upgradeable ? "bad" : "warn"}
                  title={`${n(spender.allowances)} allowances from ${n(spender.owners)} owners`}
                  detail={spender.short}
                  tag={spender.upgradeable ? "Code can change" : "Fixed code"}
                  tagTone={spender.upgradeable ? "violet" : "plain"}
                />
              ))}
            </div>
            <div className="flex flex-[280] flex-col gap-1.5 rounded-[20px] bg-ink px-[18px] py-4 text-white">
              <div className="flex items-center">
                <span className="flex-1 text-[15px] font-medium leading-[1.3]">Approvals per day</span>
                <span className="font-mono text-[11px] text-white/50">{c.days}d</span>
              </div>
              <div className="flex items-end gap-2">
                <span className="font-display text-[32px] leading-none tracking-[-0.03em] text-lime">
                  {n(c.approvals)}
                </span>
                <span className="pb-0.5 text-[12px] text-white/50">in the week</span>
              </div>
              <div className="h-[92px]">
                <Area values={perDay} marker={peakOf(perDay)} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </WindowFrame>
  );
}

export function Hero() {
  const stage = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: stage, offset: ["start 110px", "end end"] });
  // The window arrives small and leaning back, and straightens once it is pinned.
  const scale = useTransform(scrollYProgress, [0, 0.45], [0.915, 1]);
  const rotateX = useTransform(scrollYProgress, [0, 0.45], [7, 0]);

  return (
    <section className="relative overflow-x-clip px-6 pt-[172px]">
      <div aria-hidden className="absolute inset-x-0 top-0 h-[900px] overflow-hidden bg-canvas">
        <div
          className="field-a absolute -left-[10%] top-[-20%] h-[90%] w-[60%] rounded-[50%] opacity-80 blur-[70px]"
          style={{ background: "radial-gradient(closest-side, #b9b0ff 0%, rgba(185,176,255,0) 100%)" }}
        />
        <div
          className="field-b absolute right-[-12%] top-[5%] h-[95%] w-[55%] rounded-[50%] opacity-80 blur-[80px]"
          style={{ background: "radial-gradient(closest-side, #c7c0ff 0%, rgba(199,192,255,0) 100%)" }}
        />
        <div
          className="field-a absolute left-[30%] top-[35%] h-[70%] w-[45%] rounded-[50%] opacity-70 blur-[90px]"
          style={{ background: "radial-gradient(closest-side, #ffffff 0%, rgba(255,255,255,0) 100%)" }}
        />
        <div className="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-b from-transparent to-white" />
      </div>

      <div className="relative mx-auto flex max-w-[860px] flex-col items-center gap-6 text-center">
        <Reveal onLoad>
          <div className="flex items-center gap-2 rounded-full bg-white/80 py-[5px] pl-[5px] pr-3.5 shadow-[inset_0_0_0_1px_rgba(14,15,26,0.06)] backdrop-blur">
            <span className="flex items-center gap-[5px] rounded-full bg-lime px-2 py-[3px] font-mono text-[12px] leading-[1.4] text-ink">
              <span className="live-dot size-1.5 rounded-full bg-ink" />
              Stellar · Soroban
            </span>
            <span className="text-[13px] leading-[1.4] text-ink">
              {n(CENSUS.openAllowances)} allowances open on Mainnet today
            </span>
          </div>
        </Reveal>
        <Reveal onLoad delay={0.08} y={18}>
          <h1 className="t-display">
            See every allowance.
            <br />
            Close them all, sign once.
          </h1>
        </Reveal>
        <Reveal onLoad delay={0.16}>
          <p className="t-lead mx-auto max-w-[640px]">
            Every app that can still spend from your Stellar account, how much and until when, read
            straight from the ledger.
          </p>
        </Reveal>
        <Reveal onLoad delay={0.24}>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <Link href="/app" className="btn btn-primary group">
              Check an address
              <ArrowRight
                size={16}
                className="-mr-1 w-0 opacity-0 transition-all duration-300 group-hover:w-4 group-hover:opacity-100"
              />
            </Link>
            <Link href="/app?network=testnet" className="btn btn-secondary">
              Try the Testnet demo
            </Link>
          </div>
        </Reveal>
        <Reveal onLoad delay={0.3}>
          <p className="t-mono text-faint">No sign-up · Read-only until you sign · Open source</p>
        </Reveal>
      </div>

      {/* One screen plus 559px on a wide screen: the window pins at 110px while the page moves under it. */}
      <div ref={stage} className="relative mt-14 lg:h-[calc(100vh+559px)]">
        <div className="lg:sticky lg:top-[110px]" style={{ perspective: 1800 }}>
          <Reveal onLoad delay={0.38} y={40}>
            <motion.div
              className="mx-auto w-full max-w-[1152px] origin-top"
              style={reduced ? undefined : { scale, rotateX }}
            >
              <CensusWindow />
            </motion.div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

import Link from "next/link";
import { LINKS } from "@/lib/census";
import { Mark, Reveal } from "./ui";

export function FinalCta() {
  return (
    <section className="bg-white px-6 pb-28">
      <Reveal className="mx-auto max-w-[1152px]">
        <div
          data-nav="dark"
          className="flex flex-col items-center gap-5 rounded-[20px] px-6 py-[88px] text-center text-white sm:px-12"
          style={{ background: "radial-gradient(80% 120% at 50% 0px, #3324c2 0%, #0e0f1a 62%)" }}
        >
        <p className="font-mono text-[12px] font-medium uppercase leading-[1.4] tracking-[0.06em] text-[#8fa8ff]">
          Get started
        </p>
        <h2 className="t-title max-w-[720px]">See what is still open on your account.</h2>
        <p className="max-w-[560px] text-[18px] leading-[1.55] text-[#a9b0bf]">
          Paste an address. Nothing is signed until you choose to close something.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 pt-3">
          <Link href="/app" className="btn btn-primary">
            Check an address
          </Link>
          <a href={LINKS.repo} target="_blank" rel="noreferrer" className="btn btn-secondary">
            View the code
          </a>
        </div>
        <p className="t-mono text-white/50">No sign-up · Testnet demo included · MIT</p>
        </div>
      </Reveal>
    </section>
  );
}

const columns = [
  {
    title: "Product",
    links: [
      { label: "Check an address", href: "/app" },
      { label: "Testnet demo", href: "/app?network=testnet" },
      { label: "How it works", href: "/#how" },
      { label: "Census", href: "/#census" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "GitHub", href: LINKS.repo },
      { label: "CENSUS.md", href: LINKS.census },
      { label: "Contract on Testnet", href: LINKS.batchContract },
      { label: "50 closed in one transaction", href: LINKS.close50 },
    ],
  },
];

export function Footer() {
  return (
    <footer data-nav="dark" className="overflow-hidden bg-ink px-6 pt-[88px] text-white">
      <div className="mx-auto flex max-w-[1152px] flex-col gap-16">
        <div className="flex flex-col gap-12 lg:flex-row">
          <div className="flex max-w-[469px] flex-1 flex-col gap-4">
            <p className="flex items-center gap-2">
              <Mark size={22} className="text-[#a59cff]" />
              <span className="font-display text-[19px] font-semibold tracking-[-0.02em]">Lapse</span>
            </p>
            <p className="text-[15px] leading-[1.55] text-white/60">
              See every app that can still spend your Stellar tokens, and switch them off with one
              signature.
            </p>
            <p className="flex flex-wrap gap-1.5 pt-1">
              {["Soroban", "SEP-41", "MIT", "Testnet"].map((badge) => (
                <span
                  key={badge}
                  className="rounded-md px-2 py-1 font-mono text-[12px] leading-[1.4] text-white/70 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
                >
                  {badge}
                </span>
              ))}
            </p>
          </div>
          {columns.map((column) => (
            <div key={column.title} className="flex w-[240px] flex-col gap-3.5">
              <p className="text-[13px] leading-[1.4] text-white/40">{column.title}</p>
              {column.links.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  {...(link.href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})}
                  className="text-[15px] leading-[1.55] text-white/[0.62] transition-colors hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </div>
          ))}
        </div>

        <div className="flex flex-col justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row sm:items-center">
          <p className="t-mono text-white/50">© 2026 Lapse. Built for Stellar Hacks: Full Orbit. MIT licence.</p>
          <p className="flex w-fit items-center gap-2 rounded-full bg-white/[0.06] px-3 py-1.5 font-mono text-[12px] leading-[1.4] text-white/70">
            <span className="live-dot size-1.5 rounded-full bg-good" />
            Testnet contracts live
          </p>
        </div>
      </div>
      <p
        aria-hidden
        className="mx-auto -mb-[0.2em] mt-2 select-none text-center font-display font-semibold leading-[0.8] tracking-[-0.05em] text-[#8f86ff]/20"
        style={{ fontSize: "clamp(120px, 26vw, 380px)" }}
      >
        Lapse
      </p>
    </footer>
  );
}

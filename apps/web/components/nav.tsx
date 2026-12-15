"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LINKS } from "@/lib/census";
import { Mark } from "./ui";

const links = [
  { label: "How it works", href: "/#how" },
  { label: "Census", href: "/#census" },
  { label: "FAQ", href: "/#faq" },
  { label: "GitHub", href: LINKS.repo },
];

/**
 * The floating bar: a translucent pill that turns dark while it is over a
 * dark section, and drops the wordmark once the page has scrolled.
 */
export function Nav() {
  const [dark, setDark] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => {
      setScrolled(window.scrollY > 40);
      // The bar is dark when the element under its centre line is marked dark.
      const probeY = 48;
      const sections = document.querySelectorAll<HTMLElement>("[data-nav='dark']");
      let over = false;
      for (const section of sections) {
        const box = section.getBoundingClientRect();
        if (box.top <= probeY && box.bottom >= probeY) over = true;
      }
      setDark(over);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-50 px-4">
      <nav
        className="pointer-events-auto mx-auto flex h-[72px] max-w-[1120px] items-center justify-between rounded-full pl-5 pr-3 backdrop-blur-[16px] transition-colors sm:pl-8 sm:pr-6 duration-500"
        style={{
          background: dark ? "rgba(120,120,130,0.28)" : "rgba(255,255,255,0.72)",
          boxShadow: dark
            ? "inset 0 0 0 1px rgba(255,255,255,0.08)"
            : "inset 0 0 0 1px rgba(14,15,26,0.06)",
        }}
      >
        <Link href="/" className="flex items-center gap-2" aria-label="Lapse, home">
          <Mark className={dark ? "text-[#a59cff]" : "text-violet"} />
          <span
            className="overflow-hidden font-display text-[19px] font-semibold tracking-[-0.02em] transition-all duration-500"
            style={{
              maxWidth: scrolled ? 0 : 80,
              opacity: scrolled ? 0 : 1,
              color: dark ? "#fff" : "var(--violet)",
            }}
          >
            Lapse
          </span>
        </Link>

        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 md:flex">
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="rounded-md px-3 py-2 text-[13px] font-medium leading-[1.4] transition-colors"
              style={{ color: dark ? "rgba(255,255,255,0.7)" : "var(--muted)" }}
            >
              {link.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/app?network=testnet"
            className="btn btn-sm btn-ghost max-sm:!hidden"
            style={dark ? { background: "#0e0f1a", color: "#fff" } : { background: "#fff" }}
          >
            Testnet demo
          </Link>
          <Link
            href="/app"
            className="btn btn-sm btn-primary"
            style={
              dark
                ? { background: "linear-gradient(#b9b1ff 0%, #a59cff 100%)", color: "#0e0f1a", boxShadow: "none" }
                : undefined
            }
          >
            Check an address
          </Link>
        </div>
      </nav>
    </header>
  );
}

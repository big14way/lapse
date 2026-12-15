import { FileText } from "lucide-react";
import { CENSUS, LINKS, n } from "@/lib/census";
import { Reveal } from "./ui";

const c = CENSUS;

const stats = [
  { value: n(c.accounts), label: `accounts granted an allowance in ${c.days} days` },
  { value: n(c.openAllowances), label: "allowances open right now, read one by one" },
  { value: c.usdcReachText, label: "USDC within a spender's reach" },
  { value: c.heldByUpgradeableShare, label: "held by contracts that can replace their code" },
];

/** Where the reference quotes customers, Lapse states the two things a reader should hold against its own numbers. */
const notes = [
  {
    pill: "One large application",
    text: `${n(c.largestOwners)} of the ${n(c.owners)} owners approved the same contract. Read every total here as one large application and a long tail of ${c.otherSpenders} other spenders.`,
    title: "Who holds them",
  },
  {
    pill: "No theft known",
    text: "No theft through an allowance is known on Stellar. Lapse is for seeing what you have agreed to and closing what you no longer want.",
    title: "What this does not show",
  },
];

export function Proof() {
  return (
    <section id="census" className="bg-canvas px-6 py-28">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-16">
        <Reveal className="mx-auto flex max-w-[720px] flex-col items-center gap-4 text-center">
          <p className="t-eyebrow !normal-case !tracking-normal">006 — CENSUS</p>
          <h2 className="t-title">Counted on Mainnet, not estimated.</h2>
        </Reveal>

        <Reveal className="grid grid-cols-2 gap-x-6 gap-y-10 px-6 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-1.5">
              <p className="font-display text-[clamp(38px,4.4vw,56px)] font-normal leading-none tracking-[-0.03em]">
                {stat.value}
              </p>
              <p className="max-w-[240px] text-[14px] leading-[1.5] text-muted">{stat.label}</p>
            </div>
          ))}
        </Reveal>

        <div className="grid gap-6 lg:grid-cols-2">
          {notes.map((note, i) => (
            <Reveal key={note.title} delay={i * 0.08} className="flex flex-col gap-5 rounded-3xl bg-white p-9">
              <span className="pill w-fit bg-lime px-2.5 py-1 text-[12px] text-ink">{note.pill}</span>
              <p className="font-display text-[24px] font-normal leading-[1.35] tracking-[-0.01em]">
                {note.text}
              </p>
              <a
                href={LINKS.census}
                target="_blank"
                rel="noreferrer"
                className="mt-auto flex items-center gap-3.5 pt-6"
              >
                <span className="grid size-[52px] place-items-center rounded-full bg-ink text-white">
                  <FileText size={20} strokeWidth={1.6} />
                </span>
                <span className="flex flex-col">
                  <span className="text-[15px] font-medium leading-[1.4]">{note.title}</span>
                  <span className="text-[13px] leading-[1.4] text-muted">CENSUS.md, {c.dateText}</span>
                </span>
              </a>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

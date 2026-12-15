import { CENSUS, LINKS, n } from "@/lib/census";
import { Photo } from "./photo";
import { Reveal } from "./ui";

const c = CENSUS;

const rows = [
  {
    slot: "notes-contract",
    alt: "Blue network cables fanning out of a switch",
    kind: "Contract",
    where: "README",
    title: "Why closing many allowances needs a contract",
    href: LINKS.whyContract,
  },
  {
    slot: "notes-limits",
    alt: "Hands over printed pages on a table, one holding a pen",
    kind: "Limits",
    where: "README",
    title: "How many fit in one call: the 16 KB event limit",
    href: LINKS.howMany,
  },
  {
    slot: "notes-reader",
    alt: "A desk, a chair and a dark monitor in a dim room",
    kind: "Reader",
    where: "README",
    title: "Finding allowances without an indexer",
    href: LINKS.noIndexer,
  },
];

/** The reference's journal. Lapse has no blog; these are the write-ups in the repository. */
export function Notes() {
  return (
    <section className="bg-white px-6 py-28">
      <div className="mx-auto flex max-w-[1152px] flex-col gap-12">
        <Reveal className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
          <div className="flex max-w-[640px] flex-col gap-4">
            <p className="t-eyebrow !normal-case !tracking-normal">007 — NOTES</p>
            <h2 className="t-title">How it works, written down.</h2>
            <p className="t-lead">The measurements and design choices behind Lapse, in the repository.</p>
          </div>
          <a href={LINKS.readme} target="_blank" rel="noreferrer" className="btn btn-secondary w-fit">
            All notes
          </a>
        </Reveal>

        <div className="flex flex-col gap-10 lg:flex-row">
          <Reveal className="lg:w-[629px]">
            <a href={LINKS.census} target="_blank" rel="noreferrer" className="group flex flex-col gap-5">
              <div className="relative h-[320px] overflow-hidden rounded-[20px] p-[18px] sm:h-[420px]">
                <Photo
                  slot="notes-census"
                  alt="A desk lamp lit in a dark office, the city behind it"
                  grayscale
                  className="transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                />
                <span className="relative rounded-full bg-lime px-3 py-[5px] font-mono text-[12px] leading-[1.4] text-ink">
                  Census
                </span>
              </div>
              <p className="flex gap-2 font-mono text-[12px] leading-[1.4] text-muted">
                <span>{c.dateText}</span>
                <span>·</span>
                <span>CENSUS.md</span>
              </p>
              <h3 className="font-display text-[30px] font-semibold leading-[1.15] tracking-[-0.02em]">
                A census of token allowances on Stellar Mainnet
              </h3>
              <p className="t-body max-w-[560px]">
                {n(c.approvals)} approvals over {c.days} days, each open allowance checked against ledger
                state, with the command that reproduces every figure.
              </p>
            </a>
          </Reveal>

          <Reveal delay={0.08} className="flex flex-1 flex-col border-t border-line">
            {rows.map((row) => (
              <a
                key={row.title}
                href={row.href}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center gap-5 border-b border-line py-6"
              >
                <div className="relative h-[104px] w-[128px] shrink-0 overflow-hidden rounded-xl">
                  <Photo
                    slot={row.slot}
                    alt={row.alt}
                    grayscale
                    className="transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <p className="flex gap-2 font-mono text-[12px] leading-[1.4] text-muted">
                    <span className="text-violet">{row.kind}</span>
                    <span>·</span>
                    <span>{row.where}</span>
                  </p>
                  <h3 className="font-display text-[18px] font-semibold leading-[1.35] tracking-[-0.01em] transition-colors group-hover:text-violet">
                    {row.title}
                  </h3>
                </div>
              </a>
            ))}
          </Reveal>
        </div>
      </div>
    </section>
  );
}

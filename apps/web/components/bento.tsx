import { ArrowUpRight, CircleCheck, Terminal } from "lucide-react";
import { CENSUS, LINKS, n } from "@/lib/census";
import { Photo } from "./photo";
import { Chip, Reveal } from "./ui";

/** Seven tiles in a four-column grid: what Lapse is made of, each with something to check. */
export function Bento() {
  return (
    <section className="bg-white px-6 py-28">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12">
        <Reveal className="flex max-w-[720px] flex-col gap-4">
          <p className="t-eyebrow !normal-case !tracking-normal">005 — UNDER THE HOOD</p>
          <h2 className="t-title !font-medium">Small pieces you can read in an afternoon.</h2>
        </Reveal>

        <Reveal className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4 lg:[grid-auto-rows:260px]">
          <div className="flex min-h-[420px] flex-col rounded-3xl bg-violet p-8 text-white md:col-span-2 lg:row-span-2">
            <div className="flex flex-col gap-4">
              <p className="t-mono font-medium uppercase text-lime">Batch-revoke contract</p>
              <p className="font-display text-[clamp(28px,3vw,40px)] font-medium leading-[1.1] tracking-[-0.03em]">
                One call. One signature.
                <br />
                Up to 50 allowances closed.
              </p>
            </div>
            <div className="mt-auto flex items-end gap-6">
              <p className="max-w-[450px] flex-1 text-[15px] leading-[1.5] text-white/75">
                A Soroban contract with no storage, no admin and no upgrade function. It asks for your
                authorization once and sets each allowance to zero.
              </p>
              <a
                href={LINKS.batchContract}
                target="_blank"
                rel="noreferrer"
                aria-label="The batch-revoke contract on Stellar Expert"
                className="grid size-14 shrink-0 place-items-center rounded-full bg-lime text-ink transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:rotate-45"
              >
                <ArrowUpRight size={22} />
              </a>
            </div>
          </div>

          <div className="relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-3xl bg-line p-4">
            <Photo slot="bento-rpc" alt="Server racks with their cabling, seen from the front" grayscale />
            <Chip className="relative w-fit">No indexer · public RPC</Chip>
          </div>

          <div className="flex min-h-[260px] flex-col rounded-3xl bg-ink p-6 text-white">
            <p className="flex items-center gap-2 text-[14px] font-medium leading-[1.2]">
              <Terminal size={16} className="text-lime" />
              Command line
            </p>
            <p className="mt-auto font-display text-[22px] font-medium leading-[1.15] tracking-[-0.02em]">
              The same reader, in your terminal.
            </p>
            <p className="mt-[18px] rounded-[14px] bg-night-3 px-3.5 py-3 font-mono text-[12px] leading-[1.4] text-white/80">
              lapse allowances G… --network mainnet
            </p>
          </div>

          <div className="flex min-h-[260px] flex-col rounded-3xl bg-canvas p-6">
            <span className="pill w-fit bg-lime px-2.5 py-1 text-[12px] text-ink">0.0186 XLM fee</span>
            <div className="mt-auto flex flex-col gap-1.5">
              <p className="font-display text-[72px] font-normal leading-none tracking-[-0.04em]">50</p>
              <p className="text-[14px] leading-[1.4] text-muted">
                allowances closed in one Testnet transaction
              </p>
            </div>
          </div>

          <div className="relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-3xl bg-line p-4">
            <Photo slot="bento-events" alt="A stack of loose printed pages, seen from the side" grayscale />
            <Chip className="relative w-fit">{n(CENSUS.approvals)} approvals read</Chip>
          </div>

          <div className="flex min-h-[260px] flex-col items-start justify-center gap-6 rounded-3xl bg-canvas p-7 sm:flex-row sm:items-center md:col-span-2">
            <div className="flex flex-1 flex-col gap-2.5">
              <p className="t-mono font-medium uppercase text-violet">All or nothing</p>
              <p className="t-h3 !leading-[1.12]">If one fails, none are closed.</p>
            </div>
            <div className="flex w-full max-w-[257px] flex-col gap-2.5">
              <div className="card-shadow flex flex-col gap-2.5 rounded-2xl bg-white p-4">
                <p className="text-[14px] font-medium leading-[1.2]">revoke · 50 items</p>
                <span className="pill w-fit bg-lime px-2.5 py-1 text-[12px] text-ink">50 of 50 closed</span>
              </div>
              <a
                href={LINKS.close50}
                target="_blank"
                rel="noreferrer"
                className="card-shadow flex w-fit items-center gap-2 rounded-full bg-white py-2.5 pl-3.5 pr-4 text-[13px] leading-[1.2]"
              >
                <CircleCheck size={16} className="text-good" />
                Testnet · deb00e40…a771
              </a>
            </div>
          </div>

          <div className="relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-3xl bg-line p-4 md:col-span-2">
            <Photo slot="bento-tests" alt="A caliper with inch and millimetre scales" grayscale />
            <Chip className="relative w-fit">MIT licence · tests run in CI on every push</Chip>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

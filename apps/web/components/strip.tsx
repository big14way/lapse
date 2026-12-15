import { Box, CircleDollarSign, Coins, Gem, Hexagon, Layers, Orbit, Triangle } from "lucide-react";
import { CENSUS } from "@/lib/census";
import { Reveal } from "./ui";

const icons = [CircleDollarSign, Orbit, Layers, Hexagon, Triangle, Coins, Gem, Box];

/** Where the reference lists its customers, Lapse lists what the census found: the tokens people have open allowances on. */
export function TokenStrip() {
  return (
    <section className="px-6 pb-14 pt-12">
      <Reveal className="mx-auto flex max-w-[1152px] flex-col items-center gap-7">
        <p className="text-center text-[13px] font-medium leading-[1.4] text-faint">
          Tokens with open allowances on Mainnet in the census week
        </p>
        <div className="flex flex-wrap items-center justify-center gap-x-12 gap-y-4 opacity-55">
          {CENSUS.tokenLabels.map((label, i) => {
            const Icon = icons[i % icons.length]!;
            return (
              <span key={label} className="flex items-center gap-2">
                <Icon size={20} strokeWidth={1.8} />
                <span className="font-display text-[18px] font-semibold leading-[1.35] tracking-[-0.01em]">
                  {label}
                </span>
              </span>
            );
          })}
        </div>
      </Reveal>
    </section>
  );
}

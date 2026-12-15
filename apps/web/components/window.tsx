import {
  Database,
  Fingerprint,
  LayoutGrid,
  Lock,
  MoreHorizontal,
  Settings,
  ShieldCheck,
  Waypoints,
} from "lucide-react";
import type { ReactNode } from "react";
import { Mark } from "./ui";

/** The app's chrome, shared by the picture of it in the hero and the app itself. */
export function WindowFrame({
  url,
  children,
  className = "",
}: {
  url: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`overflow-hidden rounded-t-[14px] bg-white ${className}`}
      style={{
        boxShadow:
          "rgba(68,51,230,0.12) 0 50px 140px -30px, rgba(14,15,26,0.22) 0 24px 48px -24px",
      }}
    >
      <div className="flex h-10 items-center gap-2 bg-canvas px-3.5">
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <div className="flex flex-1 items-center justify-center gap-1.5 text-faint">
          <Lock size={11} strokeWidth={2} />
          <span className="t-mono">{url}</span>
        </div>
        <span className="w-[42px]" />
      </div>
      {children}
    </div>
  );
}

const railIcons = [LayoutGrid, ShieldCheck, Database, Fingerprint, Waypoints];

/** The dark column of icons on the left of the app. The second one is the page being shown. */
export function Rail() {
  return (
    <div className="hidden w-16 shrink-0 flex-col items-center gap-2 rounded-[20px] bg-ink py-3 md:flex">
      <div className="grid size-10 place-items-center rounded-xl bg-[#1c1e2c] text-[#a59cff]">
        <Mark size={20} />
      </div>
      <span className="h-2" />
      {railIcons.map((Icon, i) => (
        <div
          key={i}
          className={`grid size-10 place-items-center rounded-xl ${
            i === 1 ? "bg-lime text-ink" : "text-white/55"
          }`}
        >
          <Icon size={18} strokeWidth={1.8} />
        </div>
      ))}
      <span className="flex-1" />
      <div className="grid size-10 place-items-center rounded-xl text-white/55">
        <Settings size={18} strokeWidth={1.8} />
      </div>
    </div>
  );
}

/** One of the three figures across the top: a label, a large value, a lime note and a small drawing. */
export function Kpi({
  icon,
  label,
  value,
  note,
  sub,
  children,
  tone = "lime",
}: {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  note?: ReactNode;
  sub?: string;
  children?: ReactNode;
  tone?: "lime" | "plain";
}) {
  return (
    <div className="flex min-h-[174px] flex-1 flex-col gap-3 rounded-[20px] bg-canvas px-[18px] pb-[18px] pt-4 transition-[transform,background-color,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:bg-white hover:shadow-[0_1px_2px_rgba(14,15,26,0.06),0_18px_36px_-14px_rgba(14,15,26,0.22)]">
      <div className="flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-full bg-white text-ink">{icon}</span>
        <span className="flex-1 text-[13px] leading-[1.3] text-ink">{label}</span>
        <MoreHorizontal size={16} className="text-faint" />
      </div>
      <div className="flex items-end gap-2">
        <span className="font-display text-[44px] font-normal leading-none tracking-[-0.03em] text-ink">
          {value}
        </span>
        <span className="flex flex-col gap-1 pb-1">
          {note ? (
            <span className={`pill w-fit ${tone === "lime" ? "bg-lime text-ink" : "bg-white text-muted"}`}>
              {note}
            </span>
          ) : null}
          {sub ? <span className="text-[12px] leading-[1.3] text-faint">{sub}</span> : null}
        </span>
      </div>
      <div className="mt-auto h-[38px]">{children}</div>
    </div>
  );
}

/** Thin rounded bars; the last `faint` of them drawn light. */
export function Bars({
  values,
  faint = 0,
  titles,
  log = false,
}: {
  values: number[];
  faint?: number;
  titles?: string[];
  /** Draw heights on a logarithmic scale, for series that span several orders of magnitude. */
  log?: boolean;
}) {
  const scaled = log ? values.map((value) => Math.log10(value + 1)) : values;
  const max = Math.max(...scaled, 1e-9);
  return (
    <div className="flex h-full items-end gap-[7px]">
      {scaled.map((value, i) => (
        <span
          key={i}
          title={titles?.[i]}
          className="w-[7px] rounded-full"
          style={{
            height: `${Math.round(Math.max(12, (100 * value) / max))}%`,
            background: i >= values.length - faint ? "#c9cdd8" : "var(--ink)",
          }}
        />
      ))}
    </div>
  );
}

/** A row of capsules, `filled` of them dark and the rest outlined. */
export function Segments({ total, filled }: { total: number; filled: number }) {
  return (
    <div className="flex h-full items-stretch gap-1.5 py-0.5">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className="w-[21px] rounded-[11px]"
          style={
            i < filled
              ? { background: "var(--ink)" }
              : { boxShadow: "inset 0 0 0 1.5px #c9cdd8", background: "transparent" }
          }
        />
      ))}
    </div>
  );
}

/** Turns a series of 0…1 values into an SVG path across a box, top being 1. */
function pathOf(values: number[], width: number, height: number, pad = 4): { line: string; points: [number, number][] } {
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((v, i): [number, number] => [i * step, pad + (1 - v) * (height - 2 * pad)]);
  const line = points
    .map(([x, y], i) => {
      if (i === 0) return `M${x.toFixed(1)},${y.toFixed(1)}`;
      const [px, py] = points[i - 1]!;
      const mx = (px + x) / 2;
      return `C${mx.toFixed(1)},${py.toFixed(1)} ${mx.toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return { line, points };
}

/** A single dark line with one lime marker on it. */
export function Curve({ values, marker = 0 }: { values: number[]; marker?: number }) {
  const { line, points } = pathOf(values, 260, 38, 5);
  const [mx, my] = points[Math.min(marker, points.length - 1)] ?? [0, 0];
  return (
    <svg viewBox="0 0 260 38" className="size-full" preserveAspectRatio="none" aria-hidden>
      <path d={line} fill="none" stroke="var(--ink)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      <circle cx={mx} cy={my} r="4" fill="var(--lime)" stroke="var(--ink)" strokeWidth="1.4" />
    </svg>
  );
}

/** The lime line over a soft fill, for the dark card. */
export function Area({ values, marker }: { values: number[]; marker?: number }) {
  const { line, points } = pathOf(values, 225, 90, 8);
  const markerIndex = marker ?? points.length - 2;
  const [mx, my] = points[Math.max(0, Math.min(markerIndex, points.length - 1))] ?? [0, 0];
  return (
    <svg viewBox="0 0 225 90" className="size-full" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="area-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--lime)" stopOpacity="0.34" />
          <stop offset="1" stopColor="var(--lime)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[22, 45, 68].map((y) => (
        <line key={y} x1="0" x2="225" y1={y} y2={y} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
      ))}
      <path d={`${line} L225,90 L0,90 Z`} fill="url(#area-fill)" />
      <path d={line} fill="none" stroke="var(--lime)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <circle cx={mx} cy={my} r="4" fill="var(--ink)" stroke="var(--lime)" strokeWidth="1.6" />
    </svg>
  );
}

export type Tone = "bad" | "warn" | "good" | "neutral";
const dotColor: Record<Tone, string> = {
  bad: "var(--red)",
  warn: "var(--amber)",
  good: "var(--green)",
  neutral: "#c9cdd8",
};

/** A white row inside a grey panel: a severity dot, a sentence, a mono detail and a tag. */
export function ListRow({
  tone,
  title,
  detail,
  tag,
  tagTone = "plain",
}: {
  tone: Tone;
  title: ReactNode;
  detail?: ReactNode;
  tag?: ReactNode;
  tagTone?: "plain" | "violet" | "lime";
}) {
  const tagClass =
    tagTone === "violet"
      ? "bg-violet-soft text-violet"
      : tagTone === "lime"
        ? "bg-lime text-ink"
        : "bg-canvas text-muted";
  return (
    <div className="flex min-h-11 items-center gap-3 rounded-[14px] bg-white px-3.5 py-3 transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1 hover:shadow-[0_1px_2px_rgba(14,15,26,0.06),0_12px_24px_-12px_rgba(14,15,26,0.18)]">
      <span className="size-2 shrink-0 rounded-full" style={{ background: dotColor[tone] }} />
      <span className="min-w-0 flex-1 truncate text-[14px] leading-[1.3] text-ink">{title}</span>
      {detail ? <span className="hidden shrink-0 font-mono text-[12px] text-faint sm:block">{detail}</span> : null}
      {tag ? <span className={`pill ${tagClass}`}>{tag}</span> : null}
    </div>
  );
}

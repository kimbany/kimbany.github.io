import { HelpCircle } from "lucide-react";
import { GLOSSARY } from "@/lib/glossary";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/primitives";

export function TermTip({ term }: { term: string }) {
  const t = GLOSSARY[term];
  if (!t) return null;
  return (
    <span className="group relative inline-flex">
      <HelpCircle className="h-3.5 w-3.5 text-muted" aria-label={`${t.name} 설명`} tabIndex={0} />
      <span className="pointer-events-none absolute left-1/2 top-5 z-30 hidden w-64 -translate-x-1/2 rounded-md border border-line bg-card p-2.5 text-left text-[12px] font-normal leading-relaxed text-fg shadow-lg group-focus-within:block group-hover:block">
        <b>{t.name}</b>
        <br />
        {t.easy}
        <br />
        <span className="text-muted">정의: {t.formula}</span>
      </span>
    </span>
  );
}

export interface KpiProps {
  label: string;
  term?: string;
  value: string;
  compareValue?: string;
  change?: { text: string; tone: "good" | "bad" | "neutral" } | null;
  source?: string;
  note?: string;
  spark?: (number | null)[];
  href?: string;
}

function Spark({ data }: { data: (number | null)[] }) {
  const xs = data.map((v, i) => ({ v, i })).filter((d): d is { v: number; i: number } => d.v !== null);
  if (xs.length < 2) return null;
  const max = Math.max(...xs.map((d) => d.v));
  const min = Math.min(...xs.map((d) => d.v));
  const pts = xs.map((d) => `${(d.i / (data.length - 1)) * 100},${28 - ((d.v - min) / (max - min || 1)) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" className="h-7 w-full" preserveAspectRatio="none" aria-hidden>
      <polyline points={pts} fill="none" stroke="var(--color-primary)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Kpi(p: KpiProps) {
  const body = (
    <div className="flex h-full flex-col gap-1 p-3.5">
      <div className="flex items-center gap-1 text-[12px] text-muted">
        {p.label}
        {p.term ? <TermTip term={p.term} /> : null}
      </div>
      <div className="num text-[20px] font-bold leading-tight">{p.value}</div>
      <div className="flex min-h-[18px] flex-wrap items-center gap-1.5 text-[12px]">
        {p.change ? (
          <span className={cn("num font-medium", p.change.tone === "good" && "text-good", p.change.tone === "bad" && "text-bad", p.change.tone === "neutral" && "text-muted")}>
            {p.change.text}
          </span>
        ) : null}
        {p.compareValue ? <span className="num text-muted">비교 {p.compareValue}</span> : null}
      </div>
      {p.spark ? <Spark data={p.spark} /> : null}
      <div className="mt-auto flex flex-wrap items-center gap-1 pt-1">
        {p.source ? <Badge>{p.source}</Badge> : null}
        {p.note ? <span className="text-[11px] text-muted">{p.note}</span> : null}
      </div>
    </div>
  );
  return (
    <div className="rounded-[10px] border border-line bg-card transition-colors hover:border-primary/40">
      {p.href ? <a href={p.href}>{body}</a> : body}
    </div>
  );
}

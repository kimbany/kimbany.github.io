"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setFilters } from "@/app/actions/filters";
import { COMPARE_LABEL, type CompareKey, PRESET_LABEL, type PresetKey } from "@/lib/data/period";
import { Input, Select } from "@/components/ui/primitives";
import { rangeLabel } from "@/lib/format";

interface Props {
  brands: { id: string; name: string; color: string }[];
  brand: string;
  preset: PresetKey;
  compare: CompareKey;
  range: { start: string; end: string };
  compareRange: { start: string; end: string } | null;
}

export function FilterBar(p: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [custom, setCustom] = useState(p.range);
  const apply = (patch: Partial<{ brand: string; preset: PresetKey; compare: CompareKey; custom: { start: string; end: string } }>) =>
    start(async () => {
      await setFilters({ brand: p.brand, preset: p.preset, compare: p.compare, custom: p.preset === "custom" ? custom : undefined, ...patch });
      router.refresh();
    });

  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="filter-bar">
      <div className="flex overflow-hidden rounded-md border border-line" role="group" aria-label="브랜드">
        {[{ id: "all", name: "전체 브랜드", color: "" }, ...p.brands].map((b) => (
          <button
            key={b.id}
            onClick={() => apply({ brand: b.id })}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] ${p.brand === b.id ? "bg-fg text-bg font-semibold" : "bg-card hover:bg-subtle"}`}
          >
            {b.color ? <span className="h-2 w-2 rounded-full" style={{ background: b.color }} /> : null}
            {b.name}
          </button>
        ))}
      </div>
      <Select aria-label="기간" value={p.preset} onChange={(e) => apply({ preset: e.target.value as PresetKey })} className="h-8 text-[12px]">
        {Object.entries(PRESET_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </Select>
      {p.preset === "custom" && (
        <div className="flex items-center gap-1">
          <Input type="date" aria-label="시작일" value={custom.start} onChange={(e) => setCustom({ ...custom, start: e.target.value })} className="h-8 w-[140px] text-[12px]" />
          <span className="text-muted">~</span>
          <Input type="date" aria-label="종료일" value={custom.end} onChange={(e) => setCustom({ ...custom, end: e.target.value })} className="h-8 w-[140px] text-[12px]" />
          <button className="h-8 rounded-md border border-line px-2 text-[12px]" onClick={() => apply({ preset: "custom", custom })}>
            적용
          </button>
        </div>
      )}
      <Select aria-label="비교 기준" value={p.compare} onChange={(e) => apply({ compare: e.target.value as CompareKey })} className="h-8 text-[12px]">
        {Object.entries(COMPARE_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            비교: {v}
          </option>
        ))}
      </Select>
      <span className="text-[12px] text-muted">
        {rangeLabel(p.range.start, p.range.end)}
        {p.compareRange ? ` vs ${rangeLabel(p.compareRange.start, p.compareRange.end)}` : ""}
        {pending ? " · 불러오는 중…" : ""}
      </span>
    </div>
  );
}

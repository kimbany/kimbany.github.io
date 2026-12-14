"use client";
import { useMemo, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface TrendPoint {
  date: string;
  [k: string]: number | string | null;
}
export interface SeriesDef {
  key: string;
  label: string;
  color: string;
  kind?: "line" | "bar";
}
export interface Marker {
  date: string;
  label: string;
}

const won = (v: number) => (Math.abs(v) >= 10000 ? `${(v / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 0 })}만` : v.toLocaleString("ko-KR"));

function bucket(data: TrendPoint[], unit: "day" | "week" | "month", keys: string[]) {
  if (unit === "day") return data;
  const map = new Map<string, TrendPoint>();
  for (const p of data) {
    const d = new Date(`${p.date}T00:00:00Z`);
    let k = p.date.slice(0, 7);
    if (unit === "week") {
      const monday = new Date(d);
      monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
      k = monday.toISOString().slice(0, 10);
    }
    const cur = map.get(k) ?? { date: k, ...Object.fromEntries(keys.map((x) => [x, 0])) };
    for (const x of keys) {
      const v = p[x];
      // 하루라도 값이 없으면 그 주/월 합계를 만들지 않는다 (불완전한 합계 방지)
      cur[x] = v === null || cur[x] === null ? null : Number(cur[x]) + Number(v);
    }
    map.set(k, cur);
  }
  return [...map.values()];
}

export function TrendChart({ data, series, markers = [], height = 300 }: { data: TrendPoint[]; series: SeriesDef[]; markers?: Marker[]; height?: number }) {
  const [on, setOn] = useState<string[]>(series.slice(0, 2).map((s) => s.key));
  const [unit, setUnit] = useState<"day" | "week" | "month">("day");
  const rows = useMemo(() => bucket(data, unit, series.map((s) => s.key)), [data, unit, series]);
  const hasAny = data.some((d) => series.some((s) => d[s.key] !== null && d[s.key] !== undefined));
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {series.map((s) => (
          <button
            key={s.key}
            onClick={() => setOn(on.includes(s.key) ? on.filter((k) => k !== s.key) : [...on, s.key])}
            className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[12px] ${on.includes(s.key) ? "border-fg/30 bg-subtle" : "border-line text-muted"}`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            {s.label}
          </button>
        ))}
        <div className="ml-auto flex overflow-hidden rounded border border-line text-[12px]">
          {(["day", "week", "month"] as const).map((u) => (
            <button key={u} onClick={() => setUnit(u)} className={`px-2 py-0.5 ${unit === u ? "bg-fg text-bg" : ""}`}>
              {u === "day" ? "일별" : u === "week" ? "주별" : "월별"}
            </button>
          ))}
        </div>
      </div>
      {hasAny ? (
        <ResponsiveContainer width="100%" height={height}>
          <ComposedChart data={rows} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--color-line)" vertical={false} />
            <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11, fill: "var(--color-muted)" }} />
            <YAxis tickFormatter={won} tick={{ fontSize: 11, fill: "var(--color-muted)" }} width={48} />
            <Tooltip
              formatter={(v) => (typeof v === "number" ? `${v.toLocaleString("ko-KR")}원` : "데이터 없음")}
              contentStyle={{ fontSize: 12, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-card)" }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {unit === "day" &&
              markers.map((m) => (
                <ReferenceLine key={m.date + m.label} x={m.date} stroke="#D97706" strokeDasharray="3 3" label={{ value: m.label, position: "insideTopLeft", fontSize: 10, fill: "#D97706" }} />
              ))}
            {series
              .filter((s) => on.includes(s.key))
              .map((s) =>
                s.kind === "bar" ? (
                  <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} opacity={0.6} />
                ) : (
                  <Line key={s.key} dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
                ),
              )}
          </ComposedChart>
        </ResponsiveContainer>
      ) : (
        <p className="py-16 text-center text-[13px] text-muted">이 기간의 일별 데이터가 없어요.</p>
      )}
      <p className="mt-1 text-[11px] text-muted">일별로 실제 관측된 값만 그립니다. 기간 합계만 있는 데이터는 일별로 나눠 그리지 않아요. 점선은 이벤트 · 광고 변경일.</p>
    </div>
  );
}

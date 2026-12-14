/** 기간 요약 → KPI 카드 표시값 (순수 함수) */
import { type Calc, Decimal, changeRate } from "@/lib/calc/decimal";
import { percent, pp, times, won } from "@/lib/format";
import { GLOSSARY } from "@/lib/glossary";

export type Fmt = "won" | "pct" | "times" | "count";
export const fmtValue = (v: Decimal | null, f: Fmt) =>
  v === null ? "데이터 없음" : f === "won" ? won(v) : f === "pct" ? percent(v, 2) : f === "times" ? times(v) : v.toNumber().toLocaleString("ko-KR", { maximumFractionDigits: 2 });

export const calcVal = (c: Calc): Decimal | null => (c.ok ? c.value : null);

/**
 * 증감 표시. 비율 지표는 %p(퍼센트포인트), 금액 · 건수는 %.
 * 색: 좋아지는 방향이면 초록. 광고비처럼 방향만으로 좋고 나쁨을 말할 수 없는 지표는 회색(neutral).
 */
export function changeOf(cur: Decimal | null, prev: Decimal | null, f: Fmt, term?: string) {
  if (cur === null || prev === null) return null;
  const better = term ? GLOSSARY[term]?.higherIsBetter : undefined;
  if (f === "pct") {
    const d = cur.minus(prev);
    const tone = better === undefined || d.isZero() ? "neutral" : d.gt(0) === better ? "good" : "bad";
    return { text: pp(d), tone } as const;
  }
  const r = changeRate(cur, prev);
  if (!r.ok) return { text: "비교 불가", tone: "neutral" } as const;
  const tone = better === undefined || r.value.isZero() ? "neutral" : r.value.gt(0) === better ? "good" : "bad";
  return { text: `${percent(r.value, 1, true)} (${f === "won" ? won(cur.minus(prev), { sign: true }) : cur.minus(prev).toNumber().toLocaleString("ko-KR", { maximumFractionDigits: 2 })})`, tone } as const;
}

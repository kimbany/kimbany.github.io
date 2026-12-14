/** 한국어 숫자 표기 — 세 자리 쉼표, 원 단위, % 와 %p 구분. 계산 불가는 사유 문구로. */
import { CALC_FAIL_LABEL, type Calc, Decimal } from "@/lib/calc/decimal";

type N = Decimal | number | string | { toString(): string } | null | undefined;
const toNum = (v: N): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = v instanceof Decimal ? v.toNumber() : Number(typeof v === "object" ? v.toString() : v);
  return Number.isFinite(n) ? n : null;
};

export function won(v: N, opts: { unit?: "won" | "manwon"; sign?: boolean } = {}): string {
  const n = toNum(v);
  if (n === null) return "-";
  const sign = opts.sign && n > 0 ? "+" : "";
  if (opts.unit === "manwon") {
    return `${sign}${(n / 10000).toLocaleString("ko-KR", { maximumFractionDigits: 1 })}만원`;
  }
  return `${sign}${Math.round(n).toLocaleString("ko-KR")}원`;
}

export function num(v: N, dp = 0): string {
  const n = toNum(v);
  if (n === null) return "-";
  return n.toLocaleString("ko-KR", { maximumFractionDigits: dp, minimumFractionDigits: 0 });
}

export function percent(v: N, dp = 1, sign = false): string {
  const n = toNum(v);
  if (n === null) return "-";
  const s = sign && n > 0 ? "+" : "";
  return `${s}${n.toLocaleString("ko-KR", { maximumFractionDigits: dp, minimumFractionDigits: dp })}%`;
}

/** 퍼센트포인트 (비율끼리의 차이) */
export function pp(v: N, dp = 2): string {
  const n = toNum(v);
  if (n === null) return "-";
  const s = n > 0 ? "+" : "";
  return `${s}${n.toLocaleString("ko-KR", { maximumFractionDigits: dp, minimumFractionDigits: dp })}%p`;
}

export function times(v: N, dp = 2): string {
  const n = toNum(v);
  return n === null ? "-" : `${n.toLocaleString("ko-KR", { maximumFractionDigits: dp, minimumFractionDigits: dp })}배`;
}

/** Calc 결과 포맷. 실패면 "계산 불가" / "손익분기 불가능" */
export function fmtCalc(c: Calc, f: (v: Decimal) => string): string {
  return c.ok ? f(c.value) : CALC_FAIL_LABEL[c.reason];
}

/** 2026-12-07 → 12/7(월) */
export function shortDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  const w = "일월화수목금토"[d.getUTCDay()];
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${w})`;
}

export function rangeLabel(start: string, end: string): string {
  return start === end ? shortDate(start) : `${shortDate(start)} ~ ${shortDate(end)}`;
}

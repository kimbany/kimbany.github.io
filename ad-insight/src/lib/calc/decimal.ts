/**
 * 금액 · 비율 계산은 모두 Decimal 로 한다 (부동소수점 오차 방지).
 * 분모가 0 이거나 음수여서 의미 없는 값은 숫자 대신 "왜 계산할 수 없는지"를 돌려준다.
 * 화면에는 Infinity · NaN 이 절대 나가지 않는다.
 */
import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type Num = Decimal | number | string | { toString(): string };

/** DB(Prisma) 의 Decimal 객체도 문자열로 바꿔 받는다 */
export const D = (v: Num | { toString(): string } | null | undefined): Decimal =>
  v instanceof Decimal ? v : new Decimal(v === null || v === undefined ? 0 : typeof v === "object" ? v.toString() : v);

export type CalcFailReason =
  /** 분모가 0 (예: 광고비 0원일 때 ROAS) */
  | "divide_by_zero"
  /** 구조상 이익이 남을 수 없음 (예: 공헌이익률 ≤ 0 이면 손익분기 ROAS 없음) */
  | "no_break_even"
  /** 입력 데이터가 없음 (예: 원가 미등록) */
  | "missing";

export type Calc = { ok: true; value: Decimal } | { ok: false; reason: CalcFailReason };

export const ok = (value: Decimal): Calc => ({ ok: true, value });
export const fail = (reason: CalcFailReason): Calc => ({ ok: false, reason });

export const CALC_FAIL_LABEL: Record<CalcFailReason, string> = {
  divide_by_zero: "계산 불가",
  no_break_even: "손익분기 불가능",
  missing: "데이터 없음",
};

/** a / b. b 가 0 이면 계산 불가 */
export function div(a: Num, b: Num): Calc {
  const den = D(b);
  if (den.isZero()) return fail("divide_by_zero");
  return ok(D(a).div(den));
}

/** a / b × 100 */
export function pct(a: Num, b: Num): Calc {
  const r = div(a, b);
  return r.ok ? ok(r.value.times(100)) : r;
}

/** 증감률 (current - previous) / previous × 100. previous ≤ 0 이면 계산 불가 */
export function changeRate(current: Num, previous: Num): Calc {
  const p = D(previous);
  if (p.lte(0)) return fail("divide_by_zero");
  return ok(D(current).minus(p).div(p).times(100));
}

/** 퍼센트포인트 차이 (비율 - 비율) */
export function pointDiff(current: Calc, previous: Calc): Calc {
  if (!current.ok) return current;
  if (!previous.ok) return previous;
  return ok(current.value.minus(previous.value));
}

export function sum(values: Num[]): Decimal {
  return values.reduce<Decimal>((acc, v) => acc.plus(D(v)), new Decimal(0));
}

/** 테스트 · 화면용: 소수 n 자리 반올림 숫자 (계산 불가면 null) */
export function toFixedNumber(c: Calc, dp = 2): number | null {
  return c.ok ? c.value.toDecimalPlaces(dp).toNumber() : null;
}

/** 기간 계산 (Asia/Seoul 기준 날짜 문자열 YYYY-MM-DD) — 순수 함수 */

export interface DateRange {
  start: string;
  end: string;
}

export type PresetKey = "today" | "yesterday" | "7d" | "14d" | "30d" | "thisMonth" | "lastMonth" | "custom";
export type CompareKey = "previous" | "prevWeekSameDay" | "prevMonthSamePeriod" | "prevYearSamePeriod" | "none";

export const PRESET_LABEL: Record<PresetKey, string> = {
  today: "오늘",
  yesterday: "어제",
  "7d": "최근 7일",
  "14d": "최근 14일",
  "30d": "최근 30일",
  thisMonth: "이번 달",
  lastMonth: "지난달",
  custom: "사용자 지정",
};

export const COMPARE_LABEL: Record<CompareKey, string> = {
  previous: "직전 동일 기간",
  prevWeekSameDay: "전주 동일 요일",
  prevMonthSamePeriod: "전월 동일 기간",
  prevYearSamePeriod: "전년 동일 기간",
  none: "비교 안 함",
};

/** 한국 시간 기준 오늘 날짜 */
export function seoulToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(r: DateRange): number {
  return Math.round((Date.parse(`${r.end}T00:00:00Z`) - Date.parse(`${r.start}T00:00:00Z`)) / 86400000) + 1;
}

export function eachDay(r: DateRange): string[] {
  const out: string[] = [];
  for (let d = r.start; d <= r.end; d = addDays(d, 1)) out.push(d);
  return out;
}

function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
}

/** 프리셋 → 기간. "최근 N일" 은 오늘을 뺀 어제까지 (오늘 데이터는 아직 확정 전) */
export function resolvePreset(preset: PresetKey, today: string, custom?: DateRange): DateRange {
  const y = addDays(today, -1);
  switch (preset) {
    case "today":
      return { start: today, end: today };
    case "yesterday":
      return { start: y, end: y };
    case "7d":
      return { start: addDays(y, -6), end: y };
    case "14d":
      return { start: addDays(y, -13), end: y };
    case "30d":
      return { start: addDays(y, -29), end: y };
    case "thisMonth":
      return { start: `${today.slice(0, 8)}01`, end: today };
    case "lastMonth": {
      const first = addMonths(`${today.slice(0, 8)}01`, -1);
      return { start: first, end: addDays(`${today.slice(0, 8)}01`, -1) };
    }
    case "custom":
      return custom ?? { start: addDays(y, -6), end: y };
  }
}

export function compareRange(r: DateRange, key: CompareKey): DateRange | null {
  const n = daysBetween(r);
  switch (key) {
    case "previous":
      return { start: addDays(r.start, -n), end: addDays(r.start, -1) };
    case "prevWeekSameDay":
      return { start: addDays(r.start, -7), end: addDays(r.end, -7) };
    case "prevMonthSamePeriod":
      return { start: addMonths(r.start, -1), end: addMonths(r.end, -1) };
    case "prevYearSamePeriod":
      return { start: addMonths(r.start, -12), end: addMonths(r.end, -12) };
    case "none":
      return null;
  }
}

/**
 * 기간 집계(일평균) 조각들로 요청 기간을 "정확히" 덮을 수 있는지 찾는다.
 * 예: 12/7~9 일평균 + 12/10~13 일평균 → 12/7~13 합계 = 평균×일수 의 합 (쪼개기 없이 정확)
 */
export function tileRange<T extends DateRange>(range: DateRange, pieces: T[]): T[] | null {
  const sorted = [...pieces].filter((p) => p.start >= range.start && p.end <= range.end).sort((a, b) => a.start.localeCompare(b.start));
  const out: T[] = [];
  let cursor = range.start;
  for (const p of sorted) {
    if (p.start !== cursor) continue;
    out.push(p);
    cursor = addDays(p.end, 1);
    if (cursor > range.end) return out;
  }
  return null;
}

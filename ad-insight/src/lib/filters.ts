import "server-only";
import { cookies } from "next/headers";
import { type CompareKey, type DateRange, type PresetKey, compareRange, resolvePreset, seoulToday } from "@/lib/data/period";

export const FILTER_COOKIE = "adi_filters";

export interface Filters {
  brand: string; // "all" 또는 brand id
  preset: PresetKey;
  compare: CompareKey;
  custom?: DateRange;
}

export const DEFAULT_FILTERS: Filters = { brand: "all", preset: "7d", compare: "previous" };

export async function getFilters(): Promise<Filters & { range: DateRange; compareRange: DateRange | null; today: string }> {
  const jar = await cookies();
  let f = DEFAULT_FILTERS;
  try {
    const raw = jar.get(FILTER_COOKIE)?.value;
    if (raw) f = { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
  } catch {
    f = DEFAULT_FILTERS;
  }
  const today = process.env.APP_TODAY ?? seoulToday();
  const range = resolvePreset(f.preset, today, f.custom);
  return { ...f, range, compareRange: compareRange(range, f.compare), today };
}

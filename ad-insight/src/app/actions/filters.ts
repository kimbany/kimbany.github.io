"use server";
import { cookies } from "next/headers";
import { z } from "zod";
import { FILTER_COOKIE } from "@/lib/filters";

const schema = z.object({
  brand: z.string().max(64),
  preset: z.enum(["today", "yesterday", "7d", "14d", "30d", "thisMonth", "lastMonth", "custom"]),
  compare: z.enum(["previous", "prevWeekSameDay", "prevMonthSamePeriod", "prevYearSamePeriod", "none"]),
  custom: z
    .object({ start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
    .refine((r) => r.start <= r.end, "시작일이 종료일보다 늦어요")
    .optional(),
});

export async function setFilters(input: unknown) {
  const f = schema.parse(input);
  const jar = await cookies();
  jar.set(FILTER_COOKIE, JSON.stringify(f), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
}

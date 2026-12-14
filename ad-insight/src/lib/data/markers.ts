import "server-only";
import { prisma } from "@/lib/db/client";
import type { DateRange } from "./period";

/** 그래프 위에 표시할 이벤트 · 광고 변경 · 품절 */
export async function getMarkers(brandIds: string[], range: DateRange) {
  const [changes, promos] = await Promise.all([
    prisma.campaignChange.findMany({ where: { brandId: { in: brandIds }, effectiveDate: { gte: new Date(range.start), lte: new Date(range.end) } } }),
    prisma.promotion.findMany({ where: { brandId: { in: brandIds }, startDate: { lte: new Date(range.end) } } }),
  ]);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const m = changes.filter((c) => c.changeType !== "EVENT_START").map((c) => ({ date: iso(c.effectiveDate), label: c.description.slice(0, 12) }));
  for (const p of promos) {
    const s = iso(p.startDate);
    if (s >= range.start && s <= range.end) m.push({ date: s, label: `${p.name} 시작` });
    if (p.endDate) {
      const e = iso(p.endDate);
      if (e >= range.start && e <= range.end) m.push({ date: e, label: `${p.name} 종료` });
    }
  }
  return m;
}

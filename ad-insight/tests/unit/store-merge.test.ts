import { beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");
vi.stubEnv("APP_MODE", "live");

describe("스토어 숫자: 출처를 숫자마다 고른다", () => {
  let summary: Awaited<ReturnType<typeof import("@/lib/data/summary").getPeriodSummary>>;
  beforeAll(async () => {
    const { prisma } = await import("@/lib/db/client");
    const { bootstrap } = await import("@/lib/db/bootstrap");
    const { getPeriodSummary } = await import("@/lib/data/summary");
    await bootstrap(prisma, { demo: false, adminEmail: "a@example.com", adminPassword: "pw-123456789" });
    for (const d of ["2026-12-01", "2026-12-02"]) {
      const statDate = new Date(`${d}T00:00:00Z`);
      await prisma.storeDailyStat.create({ data: { brandId: "gyultamin", statDate, grossSales: "10000", netSales: "10000", paymentCount: 2, source: "API" } });
      // 올린 파일: 방문수 · 주문수만, 매출은 다른 값(무시돼야 함)
      await prisma.storeDailyStat.create({ data: { brandId: "gyultamin", statDate, grossSales: "99999", visits: 50, orderCount: 1, source: "UPLOAD" } });
    }
    summary = await getPeriodSummary(["gyultamin"], { start: "2026-12-01", end: "2026-12-02" });
  });

  it("매출은 API 를, API 에 없는 방문수 · 주문수는 올린 파일을 쓴다", () => {
    expect(summary.store.grossSales.value?.toString()).toBe("20000");
    expect(summary.store.visits.value?.toString()).toBe("100");
    expect(summary.store.orderCount.value?.toString()).toBe("2");
  });

  it("구매전환율 = 결제건수 ÷ 방문수", () => {
    const c = summary.derived.conversionRate;
    expect(c.ok && c.value.toString()).toBe("4");
  });

  it("빠진 날짜를 알려 준다 (방문수가 없는 날)", async () => {
    const { getPeriodSummary } = await import("@/lib/data/summary");
    const { prisma } = await import("@/lib/db/client");
    // 12/3: 매출(API)은 있지만 방문수 파일은 아직 없음 (오늘 같은 날)
    await prisma.storeDailyStat.create({ data: { brandId: "gyultamin", statDate: new Date("2026-12-03T00:00:00Z"), grossSales: "5000", source: "API" } });
    const s = await getPeriodSummary(["gyultamin"], { start: "2026-12-01", end: "2026-12-03" });
    expect(s.store.visits.value).toBeNull();
    expect(s.storeMissingDays.visits).toEqual(["2026-12-03"]);
  });
});

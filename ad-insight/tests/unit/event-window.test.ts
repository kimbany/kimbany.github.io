import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");

describe("행사 비교 기간", () => {
  it("진행 중인 행사는 어제까지만 비교하고, 시작 전이면 알려 준다", async () => {
    const { effectiveWindow } = await import("@/lib/data/event-facts");
    const w = { preStart: "2026-12-07", preEnd: "2026-12-13", postStart: "2026-12-14", postEnd: "2026-12-25" };
    const e = effectiveWindow(w, "2026-12-18");
    expect(e.window.postEnd).toBe("2026-12-17");
    expect(e.clipped).toBe(true);
    expect(e.notStarted).toBe(false);
    expect(effectiveWindow({ ...w, postStart: "2026-12-20" }, "2026-12-18").notStarted).toBe(true);
    expect(effectiveWindow({ ...w, postEnd: "2026-12-16" }, "2026-12-18").clipped).toBe(false);
  });

  it("비교가 안 되면 매출이 빠진 날짜를 알려 준다", async () => {
    vi.stubEnv("APP_MODE", "live");
    vi.stubEnv("APP_TODAY", "2026-12-18");
    const { prisma } = await import("@/lib/db/client");
    const { bootstrap } = await import("@/lib/db/bootstrap");
    await bootstrap(prisma, { demo: false, adminEmail: "a@example.com", adminPassword: "pw-123456789" });
    for (const d of ["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"])
      await prisma.storeDailyStat.create({ data: { brandId: "gyultamin", statDate: new Date(`${d}T00:00:00Z`), grossSales: "1000", netSales: "1000", source: "API" } });
    const { eventDataGaps } = await import("@/lib/data/event-facts");
    const g = await eventDataGaps("gyultamin", { preStart: "2026-12-10", preEnd: "2026-12-13", postStart: "2026-12-14", postEnd: "2026-12-25" });
    expect(g.pre).toEqual(["2026-12-12", "2026-12-13"]);
    expect(g.post).toEqual([]);
  });
});

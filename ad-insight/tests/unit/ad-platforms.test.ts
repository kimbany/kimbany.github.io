import { beforeAll, describe, expect, it, vi } from "vitest";
import { D } from "@/lib/calc/decimal";
import { brandAdTotal, expectedPlatforms } from "@/lib/data/ad-platforms";

vi.stubEnv("DB_BACKEND", "memory");
vi.stubEnv("APP_MODE", "live");

const mv = (v: string | null) => ({ value: v === null ? null : D(v), source: v === null ? null : ("daily" as const) });

describe("브랜드가 하는 광고", () => {
  it("설정 전에는 예전처럼 검색광고 + GFA", () => {
    expect(expectedPlatforms({ naverAds: null, externalAds: null })).toEqual(["NAVER_SA", "NAVER_GFA"]);
  });
  it("몽프루이: 네이버 광고 없음 + 메타", () => {
    expect(expectedPlatforms({ naverAds: "", externalAds: "meta" })).toEqual(["META"]);
  });
  it("귤타민: 검색광고 + GFA, 외부 광고 없음", () => {
    expect(expectedPlatforms({ naverAds: "sa,gfa", externalAds: "" })).toEqual(["NAVER_SA", "NAVER_GFA"]);
  });

  it("하는 광고가 하나라도 비면 합계를 내지 않는다", () => {
    const r = brandAdTotal({ NAVER_SA: mv("100"), NAVER_GFA: mv(null), META: mv(null) }, ["NAVER_SA", "NAVER_GFA"]);
    expect(r.value.value).toBeNull();
    expect(r.missing).toEqual(["NAVER_GFA"]);
  });
  it("안 한다고 한 광고라도 숫자가 있으면 더한다", () => {
    const r = brandAdTotal({ NAVER_SA: mv("100"), NAVER_GFA: mv(null), META: mv("50") }, ["NAVER_SA"]);
    expect(r.value.value?.toString()).toBe("150");
  });
  it("광고를 아무것도 안 하면 0원", () => {
    expect(brandAdTotal({ NAVER_SA: mv(null), NAVER_GFA: mv(null), META: mv(null) }, []).value.value?.toString()).toBe("0");
  });
});

describe("기간 요약에 메타 광고비", () => {
  beforeAll(async () => {
    const { prisma } = await import("@/lib/db/client");
    const { bootstrap } = await import("@/lib/db/bootstrap");
    await bootstrap(prisma, { demo: false, adminEmail: "a@example.com", adminPassword: "pw-123456789" });
    await prisma.brand.update({ where: { id: "monfruit" }, data: { naverAds: "", externalAds: "meta" } });
    const acc = await prisma.adAccount.create({ data: { brandId: "monfruit", platform: "META", name: "메타", externalId: "act_1" } });
    for (const d of ["2026-12-01", "2026-12-02"]) {
      const statDate = new Date(`${d}T00:00:00Z`);
      await prisma.storeDailyStat.create({ data: { brandId: "monfruit", statDate, grossSales: "100000", netSales: "100000", paymentCount: 2, source: "API" } });
      await prisma.adDailyStat.create({
        data: { platform: "META", adAccountId: acc.id, brandId: "monfruit", statDate, level: "campaign", entityId: "c1", entityName: "전환", breakdown: "", breakdownValue: "", impressions: 1000n, clicks: 30n, spend: "20000", conversions: "1", conversionRevenue: "60000", source: "API" },
      });
    }
  });

  it("몽프루이(메타만): 광고비 합계 = 메타 광고비", async () => {
    const { getPeriodSummary } = await import("@/lib/data/summary");
    const s = await getPeriodSummary(["monfruit"], { start: "2026-12-01", end: "2026-12-02" });
    expect(s.meta.spend.value?.toString()).toBe("40000");
    expect(s.derived.totalAdSpend.value?.toString()).toBe("40000");
    expect(s.derived.adMissing).toEqual([]);
    expect(s.derived.metaRoas.ok && s.derived.metaRoas.value.toString()).toBe("300");
    expect(s.derived.adCostRatio.ok && s.derived.adCostRatio.value.toString()).toBe("20");
  });

  it("메타를 한다고 했는데 숫자가 없으면 '메타 광고' 가 빠졌다고 알려 준다", async () => {
    const { getPeriodSummary } = await import("@/lib/data/summary");
    const s = await getPeriodSummary(["monfruit"], { start: "2026-12-05", end: "2026-12-06" });
    expect(s.derived.totalAdSpend.value).toBeNull();
  });
});

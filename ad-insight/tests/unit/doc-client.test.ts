import Decimal from "decimal.js";
import { beforeEach, describe, expect, it } from "vitest";
import { DocClient } from "@/lib/db/doc-client";
import { FirestoreStore, firestore } from "@/lib/db/firestore-store";
import { MemoryStore, type Store } from "@/lib/db/store";

// FIRESTORE_EMULATOR_HOST 가 있으면 같은 시험을 Firestore 에뮬레이터에서도 돌린다
const BACKENDS: [string, () => Promise<Store>][] = [["메모리", async () => new MemoryStore()]];
if (process.env.FIRESTORE_EMULATOR_HOST) {
  BACKENDS.push([
    "Firestore 에뮬레이터",
    async () => {
      const host = process.env.FIRESTORE_EMULATOR_HOST;
      await fetch(`http://${host}/emulator/v1/projects/${process.env.FIREBASE_PROJECT_ID}/databases/(default)/documents`, { method: "DELETE" });
      firestore();
      return new FirestoreStore();
    },
  ]);
}

describe.each(BACKENDS)("%s", (_name, makeStore) => {
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: any;
let store: Store;

beforeEach(async () => {
  store = await makeStore();
  db = new DocClient(store);
  await db.organization.create({ data: { id: "org1", name: "우리 회사" } });
  await db.brand.create({ data: { id: "b1", organizationId: "org1", name: "귤타민", sortOrder: 2 } });
  await db.brand.create({ data: { id: "b2", organizationId: "org1", name: "몽프루이", sortOrder: 1 } });
});

describe("문서 저장 계층 (Prisma 호환)", () => {
  it("기본값 · Decimal 반올림 · 날짜만 · BigInt · Json", async () => {
    const s = await db.storeDailyStat.create({ data: { brandId: "b1", statDate: new Date("2026-12-07T15:30:00Z"), grossSales: "1234.567", source: "UPLOAD" } });
    expect(s.id).toMatch(/^c[a-z0-9]+$/);
    expect(s.grossSales).toBeInstanceOf(Decimal);
    expect(s.grossSales.toString()).toBe("1234.57");
    expect(s.statDate.toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(s.freshness).toBe("FRESH");
    expect(s.collectedAt).toBeInstanceOf(Date);
    const a = await db.adAccount.create({ data: { brandId: "b1", platform: "NAVER_SA", name: "x", externalId: "e1" } });
    const st = await db.adDailyStat.create({
      data: { brandId: "b1", adAccountId: a.id, platform: "NAVER_SA", statDate: new Date("2026-12-07"), level: "campaign", entityId: "c1", entityName: "사과", impressions: 10n, clicks: BigInt(3), spend: "1100", source: "API" },
    });
    expect(st.impressions).toBe(10n);
    expect(st.conversions.toString()).toBe("0");
    const imp = await db.dataImport.create({ data: { brandId: "b1", reportType: "X", fileName: "f", fileHash: "h", errorRows: [{ rowNo: 2, message: "m" }], columnMapping: { a: "b" } } });
    expect(imp.errorRows).toEqual([{ rowNo: 2, message: "m" }]);
    expect(imp.status).toBe("ACTIVE");
  });

  it("필수 값이 없으면 오류", async () => {
    await expect(db.brand.create({ data: { id: "b3", name: "x" } })).rejects.toThrow(/organizationId/);
  });

  it("where: in · 크기 비교 · not null · OR · 정렬 · take", async () => {
    for (const [d, v] of [["2026-12-05", null], ["2026-12-06", "100"], ["2026-12-07", "300"], ["2026-12-08", "200"]] as const)
      await db.storeDailyStat.create({ data: { brandId: "b1", statDate: new Date(d), grossSales: v, source: "DEMO" } });
    const rows = await db.storeDailyStat.findMany({
      where: { brandId: { in: ["b1"] }, statDate: { gte: new Date("2026-12-06"), lte: new Date("2026-12-08") }, grossSales: { not: null } },
      orderBy: { grossSales: "desc" },
    });
    expect(rows.map((r: { grossSales: Decimal }) => r.grossSales.toString())).toEqual(["300", "200", "100"]);
    const big = await db.storeDailyStat.findMany({ where: { grossSales: { gt: 150 } } });
    expect(big).toHaveLength(2);
    const or = await db.storeDailyStat.findMany({ where: { OR: [{ grossSales: null }, { grossSales: { lt: 150 } }] }, orderBy: { statDate: "asc" }, take: 5 });
    expect(or).toHaveLength(2);
    expect(await db.storeDailyStat.findMany({ where: { brandId: { in: [] } } })).toEqual([]);
    expect(await db.storeDailyStat.count({ where: { brandId: "b1" } })).toBe(4);
  });

  it("복합 고유키 upsert · update · delete · deleteMany", async () => {
    const key = { brandId_statDate_source: { brandId: "b1", statDate: new Date("2026-12-07"), source: "UPLOAD" } };
    await db.storeDailyStat.upsert({ where: key, update: { grossSales: 2 }, create: { brandId: "b1", statDate: new Date("2026-12-07"), source: "UPLOAD", grossSales: 1 } });
    await db.storeDailyStat.upsert({ where: key, update: { grossSales: 2 }, create: { brandId: "b1", statDate: new Date("2026-12-07"), source: "UPLOAD", grossSales: 1 } });
    const all = await db.storeDailyStat.findMany({});
    expect(all).toHaveLength(1);
    expect(all[0].grossSales.toString()).toBe("2");
    const u = await db.storeDailyStat.update({ where: { id: all[0].id }, data: { paymentCount: { increment: 3 } } });
    expect(u.paymentCount).toBe(3);
    expect((await db.storeDailyStat.deleteMany({ where: { brandId: "b1" } })).count).toBe(1);
    await expect(db.brand.update({ where: { id: "zzz" }, data: { name: "x" } })).rejects.toThrow();
  });

  it("include · select · 관계 조건 · 중첩 include", async () => {
    const p = await db.product.create({ data: { brandId: "b1", name: "샤인머스켓", source: "MANUAL" } });
    const o = await db.productOption.create({ data: { productId: p.id, name: "2kg" } });
    await db.productCostHistory.create({ data: { optionId: o.id, validFrom: new Date("2026-12-01"), purchaseCost: "10000" } });
    await db.productCostHistory.create({ data: { optionId: o.id, validFrom: new Date("2026-12-10"), purchaseCost: "12000" } });
    const prods = await db.product.findMany({ where: { brandId: "b1" }, include: { brand: true, options: { include: { costs: { orderBy: { validFrom: "desc" } } } } } });
    expect(prods[0].brand.name).toBe("귤타민");
    expect(prods[0].options[0].costs.map((c: { purchaseCost: Decimal }) => c.purchaseCost.toString())).toEqual(["12000", "10000"]);
    expect(await db.productCostHistory.count({ where: { option: { product: { brandId: { in: ["b1"] } } } } })).toBe(2);
    expect(await db.productCostHistory.count({ where: { option: { product: { brandId: "b2" } } } })).toBe(0);
    const sel = await db.brand.findMany({ where: { organizationId: "org1" }, select: { id: true }, orderBy: { sortOrder: "asc" } });
    expect(sel).toEqual([{ id: "b2" }, { id: "b1" }]);
    const org = await db.organization.findUnique({ where: { id: "org1" }, include: { brands: { where: { name: "귤타민" } } } });
    expect(org.brands).toHaveLength(1);
  });

  it("aggregate · $transaction · 비교 후 바꾸기", async () => {
    await db.aiAnalysis.create({ data: { kind: "chat", cacheKey: "a", input: {}, output: {}, provider: "rule", inputTokens: 10, costUsd: "0.0015" } });
    await db.aiAnalysis.create({ data: { kind: "chat", cacheKey: "b", input: {}, output: {}, provider: "rule", inputTokens: 5 } });
    const agg = await db.aiAnalysis.aggregate({ where: { createdAt: { gte: new Date(0) } }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true });
    expect(agg._count).toBe(2);
    expect(agg._sum.inputTokens).toBe(15);
    expect(agg._sum.outputTokens).toBeNull();
    expect(agg._sum.costUsd.toString()).toBe("0.0015");
    const [x, y] = await db.$transaction([db.brand.count(), db.organization.count()]);
    expect([x, y]).toEqual([2, 1]);
    const j = await db.syncJob.create({ data: { kind: "SA_STATS", brandId: "b1", targetId: "t", dedupeKey: "k" } });
    const first = await db.syncJob.compareAndUpdate(j.id, (r: { status: string }) => r.status === "QUEUED", { status: "RUNNING" });
    const second = await db.syncJob.compareAndUpdate(j.id, (r: { status: string }) => r.status === "QUEUED", { status: "RUNNING" });
    expect([first, second]).toEqual([true, false]);
  });

  it("색인이 없으면 넓게 읽어도 결과는 같음", async () => {
    for (const d of ["2026-12-06", "2026-12-07"]) await db.storeDailyStat.create({ data: { brandId: "b1", statDate: new Date(d), grossSales: 1, source: "DEMO" } });
    if (store instanceof MemoryStore) store.requireIndexWhen = (_c, f) => f.some((x) => x.op !== "==");
    const rows = await db.storeDailyStat.findMany({ where: { brandId: "b1", statDate: { gte: new Date("2026-12-07") } } });
    expect(rows).toHaveLength(1);
  });

  it("중첩 생성 (보고서 + 검증 결과)", async () => {
    const r = await db.agencyReport.create({
      data: { brandId: "b1", title: "t", inputType: "TEXT", extractedText: "x", verifications: { create: { result: { a: 1 }, provider: "rule" } } },
      include: { verifications: true },
    });
    expect(r.verifications).toHaveLength(1);
    expect(r.verifications[0].reportId).toBe(r.id);
  });

  it("지원하지 않는 기능은 조용히 틀리지 않고 오류", async () => {
    await expect(db.brand.findMany({ distinct: ["name"] })).rejects.toThrow();
    expect(() => db.$queryRaw`SELECT 1`).toThrow();
    await expect(db.brand.findMany({ where: { nope: 1 } })).rejects.toThrow();
  });
});
});

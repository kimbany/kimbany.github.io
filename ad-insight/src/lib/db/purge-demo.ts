import "server-only";
import { prisma } from "./client";

/**
 * 실데이터 모드(APP_MODE=live)로 바꾼 뒤 한 번만: 데모(연습용) 데이터를 지운다.
 * - source=DEMO 인 행, 샘플 대행사 보고서, 데모 숫자로 만들어진 알림 · AI 분석 캐시만 지운다.
 * - API · 업로드 · 직접 입력 데이터는 건드리지 않는다.
 * - 끝나면 감사 기록(DEMO_PURGED)을 남겨 다시 실행하지 않는다.
 */
const SOURCE_MODELS = [
  "campaign", "adDailyStat", "searchTermDailyStat", "creativeDailyStat", "campaignChange", "productPriceHistory",
  "inventorySnapshot", "order", "refund", "settlement", "storeDailyStat", "periodStat", "trafficChannelDailyStat",
  "promotionDailyStat", "promotion", "competitorPriceHistory",
] as const;

type AnyDelegate = { deleteMany(a: unknown): Promise<{ count: number }>; findMany(a: unknown): Promise<{ id: string }[]> };

export async function purgeDemoOnce(): Promise<number | null> {
  if (process.env.APP_MODE !== "live") return null;
  if (await prisma.auditLog.findFirst({ where: { action: "DEMO_PURGED" } })) return null;
  const db = prisma as unknown as Record<string, AnyDelegate>;
  let removed = 0;
  for (const m of SOURCE_MODELS) removed += (await db[m].deleteMany({ where: { source: "DEMO" } })).count;

  // 데모 상품 (실제 API 로 다시 들어온 상품은 source 가 API 로 바뀌어 남는다)
  const demoProducts = await prisma.product.findMany({ where: { source: "DEMO" }, select: { id: true } });
  if (demoProducts.length) {
    const ids = demoProducts.map((p) => p.id);
    const options = await prisma.productOption.findMany({ where: { productId: { in: ids } }, select: { id: true } });
    if (options.length) removed += (await prisma.productCostHistory.deleteMany({ where: { optionId: { in: options.map((o) => o.id) } } })).count;
    removed += (await prisma.productOption.deleteMany({ where: { productId: { in: ids } } })).count;
    removed += (await prisma.product.deleteMany({ where: { id: { in: ids } } })).count;
  }

  // 샘플 대행사 보고서
  const samples = await prisma.agencyReport.findMany({ where: { isSample: true }, select: { id: true } });
  if (samples.length) {
    const ids = samples.map((r) => r.id);
    removed += (await prisma.agencyReportVerification.deleteMany({ where: { reportId: { in: ids } } })).count;
    removed += (await prisma.agencyReport.deleteMany({ where: { id: { in: ids } } })).count;
  }

  // 데모 숫자로 만들어진 알림 · AI 분석 캐시 (알림은 다음 점검 때 실제 숫자로 다시 만들어짐)
  removed += (await prisma.alert.deleteMany({})).count;
  removed += (await prisma.aiAnalysis.deleteMany({})).count;

  await prisma.auditLog.create({ data: { action: "DEMO_PURGED", detail: { removed } } });
  return removed;
}

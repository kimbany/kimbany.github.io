/**
 * 초기 데이터 · 데모 데이터 시드.
 * - 항상 upsert 만 한다. 기존 데이터를 지우거나 덮어쓰지 않는다 (운영 DB 보호).
 * - 데모 데이터는 source = DEMO 로 저장되어 실제 데이터와 구분된다.
 * - 보고서에 기간 합계 · 일평균만 있는 값은 PeriodStat 에 그대로 저장한다 (일별로 쪼개지 않음).
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { DEFAULT_ALERT_RULES } from "../src/lib/alerts/defaults";
import { DEFAULT_PRODUCT_GROUPS } from "../src/lib/products/grouping";
import {
  AD_CHANGE_LOG,
  DAILY_GROSS_SALES,
  HOLIDAY_EVENT,
  HOLIDAY_POST,
  HOLIDAY_PRE,
  PRODUCT_SALES,
  SAMPLE_AGENCY_TEXT,
  SA_CAMPAIGNS_1207_1213,
} from "../src/lib/demo/holiday";
import type { PeriodDailyAverage } from "../src/lib/calc/event";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const date = (s: string) => new Date(`${s}T00:00:00.000Z`);
const str = (v: unknown) => (v === undefined || v === null ? undefined : String(v));

async function main() {
  const org =
    (await prisma.organization.findFirst({ orderBy: { createdAt: "asc" } })) ??
    (await prisma.organization.create({ data: { name: "우리 회사" } }));

  // ── 브랜드 ──
  const brands = [
    { id: "monfruit", name: "몽프루이", nameEn: "Mon Fruit", color: "#E87530", positioning: "프리미엄 · 선물용 과일", sortOrder: 1 },
    { id: "gyultamin", name: "귤타민", nameEn: "Gyultamin", color: "#F59E0B", positioning: "가성비 · 판매량 중심", sortOrder: 2 },
  ];
  for (const b of brands) {
    await prisma.brand.upsert({
      where: { id: b.id },
      update: {},
      create: { ...b, organizationId: org.id, targetRoas: 333.33, targetMarginRate: 0.1 },
    });
  }

  // ── 최고 관리자 ──
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    const existing = await prisma.user.findUnique({ where: { email } });
    const user =
      existing ??
      (await prisma.user.create({
        data: { email, name: "관리자", passwordHash: await bcrypt.hash(password, 12) },
      }));
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: org.id, userId: user.id } },
      update: {},
      create: { organizationId: org.id, userId: user.id, role: "SUPER_ADMIN" },
    });
  } else {
    console.warn("ADMIN_EMAIL / ADMIN_PASSWORD 가 없어 관리자 계정을 만들지 않았습니다.");
  }

  // ── 데이터 출처 우선순위 (높을수록 우선) ──
  const sources = [
    { id: "API", name: "공식 API", kind: "API" as const, priority: 30, description: "네이버 공식 API 자동 수집" },
    { id: "UPLOAD", name: "보고서 업로드", kind: "UPLOAD" as const, priority: 20, description: "CSV/XLSX 업로드" },
    { id: "MANUAL", name: "직접 입력", kind: "MANUAL" as const, priority: 10, description: "사용자가 직접 입력" },
    { id: "DEMO", name: "데모 데이터", kind: "DEMO" as const, priority: 0, description: "체험용 데이터" },
  ];
  for (const s of sources) await prisma.dataSource.upsert({ where: { id: s.id }, update: {}, create: s });

  // ── 상품군 · 알림 규칙 기본값 ──
  for (const b of brands) {
    for (const g of DEFAULT_PRODUCT_GROUPS) {
      await prisma.productGroup.upsert({
        where: { brandId_name: { brandId: b.id, name: g.name } },
        update: {},
        create: { brandId: b.id, name: g.name, matchKeywords: g.keywords },
      });
    }
    for (const r of DEFAULT_ALERT_RULES) {
      await prisma.alertRule.upsert({
        where: { brandId_kind: { brandId: b.id, kind: r.kind } },
        update: {},
        create: { brandId: b.id, kind: r.kind, params: r.params },
      });
    }
  }

  // ── 데모: 귤타민 홀리데이 세일 ──
  const brandId = HOLIDAY_EVENT.brand;
  for (const d of DAILY_GROSS_SALES) {
    await prisma.storeDailyStat.upsert({
      where: { brandId_statDate_source: { brandId, statDate: date(d.date), source: "DEMO" } },
      update: {},
      create: { brandId, statDate: date(d.date), grossSales: d.value, source: "DEMO" },
    });
  }

  async function period(p: PeriodDailyAverage) {
    const rows: { scope: string; metrics: Record<string, string | undefined> }[] = [
      {
        scope: "STORE",
        metrics: {
          grossSales: str(p.grossSales),
          netSales: str(p.netSales),
          paymentCount: str(p.paymentCount),
          visits: str(p.visits),
          conversionRate: str(p.conversionRate),
          sellerDiscount: str(p.sellerDiscount),
        },
      },
      { scope: "SA", metrics: Object.fromEntries(Object.entries(p.sa ?? {}).map(([k, v]) => [k, str(v)])) },
      { scope: "GFA", metrics: Object.fromEntries(Object.entries(p.gfa ?? {}).map(([k, v]) => [k, str(v)])) },
    ];
    for (const r of rows) {
      const key = {
        brandId,
        periodStart: date(p.start),
        periodEnd: date(p.end),
        scope: r.scope,
        entityName: "",
        basis: "DAILY_AVG",
        source: "DEMO" as const,
      };
      await prisma.periodStat.upsert({
        where: { brandId_periodStart_periodEnd_scope_entityName_basis_source: key },
        update: {},
        create: { ...key, metrics: r.metrics, note: "귤타민 홀리데이 이벤트 실제 보고서 집계값" },
      });
    }
  }
  await period(HOLIDAY_PRE);
  await period(HOLIDAY_POST);

  for (const c of SA_CAMPAIGNS_1207_1213) {
    const key = {
      brandId,
      periodStart: date("2026-12-07"),
      periodEnd: date("2026-12-13"),
      scope: "SA_CAMPAIGN",
      entityName: c.name,
      basis: "TOTAL",
      source: "DEMO" as const,
    };
    await prisma.periodStat.upsert({
      where: { brandId_periodStart_periodEnd_scope_entityName_basis_source: key },
      update: {},
      create: { ...key, metrics: { spend: String(c.spend), roas: String(c.roas), status: c.status ?? "ON" } },
    });
  }

  for (const p of PRODUCT_SALES) {
    for (const [start, end, total] of [
      ["2026-12-07", "2026-12-09", p.preTotal],
      ["2026-12-10", "2026-12-13", p.postTotal],
    ] as const) {
      const key = {
        brandId,
        periodStart: date(start),
        periodEnd: date(end),
        scope: "PRODUCT_SALES",
        entityName: p.product,
        basis: "TOTAL",
        source: "DEMO" as const,
      };
      await prisma.periodStat.upsert({
        where: { brandId_periodStart_periodEnd_scope_entityName_basis_source: key },
        update: {},
        create: { ...key, metrics: { sales: String(total) } },
      });
    }
    const group = await prisma.productGroup.findFirst({ where: { brandId, name: p.product } });
    await prisma.product.upsert({
      where: { brandId_name: { brandId, name: p.product } },
      update: {},
      create: { brandId, name: p.product, groupId: group?.id, source: "DEMO" },
    });
  }

  const existingChanges = await prisma.campaignChange.count({ where: { brandId, source: "DEMO" } });
  if (existingChanges === 0) {
    for (const c of AD_CHANGE_LOG) {
      await prisma.campaignChange.create({
        data: {
          brandId,
          changeType: c.type,
          description: c.description,
          effectiveDate: date(c.date),
          source: "DEMO",
        },
      });
    }
  }

  await prisma.promotion.upsert({
    where: { brandId_name_startDate: { brandId, name: HOLIDAY_EVENT.name, startDate: date(HOLIDAY_EVENT.startDate) } },
    update: {},
    create: {
      brandId,
      name: HOLIDAY_EVENT.name,
      startDate: date(HOLIDAY_EVENT.startDate),
      source: "DEMO",
      memo: "데모 — 귤타민 홀리데이 이벤트 실제 보고서 집계값",
      comparison: {
        preStart: HOLIDAY_EVENT.pre.start,
        preEnd: HOLIDAY_EVENT.pre.end,
        postStart: HOLIDAY_EVENT.post.start,
        postEnd: HOLIDAY_EVENT.post.end,
        baselineStart: "2026-11-30",
        baselineEnd: "2026-12-06",
      },
    },
  });

  const sample = await prisma.agencyReport.findFirst({ where: { brandId, isSample: true } });
  if (!sample) {
    await prisma.agencyReport.create({
      data: {
        brandId,
        title: "[샘플] 12월 2주차 대행사 리포트",
        inputType: "TEXT",
        extractedText: SAMPLE_AGENCY_TEXT,
        periodStart: date("2026-12-10"),
        periodEnd: date("2026-12-13"),
        compareStart: date("2026-12-07"),
        compareEnd: date("2026-12-09"),
        isSample: true,
      },
    });
  }

  console.log("시드 완료 (upsert 만 수행)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

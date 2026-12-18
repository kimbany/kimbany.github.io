import "server-only";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/db/client";
import type { ParsedRow } from "./parse";
import type { ReportTypeDef } from "./report-types";

export const fileHash = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");

async function uploadAccount(brandId: string, platform: "NAVER_SA" | "NAVER_GFA") {
  const externalId = `upload:${brandId}:${platform}`;
  return prisma.adAccount.upsert({
    where: { platform_externalId: { platform, externalId } },
    update: {},
    create: { brandId, platform, externalId, name: platform === "NAVER_SA" ? "검색광고 (업로드)" : "GFA (업로드)", freshness: "FRESH" },
  });
}

/** 검증된 행 저장. 같은 날짜(· 캠페인)의 업로드 값은 새 파일 값으로 바뀐다 (API · 데모 값은 그대로 두고 우선순위로 고른다). */
export async function commitImport(p: {
  brandId: string;
  def: ReportTypeDef;
  fileName: string;
  hash: string;
  encoding: string;
  mapping: Record<string, string>;
  rows: ParsedRow[];
  errors: { rowNo: number; message: string }[];
  periodStart: string | null;
  periodEnd: string | null;
  userId: string;
}) {
  const imp = await prisma.dataImport.create({
    data: {
      brandId: p.brandId,
      reportType: p.def.key,
      fileName: p.fileName.slice(0, 200),
      fileHash: p.hash,
      encoding: p.encoding,
      rowCount: p.rows.length,
      errorRows: p.errors.slice(0, 200),
      columnMapping: p.mapping,
      periodStart: p.periodStart ? new Date(p.periodStart) : null,
      periodEnd: p.periodEnd ? new Date(p.periodEnd) : null,
      createdBy: p.userId,
    },
  });
  const now = new Date();
  if (p.def.key === "STORE_DAILY") {
    await prisma.$transaction(
      p.rows.map(({ values: v }) => {
        const net = v.grossSales !== undefined ? (Number(v.grossSales) - Number(v.refundAmount ?? 0)).toString() : undefined;
        const data = {
          grossSales: v.grossSales,
          refundAmount: v.refundAmount,
          netSales: v.refundAmount !== undefined ? net : undefined,
          paymentCount: v.paymentCount !== undefined ? Number(v.paymentCount) : undefined,
          orderCount: v.orderCount !== undefined ? Number(v.orderCount) : undefined,
          quantity: v.quantity !== undefined ? Number(v.quantity) : undefined,
          visits: v.visits !== undefined ? Number(v.visits) : undefined,
          sellerDiscount: v.sellerDiscount,
          importId: imp.id,
          collectedAt: now,
        };
        return prisma.storeDailyStat.upsert({
          where: { brandId_statDate_source: { brandId: p.brandId, statDate: new Date(v.date), source: "UPLOAD" } },
          update: data,
          create: { brandId: p.brandId, statDate: new Date(v.date), source: "UPLOAD", ...data },
        });
      }),
    );
  } else if (p.def.key === "STORE_CHANNEL") {
    // 방문 칸 이름에 '고객'이 있으면 고객 수 기준(방문고객수 · 결제고객수), 아니면 방문 횟수 기준
    const basis = /고객/.test(p.mapping.visits ?? "") ? "CUSTOMER" : "SESSION";
    await prisma.$transaction(
      p.rows.map(({ values: v }) => {
        const [start, end = start] = v.date.split("~");
        const path = (x?: string) => (x && x.trim() ? x.trim().slice(0, 100) : "-");
        const where = { brandId: p.brandId, periodStart: new Date(start), periodEnd: new Date(end), basis, path1: path(v.path1), path2: path(v.path2), path3: path(v.path3) };
        const data = {
          visits: Number(v.visits),
          payments: v.payments !== undefined ? Number(v.payments) : null,
          sales: v.sales ?? null,
          importId: imp.id,
          collectedAt: now,
        };
        return prisma.storeChannelStat.upsert({
          where: { brandId_periodStart_periodEnd_basis_path1_path2_path3: where },
          update: data,
          create: { ...where, ...data },
        });
      }),
    );
  } else {
    const platform = p.def.key === "SA_CAMPAIGN_DAILY" ? "NAVER_SA" : "NAVER_GFA";
    const acc = await uploadAccount(p.brandId, platform);
    await prisma.$transaction(
      p.rows.map(({ values: v }) => {
        const data = {
          entityName: v.campaign,
          impressions: BigInt(v.impressions ?? 0),
          clicks: BigInt(v.clicks ?? 0),
          spend: v.spend,
          conversions: v.conversions ?? "0",
          conversionRevenue: v.conversionRevenue ?? "0",
          attributionNote: platform === "NAVER_GFA" ? "GFA 보고서 기준 (조회 후 구매 포함 가능)" : "검색광고 보고서 기준",
          importId: imp.id,
          collectedAt: now,
        };
        const where = {
          platform,
          adAccountId: acc.id,
          statDate: new Date(v.date),
          level: "campaign",
          entityId: `name:${v.campaign}`,
          breakdown: "",
          breakdownValue: "",
        } as const;
        return prisma.adDailyStat.upsert({
          where: { platform_adAccountId_statDate_level_entityId_breakdown_breakdownValue: where },
          update: data,
          create: { ...where, brandId: p.brandId, source: "UPLOAD", ...data },
        });
      }),
    );
  }
  return imp;
}

/** 업로드 취소: 이 업로드로 들어간 행만 지운다 (다른 업로드 · API 값은 그대로) */
export async function cancelImport(id: string) {
  await prisma.$transaction([
    prisma.storeDailyStat.deleteMany({ where: { importId: id } }),
    prisma.adDailyStat.deleteMany({ where: { importId: id } }),
    prisma.storeChannelStat.deleteMany({ where: { importId: id } }),
    prisma.dataImport.update({ where: { id }, data: { status: "CANCELLED", cancelledAt: new Date() } }),
  ]);
}

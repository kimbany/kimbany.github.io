/**
 * 수집 작업 실행기 (worker 에서 사용). 모든 외부 호출은 읽기 전용.
 * - 작업 잡기: SELECT … FOR UPDATE SKIP LOCKED 로 여러 worker 가 같은 작업을 잡지 않게 한다.
 * - 실패: 재시도 가능한 오류(429 · 5xx · 네트워크)는 간격을 늘려 다시, 아니면 FAILED.
 */
import { compareAndUpdate, prisma } from "@/lib/db/client";
import { loadClient } from "@/lib/integrations/credentials";
import { toSafeOrder } from "@/lib/integrations/naver-commerce/safe-order";
import { aggregateCafe24Orders } from "@/lib/integrations/cafe24/client";
import { mapInsightRow } from "@/lib/integrations/meta-ads/client";
import { jobKindOf } from "./kinds";
import { STAT_FIELDS, mapStatRow } from "@/lib/integrations/naver-searchad/client";
import { addDays, eachDay, seoulToday } from "@/lib/data/period";
import { pseudonymize } from "@/lib/security/crypto";
import { redact } from "@/lib/security/sanitize";
import { nextRetryDelayMs, shouldRetry } from "./backoff";
import { aggregateOrders } from "./commerce-aggregate";

const iso = (d: Date) => d.toISOString().slice(0, 10);

async function log(jobId: string, level: "info" | "warn" | "error", message: string) {
  await prisma.syncLog.create({ data: { jobId, level, message: message.slice(0, 1000) } });
}

export async function claimJob(workerId: string) {
  // 대기 중인 작업 몇 개를 보고, 그중 하나를 '읽고 아직 대기 중이면 내 것으로' 바꾼다 (Firestore 트랜잭션)
  const candidates = await prisma.syncJob.findMany({ where: { status: "QUEUED", runAfter: { lte: new Date() } }, orderBy: { runAfter: "asc" }, take: 5 });
  for (const c of candidates) {
    const ok = await compareAndUpdate("syncJob", c.id, (r) => r.status === "QUEUED", { status: "RUNNING", lockedBy: workerId, lockedAt: new Date(), attempts: c.attempts + 1 });
    if (ok) return prisma.syncJob.findUnique({ where: { id: c.id } });
  }
  return null;
}

/**
 * "지금 수집" 버튼: 이 인증정보의 대기 작업(지난 기간 채우기 포함)을 바로 처리한다.
 * 시간 안에 못 끝낸 작업은 대기열에 남아 다음 매시 7분 수집에서 이어 받는다.
 * 작업 하나를 시작하려면 25초 이상 남아 있어야 한다 (요청이 중간에 끊기지 않게).
 */
export async function runNowFor(c: { id: string; brandId: string; kind: string }, budgetMs = 100_000) {
  const started = Date.now();
  const kind = jobKindOf(c.kind);
  if (!kind) return { ran: 0, left: 0 };
  await scheduleBackfill(c, kind);
  let ran = 0;
  while (Date.now() - started < budgetMs - 25_000) {
    const candidates = await prisma.syncJob.findMany({ where: { targetId: c.id, status: "QUEUED", runAfter: { lte: new Date() } }, orderBy: { runAfter: "asc" }, take: 5 });
    let job = null;
    for (const x of candidates) {
      if (await compareAndUpdate("syncJob", x.id, (r) => r.status === "QUEUED", { status: "RUNNING", lockedBy: `manual-${started}`, lockedAt: new Date(), attempts: x.attempts + 1 })) {
        job = await prisma.syncJob.findUnique({ where: { id: x.id } });
        break;
      }
    }
    if (!job) break;
    await runJob(job);
    ran++;
  }
  const left = (await prisma.syncJob.findMany({ where: { targetId: c.id, status: "QUEUED" } })).length;
  return { ran, left };
}

/** 오래 RUNNING 으로 멈춘 작업(worker 가 죽은 경우)을 다시 대기열로 */
export async function releaseStale(minutes = 30) {
  return prisma.syncJob.updateMany({ where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - minutes * 60_000) } }, data: { status: "QUEUED", lockedBy: null, lockedAt: null } });
}

async function runSaStats(job: { id: string; brandId: string; targetId: string; rangeStart: Date | null; rangeEnd: Date | null }) {
  const l = await loadClient(job.targetId);
  if (l.kind !== "SA") throw new Error("검색광고 인증정보가 아니에요");
  const today = seoulToday();
  const start = job.rangeStart ? iso(job.rangeStart) : addDays(today, -Number(process.env.SA_SYNC_DAYS ?? 3));
  const end = job.rangeEnd ? iso(job.rangeEnd) : addDays(today, -1);
  const account = await prisma.adAccount.upsert({
    where: { platform_externalId: { platform: "NAVER_SA", externalId: l.cred.publicId } },
    update: { credentialId: l.cred.id, freshness: "SYNCING" },
    create: { brandId: job.brandId, platform: "NAVER_SA", externalId: l.cred.publicId, name: `검색광고 ${l.cred.label}`, credentialId: l.cred.id, freshness: "SYNCING" },
  });
  const campaigns = await l.client.campaigns();
  await log(job.id, "info", `캠페인 ${campaigns.length}개`);
  const names = new Map(campaigns.map((c) => [c.nccCampaignId, c.name]));
  // 캠페인 종류(파워링크=WEB_SITE · 쇼핑검색=SHOPPING …)를 저장해 둔다 (대행사 글의 '파워링크 지출' 같은 말을 확인할 때 씀)
  for (const c of campaigns) {
    const data = { name: c.name, type: c.campaignTp ?? null, status: c.userLock ? "OFF" : "ON", collectedAt: new Date() };
    await prisma.campaign.upsert({
      where: { adAccountId_externalId: { adAccountId: account.id, externalId: c.nccCampaignId } },
      update: data,
      create: { adAccountId: account.id, externalId: c.nccCampaignId, source: "API", ...data },
    });
  }
  const ids = campaigns.map((c) => c.nccCampaignId);
  let rows = 0;
  for (const day of eachDay({ start, end })) {
    // 하루씩 요청 (ids 여러 개 + allDays — 문서에서 확인된 조합)
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      if (!chunk.length) continue;
      const res = await l.client.stats({ ids: chunk, fields: [...STAT_FIELDS], since: day, until: day, timeIncrement: "allDays" });
      for (const r of res.data ?? []) {
        const m = mapStatRow(r);
        const where = { platform: "NAVER_SA" as const, adAccountId: account.id, statDate: new Date(day), level: "campaign", entityId: m.entityId, breakdown: "", breakdownValue: "" };
        const freshness = day >= addDays(today, -2) ? ("PROVISIONAL" as const) : ("FRESH" as const);
        const data = { entityName: names.get(m.entityId) ?? m.entityId, impressions: m.impressions, clicks: m.clicks, spend: m.spend, conversions: m.conversions, conversionRevenue: m.conversionRevenue, freshness, collectedAt: new Date(), attributionNote: "검색광고 API /stats (salesAmt=VAT 포함)" };
        await prisma.adDailyStat.upsert({ where: { platform_adAccountId_statDate_level_entityId_breakdown_breakdownValue: where }, update: data, create: { ...where, brandId: job.brandId, source: "API", ...data } });
        rows++;
      }
    }
  }
  // 광고그룹 단위 (상품별 확인용: 쇼핑검색은 보통 광고그룹이 상품). 실패해도 캠페인 숫자는 저장했으니 작업은 성공으로 둔다
  let groupNote = "";
  try {
    const groups = new Map<string, { name: string; campaignId: string }>();
    for (const c of campaigns) for (const g of await l.client.adgroups(c.nccCampaignId)) groups.set(g.nccAdgroupId, { name: g.name, campaignId: g.nccCampaignId });
    const gids = [...groups.keys()];
    let gRows = 0;
    for (const day of eachDay({ start, end })) {
      for (let i = 0; i < gids.length; i += 50) {
        const res = await l.client.stats({ ids: gids.slice(i, i + 50), fields: [...STAT_FIELDS], since: day, until: day, timeIncrement: "allDays" });
        for (const r of res.data ?? []) {
          const m = mapStatRow(r);
          const g = groups.get(m.entityId);
          if (!g) continue;
          const where = { platform: "NAVER_SA" as const, adAccountId: account.id, statDate: new Date(day), level: "adgroup", entityId: m.entityId, breakdown: "", breakdownValue: "" };
          const data = {
            entityName: g.name,
            parentId: g.campaignId,
            parentName: names.get(g.campaignId) ?? null,
            impressions: m.impressions,
            clicks: m.clicks,
            spend: m.spend,
            conversions: m.conversions,
            conversionRevenue: m.conversionRevenue,
            freshness: day >= addDays(today, -2) ? ("PROVISIONAL" as const) : ("FRESH" as const),
            collectedAt: new Date(),
            attributionNote: "검색광고 API /stats 광고그룹 (salesAmt=VAT 포함)",
          };
          await prisma.adDailyStat.upsert({ where: { platform_adAccountId_statDate_level_entityId_breakdown_breakdownValue: where }, update: data, create: { ...where, brandId: job.brandId, source: "API", ...data } });
          gRows++;
        }
      }
    }
    groupNote = ` · 광고그룹 ${groups.size}개 ${gRows}줄`;
  } catch (e) {
    groupNote = ` · 광고그룹 숫자 실패: ${String((redact({ m: (e as Error).message }) as { m: string }).m).slice(0, 120)}`;
  }
  await prisma.adAccount.update({ where: { id: account.id }, data: { freshness: "FRESH", lastSyncedAt: new Date() } });
  await log(job.id, "info", `${start}~${end} 통계 ${rows}줄 저장${groupNote}`);
}

async function runCommerceOrders(job: { id: string; brandId: string; targetId: string; rangeStart: Date | null; rangeEnd: Date | null }) {
  const l = await loadClient(job.targetId);
  if (l.kind !== "COMMERCE") throw new Error("커머스 인증정보가 아니에요");
  const today = seoulToday();
  const start = job.rangeStart ? iso(job.rangeStart) : addDays(today, -3);
  const end = job.rangeEnd ? iso(job.rangeEnd) : today;
  const ids = new Set<string>();
  for (const day of eachDay({ start, end })) {
    let moreFrom: string | undefined = `${day}T00:00:00.000+09:00`;
    let moreSequence: string | undefined;
    const to = `${day}T23:59:59.999+09:00`;
    for (let page = 0; moreFrom && page < 50; page++) {
      const r = await l.client.lastChangedStatuses({ lastChangedFrom: moreFrom, lastChangedTo: to, moreSequence, limitCount: 300 });
      for (const s of r.data?.lastChangeStatuses ?? []) ids.add(s.productOrderId);
      moreFrom = r.data?.more?.moreFrom;
      moreSequence = r.data?.more?.moreSequence;
    }
  }
  const list = [...ids];
  const orders = [];
  for (let i = 0; i < list.length; i += 300) {
    const r = await l.client.queryProductOrders(list.slice(i, i + 300));
    for (const o of r.data ?? []) orders.push(toSafeOrder(o, (x) => pseudonymize(x)));
  }
  await log(job.id, "info", `변경된 상품주문 ${list.length}건 조회 (개인정보 제외)`);
  // 상품주문을 한 건씩 저장하고, 손댄 날짜는 저장된 전체 주문으로 합계를 다시 낸다.
  // (예전처럼 '최근 바뀐 주문'만으로 하루 합계를 덮어쓰면 실제보다 적게 나온다)
  const days = new Set<string>();
  for (const o of orders) {
    if (!o.productOrderId || !o.orderDate) continue;
    const day = new Date(new Date(o.orderDate).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
    days.add(day);
    const data = {
      brandId: job.brandId,
      orderDate: new Date(o.orderDate),
      orderDay: new Date(day),
      status: o.status,
      productName: o.productName,
      optionName: o.optionName,
      quantity: o.quantity,
      totalPayment: o.totalPaymentAmount,
      sellerDiscount: o.sellerDiscount,
      customerKey: o.customerKey,
      collectedAt: new Date(),
    };
    await prisma.commerceProductOrder.upsert({ where: { id: o.productOrderId }, update: data, create: { id: o.productOrderId, ...data } });
  }
  for (const day of [...days].sort()) {
    const rows = await prisma.commerceProductOrder.findMany({ where: { brandId: job.brandId, orderDay: new Date(day) } });
    await writeStoreDay(job.brandId, day, rows, today);
  }
  await log(job.id, "info", `${start}~${end} 주문 ${orders.length}건 저장, ${days.size}일 합계 다시 계산`);
}

/**
 * 메타 광고: 캠페인별 하루 성과. 메타 숫자는 28일까지 바뀔 수 있어(공식 문서) 매시간 최근 7일, 하루 한 번 최근 28일을 다시 받는다.
 * 광고 계정 시간대 기준 날짜. 원화 계정만 저장한다.
 */
async function runMetaStats(job: { id: string; brandId: string; targetId: string; rangeStart: Date | null; rangeEnd: Date | null }) {
  const l = await loadClient(job.targetId);
  if (l.kind !== "META") throw new Error("메타 인증정보가 아니에요");
  const today = seoulToday();
  const start = job.rangeStart ? iso(job.rangeStart) : addDays(today, -7);
  const end = job.rangeEnd ? iso(job.rangeEnd) : addDays(today, -1);
  const account = await prisma.adAccount.upsert({
    where: { platform_externalId: { platform: "META", externalId: l.client.accountId } },
    update: { credentialId: l.cred.id, freshness: "SYNCING" },
    create: { brandId: job.brandId, platform: "META", externalId: l.client.accountId, name: `메타 ${l.cred.label}`, credentialId: l.cred.id, freshness: "SYNCING" },
  });
  const rows = await l.client.dailyCampaignInsights(start, end);
  const types = new Set<string>();
  let n = 0;
  for (const r of rows) {
    const m = mapInsightRow(r);
    if (m.currency && m.currency !== "KRW") throw Object.assign(new Error(`원화(KRW)가 아닌 광고 계정이에요 (${m.currency})`), { retryable: false });
    if (m.purchaseType) types.add(m.purchaseType);
    const where = { platform: "META" as const, adAccountId: account.id, statDate: new Date(m.date), level: "campaign", entityId: m.entityId, breakdown: "", breakdownValue: "" };
    const freshness = m.date >= addDays(today, -7) ? ("PROVISIONAL" as const) : ("FRESH" as const);
    const data = {
      entityName: m.entityName,
      impressions: m.impressions,
      clicks: m.clicks,
      spend: m.spend,
      conversions: m.conversions,
      conversionRevenue: m.conversionRevenue,
      clickConversions: m.clickConversions,
      clickRevenue: m.clickRevenue,
      viewConversions: m.viewConversions,
      viewRevenue: m.viewRevenue,
      freshness,
      collectedAt: new Date(),
      attributionNote: `메타 보고서 기준 (광고 세트의 기여 설정 · 조회 후 구매 포함 가능, 구매=${m.purchaseType ?? "없음"}, 클릭=링크 클릭)`,
    };
    await prisma.adDailyStat.upsert({ where: { platform_adAccountId_statDate_level_entityId_breakdown_breakdownValue: where }, update: data, create: { ...where, brandId: job.brandId, source: "API", ...data } });
    n++;
  }
  // 광고 단위 (상품별 확인용). 실패해도 캠페인 숫자는 이미 저장했으니 작업은 성공으로 둔다
  let adNote = "";
  try {
    const adRows = await l.client.dailyAdInsights(start, end);
    for (const r of adRows) {
      const m = mapInsightRow(r);
      if (!r.ad_id) continue;
      const where = { platform: "META" as const, adAccountId: account.id, statDate: new Date(m.date), level: "ad", entityId: r.ad_id, breakdown: "", breakdownValue: "" };
      const data = {
        entityName: r.ad_name ?? "(광고 이름 없음)",
        parentName: r.campaign_name ?? null,
        impressions: m.impressions,
        clicks: m.clicks,
        spend: m.spend,
        conversions: m.conversions,
        conversionRevenue: m.conversionRevenue,
        clickConversions: m.clickConversions,
        clickRevenue: m.clickRevenue,
        viewConversions: m.viewConversions,
        viewRevenue: m.viewRevenue,
        freshness: m.date >= addDays(today, -7) ? ("PROVISIONAL" as const) : ("FRESH" as const),
        collectedAt: new Date(),
        attributionNote: `메타 광고 단위 (구매=${m.purchaseType ?? "없음"})`,
      };
      await prisma.adDailyStat.upsert({ where: { platform_adAccountId_statDate_level_entityId_breakdown_breakdownValue: where }, update: data, create: { ...where, brandId: job.brandId, source: "API", ...data } });
    }
    adNote = ` · 광고별 ${adRows.length}줄`;
  } catch (e) {
    adNote = ` · 광고별 숫자 실패: ${String((redact({ m: (e as Error).message }) as { m: string }).m).slice(0, 120)}`;
  }
  await prisma.adAccount.update({ where: { id: account.id }, data: { freshness: "FRESH", lastSyncedAt: new Date() } });
  await log(job.id, "info", `${start}~${end} 메타 캠페인 · 일별 ${n}줄 저장${adNote}${types.size ? ` (구매 기준: ${[...types].join(", ")})` : ""}`);
}

/**
 * 카페24 자사몰: 결제일 기준 주문을 받아 날짜별 합계만 저장한다 (주문 한 건 한 건 · 구매자 정보는 저장하지 않음).
 * 방문자 수는 카페24 애널리틱스(베타)에서 받는다. 받지 못해도 매출은 저장한다.
 */
async function runCafe24Orders(job: { id: string; brandId: string; targetId: string; rangeStart: Date | null; rangeEnd: Date | null }) {
  const l = await loadClient(job.targetId);
  if (l.kind !== "CAFE24") throw new Error("카페24 인증정보가 아니에요");
  const today = seoulToday();
  const start = job.rangeStart ? iso(job.rangeStart) : addDays(today, -3);
  const end = job.rangeEnd ? iso(job.rangeEnd) : today;
  const days = eachDay({ start, end });
  const orders = await l.client.paidOrders(start, end);
  const sums = aggregateCafe24Orders(orders, days);
  let visits = new Map<string, number>();
  let visitNote = "";
  try {
    visits = new Map((await l.client.dailyVisits(start, end)).map((v) => [v.date, v.visits]));
    if (!visits.size) visitNote = " · 방문 숫자 없음";
  } catch (e) {
    visitNote = ` · 방문 통계 실패: ${(e as Error).message.slice(0, 120)}`;
  }
  for (const d of sums) {
    const freshness = d.date >= addDays(today, -7) ? ("PROVISIONAL" as const) : ("FRESH" as const);
    const data = {
      grossSales: d.gross.toString(),
      refundAmount: d.refund.toString(),
      netSales: d.net.toString(),
      paymentCount: d.orders,
      orderCount: d.orders,
      ...(visits.has(d.date) ? { visits: visits.get(d.date)! } : {}),
      freshness,
      collectedAt: new Date(),
    };
    await prisma.storeDailyStat.upsert({
      where: { brandId_statDate_source: { brandId: job.brandId, statDate: new Date(d.date), source: "API" } },
      update: data,
      create: { brandId: job.brandId, statDate: new Date(d.date), source: "API", ...data },
    });
  }
  await log(job.id, "info", `${start}~${end} 카페24 결제 주문 ${sums.reduce((a, d) => a + d.orders, 0)}건 → ${sums.length}일 저장${visitNote}`);
}

export async function runJob(job: NonNullable<Awaited<ReturnType<typeof claimJob>>>) {
  try {
    if (job.kind === "SA_STATS") await runSaStats(job);
    else if (job.kind === "COMMERCE_ORDERS") await runCommerceOrders(job);
    else if (job.kind === "META_STATS") await runMetaStats(job);
    else if (job.kind === "CAFE24_ORDERS") await runCafe24Orders(job);
    else throw Object.assign(new Error(`지원하지 않는 작업: ${job.kind}`), { retryable: false });
    await prisma.syncJob.update({ where: { id: job.id }, data: { status: "SUCCEEDED", progress: 100, finishedAt: new Date(), lockedBy: null, lastError: null } });
  } catch (e) {
    const err = e as Error & { retryable?: boolean };
    const retryable = err.retryable ?? /fetch failed|ECONN|ETIMEDOUT|ENOTFOUND/.test(err.message);
    const msg = String((redact({ m: err.message }) as { m: string }).m).slice(0, 500);
    await log(job.id, "error", msg);
    if (shouldRetry(job.attempts, job.maxAttempts, retryable)) {
      await prisma.syncJob.update({ where: { id: job.id }, data: { status: "QUEUED", lockedBy: null, lastError: msg, runAfter: new Date(Date.now() + nextRetryDelayMs(job.attempts)) } });
    } else {
      await prisma.syncJob.update({ where: { id: job.id }, data: { status: "FAILED", lockedBy: null, lastError: msg, finishedAt: new Date() } });
      await prisma.adAccount.updateMany({ where: { credentialId: job.targetId }, data: { freshness: "ERROR" } });
    }
  }
}

/** 정해진 시간마다: 연결 테스트를 통과한 인증정보마다 수집 작업을 한 번씩 넣는다 (같은 시간대 중복 방지) */
export async function scheduleJobs(now = new Date()) {
  const creds = await prisma.apiCredential.findMany({ where: { lastTestOk: true, kind: { in: ["NAVER_SEARCHAD", "NAVER_COMMERCE", "META_ADS", "CAFE24"] } } });
  const hour = now.toISOString().slice(0, 13);
  let n = 0;
  for (const c of creds) {
    const kind = jobKindOf(c.kind);
    if (!kind) continue;
    if (kind === "META_STATS") {
      // 메타는 하루 한 번 최근 28일을 다시 받는다 (숫자가 28일까지 바뀜)
      const today = seoulToday(now);
      const key = `${kind}:${c.id}:28d:${today}`;
      if (!(await prisma.syncJob.findFirst({ where: { dedupeKey: key } }))) {
        await prisma.syncJob.create({ data: { kind, brandId: c.brandId, targetId: c.id, dedupeKey: key, rangeStart: new Date(addDays(today, -28)), rangeEnd: new Date(addDays(today, -1)) } });
        n++;
      }
    }
    const dedupeKey = `${kind}:${c.id}:${hour}`;
    const exists = await prisma.syncJob.findFirst({ where: { dedupeKey } });
    if (!exists) {
      await prisma.syncJob.create({ data: { kind, brandId: c.brandId, targetId: c.id, dedupeKey } });
      n++;
    }
    n += await scheduleBackfill(c, kind);
  }
  return n;
}

/** 처음 연결한 인증정보는 지난 기간을 한 번 채운다 (15일씩 나눠 BACKFILL_DAYS 일, 기본 60일). 이미 넣었으면 건너뜀 */
async function scheduleBackfill(c: { id: string; brandId: string }, kind: string) {
  // 검색광고 광고그룹은 대행사 보고서가 두세 달을 말하는 경우가 많아 120일
  const total = kind === "SA_STATS" ? Math.max(120, Number(process.env.BACKFILL_DAYS ?? 60)) : Number(process.env.BACKFILL_DAYS ?? 60);
  const today = seoulToday();
  // 받는 숫자가 늘 때마다 지난 기간을 한 번 더 받는다 (메타 backfill4: 광고별, 검색광고 backfill2: 광고그룹별)
  const marker = `${kind}:${c.id}:${kind === "META_STATS" ? "backfill4" : kind === "SA_STATS" ? "backfill2" : "backfill"}`;
  if (await prisma.syncJob.findFirst({ where: { dedupeKey: `${marker}:0` } })) return 0;
  let n = 0;
  for (let i = 0; i * 15 < total; i++) {
    const end = addDays(today, -1 - i * 15);
    const start = addDays(today, -Math.min(total, (i + 1) * 15));
    await prisma.syncJob.create({
      data: { kind, brandId: c.brandId, targetId: c.id, dedupeKey: `${marker}:${i}`, rangeStart: new Date(start), rangeEnd: new Date(end) },
    });
    n++;
  }
  return n;
}

type StoredOrder = Awaited<ReturnType<typeof prisma.commerceProductOrder.findMany>>[number];

/** 저장된 상품주문(하루치)으로 그날 스토어 합계(API)를 다시 쓴다 */
async function writeStoreDay(brandId: string, day: string, rows: StoredOrder[], today: string) {
  const [d] = aggregateOrders(
    rows.map((r) => ({
      productOrderId: r.id,
      orderDate: r.orderDate.toISOString(),
      status: r.status,
      productName: r.productName,
      optionName: r.optionName,
      quantity: r.quantity,
      totalPaymentAmount: r.totalPayment === null ? null : r.totalPayment.toString(),
      sellerDiscount: r.sellerDiscount === null ? null : r.sellerDiscount.toString(),
      customerKey: r.customerKey,
    })),
  );
  if (!d) return;
  // 최근 7일은 취소 · 반품이 더 생길 수 있어 '잠정'
  const freshness = day >= addDays(today, -7) ? ("PROVISIONAL" as const) : ("FRESH" as const);
  const data = {
    grossSales: d.gross.toString(), refundAmount: d.refund.toString(), netSales: d.net.toString(), paymentCount: d.payments, orderCount: d.orders,
    quantity: d.quantity, sellerDiscount: d.sellerDiscount.toString(), freshness, collectedAt: new Date(),
  };
  await prisma.storeDailyStat.upsert({
    where: { brandId_statDate_source: { brandId, statDate: new Date(d.date), source: "API" } },
    update: data,
    create: { brandId, statDate: new Date(d.date), source: "API", ...data },
  });
}

/**
 * 한 번만: 이미 저장된 모든 주문으로 날짜별 합계를 다시 낸다 (주문수 칸이 새로 생겨서).
 * 주문 문서를 한 번 전부 읽는다 (COSTS.md). 끝나면 감사 기록을 남겨 다시 하지 않는다.
 */
export async function recomputeStoreDaysOnce(): Promise<number | null> {
  const ACTION = "STORE_DAYS_RECOMPUTED_V1";
  if (await prisma.auditLog.findFirst({ where: { action: ACTION } })) return null;
  const all = await prisma.commerceProductOrder.findMany({});
  const groups = new Map<string, StoredOrder[]>();
  for (const r of all) {
    const k = `${r.brandId}|${iso(r.orderDay)}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const today = seoulToday();
  for (const [k, rows] of groups) {
    const [brandId, day] = k.split("|");
    await writeStoreDay(brandId, day, rows, today);
  }
  await prisma.auditLog.create({ data: { action: ACTION, detail: { days: groups.size, orders: all.length } } });
  return groups.size;
}

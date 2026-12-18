import bcrypt from "bcryptjs";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");
vi.stubEnv("CREDENTIAL_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
vi.stubEnv("APP_TODAY", "2026-12-14");
// 작업 예약은 실제 오늘 날짜(seoulToday)를 쓰므로 시계를 고정한다
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date("2026-12-14T03:00:00Z"));

const raw = (id: string, date: string, amount: number, status = "PAYED") => ({
  productOrder: { productOrderId: id, productOrderStatus: status, productName: "귤", productOption: "3kg", quantity: 1, totalPaymentAmount: amount, sellerBurdenDiscountAmount: 0 },
  order: { orderDate: date, ordererNo: "buyer-1", ordererName: "홍길동", ordererTel: "010-0000-0000" },
});

let changed: ReturnType<typeof raw>[] = [];
vi.stubGlobal("fetch", async (url: string) => {
  const u = String(url);
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
  if (u.includes("/oauth2/token")) return json({ access_token: "t", expires_in: 10800 });
  if (u.includes("last-changed-statuses")) {
    const from = new URL(u).searchParams.get("lastChangedFrom")!.slice(0, 10);
    // 하루 창마다 그날 바뀐 주문만 (테스트는 모두 12-13 에 바뀐 것으로)
    return json({ data: { lastChangeStatuses: from === "2026-12-13" ? changed.map((c) => ({ productOrderId: c.productOrder.productOrderId })) : [] } });
  }
  if (u.includes("product-orders/query")) return json({ data: changed });
  throw new Error(`unexpected ${u}`);
});

describe("스마트스토어 주문 수집", () => {
  let prisma: typeof import("@/lib/db/client").prisma;
  let runner: typeof import("@/lib/sync/runner");
  let credId = "";
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/client"));
    runner = await import("@/lib/sync/runner");
    const { encryptSecret } = await import("@/lib/security/crypto");
    const c = await prisma.apiCredential.create({
      data: { brandId: "gyultamin", kind: "NAVER_COMMERCE", label: "t", publicId: "cid", encryptedSecret: encryptSecret(JSON.stringify({ clientSecret: bcrypt.genSaltSync(4), accountId: "" })), lastTestOk: true },
    });
    credId = c.id;
  });

  async function run() {
    const job = await prisma.syncJob.create({ data: { kind: "COMMERCE_ORDERS", brandId: "gyultamin", targetId: credId, dedupeKey: `t${Math.random()}`, rangeStart: new Date("2026-12-12"), rangeEnd: new Date("2026-12-13") } });
    const claimed = await prisma.syncJob.update({ where: { id: job.id }, data: { status: "RUNNING" } });
    await runner.runJob(claimed);
    return prisma.syncJob.findUnique({ where: { id: job.id } });
  }

  it("최근 바뀐 주문만 다시 와도 하루 합계가 줄지 않고, 취소는 환불로 반영된다", async () => {
    changed = [raw("A", "2026-12-10T10:00:00.000+09:00", 10000), raw("B", "2026-12-10T11:00:00.000+09:00", 5000)];
    expect((await run())?.status).toBe("SUCCEEDED");
    let day = await prisma.storeDailyStat.findFirst({ where: { brandId: "gyultamin", source: "API" } });
    expect(day?.grossSales?.toString()).toBe("15000");

    changed = [raw("B", "2026-12-10T11:00:00.000+09:00", 5000, "CANCELED")];
    expect((await run())?.status).toBe("SUCCEEDED");
    day = await prisma.storeDailyStat.findFirst({ where: { brandId: "gyultamin", source: "API" } });
    expect(day?.grossSales?.toString()).toBe("15000");
    expect(day?.refundAmount?.toString()).toBe("5000");
    expect(day?.netSales?.toString()).toBe("10000");
  });

  it("한 번만: 저장된 주문으로 날짜별 합계를 다시 내며 주문수를 채운다", async () => {
    const day = await prisma.storeDailyStat.findFirst({ where: { brandId: "gyultamin", source: "API" } });
    await prisma.storeDailyStat.update({ where: { id: day!.id }, data: { orderCount: null } });
    expect(await runner.recomputeStoreDaysOnce()).toBeGreaterThan(0);
    const after = await prisma.storeDailyStat.findUnique({ where: { id: day!.id } });
    expect(after?.orderCount).toBeGreaterThan(0);
    expect(await runner.recomputeStoreDaysOnce()).toBeNull();
  });

  it("이름 · 연락처는 저장하지 않고 구매자는 가명", async () => {
    const o = await prisma.commerceProductOrder.findUnique({ where: { id: "A" } });
    expect(JSON.stringify(o)).not.toContain("홍길동");
    expect(JSON.stringify(o)).not.toContain("010-");
    expect(o?.customerKey).not.toBe("buyer-1");
  });

  it("처음 연결하면 지난 60일을 15일씩 나눠 채우는 작업을 한 번만 넣는다", async () => {
    await runner.scheduleJobs(new Date("2026-12-14T03:00:00Z"));
    await runner.scheduleJobs(new Date("2026-12-14T04:00:00Z"));
    const back = await prisma.syncJob.findMany({ where: { targetId: credId } });
    const backfill = back.filter((j) => j.dedupeKey.includes("backfill"));
    expect(backfill).toHaveLength(4);
    expect(backfill.map((j) => j.rangeStart?.toISOString().slice(0, 10)).sort()[0]).toBe("2026-10-15");
  });
});

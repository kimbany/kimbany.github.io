import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");

describe("옵션별 판매 변화", () => {
  it("하루 평균 개수 · 1개당 금액을 비교하고, 취소는 뺀다", async () => {
    const { prisma } = await import("@/lib/db/client");
    const { optionComparison } = await import("@/lib/data/option-compare");
    const add = (id: string, day: string, option: string, qty: number, pay: string, status = "PAYED") =>
      prisma.commerceProductOrder.create({
        data: { id, brandId: "b1", orderDate: new Date(`${day}T01:00:00Z`), orderDay: new Date(day), status, productName: "제주 감귤", optionName: option, quantity: qty, totalPayment: pay },
      });
    // 행사 전 2일: 5kg 2개
    await add("1", "2026-12-01", "5kg", 1, "30000");
    await add("2", "2026-12-02", "5kg", 1, "30000");
    // 행사 2일: 3kg 4개(싼 옵션), 5kg 2개(할인), 취소 1건
    await add("3", "2026-12-03", "3kg", 2, "36000");
    await add("4", "2026-12-04", "3kg", 2, "36000");
    await add("5", "2026-12-03", "5kg", 2, "54000");
    await add("6", "2026-12-04", "5kg", 5, "135000", "CANCELED");
    const r = await optionComparison("b1", { start: "2026-12-01", end: "2026-12-02" }, { start: "2026-12-03", end: "2026-12-04" });
    const three = r.find((x) => x.option === "3kg")!;
    const five = r.find((x) => x.option === "5kg")!;
    expect(r[0].option).toBe("3kg");
    expect(three).toMatchObject({ preQtyPerDay: 0, postQtyPerDay: 2, qtyChangePerDay: 2, prePricePerUnit: null, postPricePerUnit: 18000 });
    expect(five).toMatchObject({ preQtyPerDay: 1, postQtyPerDay: 1, prePricePerUnit: 30000, postPricePerUnit: 27000 });
  });
});

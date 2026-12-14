import { describe, expect, it } from "vitest";
import { aggregateByProduct } from "@/lib/sync/commerce-aggregate";

describe("상품별 합계", () => {
  it("상품마다 결제 · 취소를 모으고 순매출 = 결제 - 취소", () => {
    const m = aggregateByProduct([
      { productName: "제주 감귤 5kg", status: "PURCHASE_DECIDED", quantity: 1, totalPayment: "20000" },
      { productName: "제주 감귤 5kg", status: "CANCELED", quantity: 1, totalPayment: "20000" },
      { productName: "한라봉 3kg", status: "PAYED", quantity: 2, totalPayment: "30000" },
      { productName: "한라봉 3kg", status: "PAYED", quantity: 1, totalPayment: null },
    ]);
    expect(m.get("제주 감귤 5kg")).toMatchObject({ payments: 2, quantity: 2 });
    expect(m.get("제주 감귤 5kg")!.net.toString()).toBe("20000");
    expect(m.get("한라봉 3kg")!.net.toString()).toBe("30000");
    expect(m.get("한라봉 3kg")!.payments).toBe(1);
  });
});

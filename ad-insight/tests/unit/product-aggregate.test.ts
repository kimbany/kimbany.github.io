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

describe("하루 주문수", () => {
  it("같은 주문자 · 같은 주문 시각이면 상품이 여러 개여도 주문 1건", async () => {
    const { aggregateOrders } = await import("@/lib/sync/commerce-aggregate");
    const o = (id: string, at: string, who: string | null) => ({
      productOrderId: id, orderDate: at, status: "PAYED", productName: "귤", optionName: null, quantity: 1, totalPaymentAmount: "1000", sellerDiscount: null, customerKey: who,
    });
    const [d] = aggregateOrders([
      o("1", "2026-12-13T01:00:00.000Z", "a"),
      o("2", "2026-12-13T01:00:00.000Z", "a"), // 같은 주문의 두 번째 상품
      o("3", "2026-12-13T02:00:00.000Z", "a"), // 같은 사람의 다른 주문
      o("4", "2026-12-13T01:00:00.000Z", "b"),
      o("5", "2026-12-13T01:00:00.000Z", null), // 주문자 모름 → 따로 셈
    ]);
    expect(d.payments).toBe(5);
    expect(d.orders).toBe(4);
  });
});

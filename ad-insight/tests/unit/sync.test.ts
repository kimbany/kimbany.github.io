import { describe, expect, it } from "vitest";
import { nextRetryDelayMs, shouldRetry } from "@/lib/sync/backoff";
import { aggregateOrders } from "@/lib/sync/commerce-aggregate";

describe("수집 작업", () => {
  it("재시도 간격은 늘어나고 60분에서 멈춤", () => {
    expect(nextRetryDelayMs(1)).toBe(60_000);
    expect(nextRetryDelayMs(3)).toBe(240_000);
    expect(nextRetryDelayMs(20)).toBe(3_600_000);
    expect(shouldRetry(2, 5, true)).toBe(true);
    expect(shouldRetry(5, 5, true)).toBe(false);
    expect(shouldRetry(1, 5, false)).toBe(false);
  });
  it("주문 → 날짜별 합계 (KST, 취소는 환불)", () => {
    const base = { productName: "a", optionName: null, sellerDiscount: null, customerKey: null };
    const r = aggregateOrders([
      { ...base, productOrderId: "1", orderDate: "2026-12-09T16:00:00Z", status: "PAYED", quantity: 1, totalPaymentAmount: "30000" },
      { ...base, productOrderId: "2", orderDate: "2026-12-10T01:00:00Z", status: "CANCELED", quantity: 2, totalPaymentAmount: "10000" },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].date).toBe("2026-12-10");
    expect(r[0].gross.toString()).toBe("40000");
    expect(r[0].net.toString()).toBe("30000");
  });
});

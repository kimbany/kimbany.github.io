/**
 * 주문 상세에서 분석에 필요한 값만 남긴다. 이름 · 연락처 · 주소 · 배송 메모는 버리고,
 * 구매자 식별자는 되돌릴 수 없는 가명(HMAC)으로 바꾼다.
 */
export interface SafeOrder {
  productOrderId: string;
  orderDate: string | null;
  status: string | null;
  productName: string | null;
  optionName: string | null;
  quantity: number;
  totalPaymentAmount: string | null;
  sellerDiscount: string | null;
  customerKey: string | null;
}

const get = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((a, k) => (a && typeof a === "object" ? (a as Record<string, unknown>)[k] : undefined), o);
const str = (v: unknown) => (v === undefined || v === null ? null : String(v));

export function toSafeOrder(raw: Record<string, unknown>, pseudonymize: (id: string) => string): SafeOrder {
  const po = get(raw, "productOrder") ?? {};
  const order = get(raw, "order") ?? {};
  const buyerId = str(get(order, "ordererNo")) ?? str(get(order, "ordererId"));
  return {
    productOrderId: String(get(po, "productOrderId") ?? ""),
    orderDate: str(get(order, "orderDate")),
    status: str(get(po, "productOrderStatus")),
    productName: str(get(po, "productName")),
    optionName: str(get(po, "productOption")),
    quantity: Number(get(po, "quantity") ?? 0),
    totalPaymentAmount: str(get(po, "totalPaymentAmount")),
    sellerDiscount: str(get(po, "sellerBurdenDiscountAmount")),
    customerKey: buyerId ? pseudonymize(buyerId) : null,
  };
}

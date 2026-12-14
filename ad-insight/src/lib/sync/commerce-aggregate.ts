/**
 * 커머스 API 주문(가명 처리된 SafeOrder) → 날짜별 합계.
 * 결제 기준 날짜(KST), 취소 · 반품 상태 금액은 환불로 본다.
 * 주문수: 한 번에 결제한 상품주문들은 주문 시각(order.orderDate)과 주문자(가명)가 같으므로
 * (주문자 가명 + 주문 시각)이 다른 것을 한 주문으로 센다. 주문자를 모르면 상품주문 하나를 한 주문으로 센다.
 */
import { D } from "@/lib/calc/decimal";
import type { SafeOrder } from "@/lib/integrations/naver-commerce/safe-order";

const REFUND = /CANCEL|RETURN/;

export function aggregateOrders(orders: SafeOrder[]) {
  const byDay = new Map<string, { gross: ReturnType<typeof D>; refund: ReturnType<typeof D>; payments: number; quantity: number; sellerDiscount: ReturnType<typeof D>; orderKeys: Set<string> }>();
  for (const o of orders) {
    if (!o.orderDate || o.totalPaymentAmount === null) continue;
    const day = new Date(new Date(o.orderDate).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
    const cur = byDay.get(day) ?? { gross: D(0), refund: D(0), payments: 0, quantity: 0, sellerDiscount: D(0), orderKeys: new Set<string>() };
    cur.orderKeys.add(o.customerKey ? `${o.customerKey}|${o.orderDate}` : `po|${o.productOrderId}`);
    cur.gross = cur.gross.plus(D(o.totalPaymentAmount));
    if (o.status && REFUND.test(o.status)) cur.refund = cur.refund.plus(D(o.totalPaymentAmount));
    cur.payments += 1;
    cur.quantity += o.quantity;
    if (o.sellerDiscount) cur.sellerDiscount = cur.sellerDiscount.plus(D(o.sellerDiscount));
    byDay.set(day, cur);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, { orderKeys, ...v }]) => ({ date, ...v, orders: orderKeys.size, net: v.gross.minus(v.refund) }));
}

/** 상품주문 → 상품(이름)별 합계. 날짜별 합계와 같은 규칙(취소 · 반품 금액은 환불). */
export function aggregateByProduct(orders: { productName: string | null; status: string | null; quantity: number; totalPayment: string | null }[]) {
  const byName = new Map<string, { gross: ReturnType<typeof D>; refund: ReturnType<typeof D>; payments: number; quantity: number }>();
  for (const o of orders) {
    if (o.totalPayment === null) continue;
    const name = o.productName?.trim() || "(이름 없음)";
    const cur = byName.get(name) ?? { gross: D(0), refund: D(0), payments: 0, quantity: 0 };
    cur.gross = cur.gross.plus(D(o.totalPayment));
    if (o.status && REFUND.test(o.status)) cur.refund = cur.refund.plus(D(o.totalPayment));
    cur.payments += 1;
    cur.quantity += o.quantity;
    byName.set(name, cur);
  }
  return new Map([...byName].map(([k, v]) => [k, { ...v, net: v.gross.minus(v.refund) }]));
}

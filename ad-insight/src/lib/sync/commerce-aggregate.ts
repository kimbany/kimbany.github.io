/**
 * 커머스 API 주문(가명 처리된 SafeOrder) → 날짜별 합계.
 * 결제 기준 날짜(KST), 취소 · 반품 상태 금액은 환불로 본다.
 */
import { D } from "@/lib/calc/decimal";
import type { SafeOrder } from "@/lib/integrations/naver-commerce/safe-order";

const REFUND = /CANCEL|RETURN/;

export function aggregateOrders(orders: SafeOrder[]) {
  const byDay = new Map<string, { gross: ReturnType<typeof D>; refund: ReturnType<typeof D>; payments: number; quantity: number; sellerDiscount: ReturnType<typeof D> }>();
  for (const o of orders) {
    if (!o.orderDate || o.totalPaymentAmount === null) continue;
    const day = new Date(new Date(o.orderDate).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
    const cur = byDay.get(day) ?? { gross: D(0), refund: D(0), payments: 0, quantity: 0, sellerDiscount: D(0) };
    cur.gross = cur.gross.plus(D(o.totalPaymentAmount));
    if (o.status && REFUND.test(o.status)) cur.refund = cur.refund.plus(D(o.totalPaymentAmount));
    cur.payments += 1;
    cur.quantity += o.quantity;
    if (o.sellerDiscount) cur.sellerDiscount = cur.sellerDiscount.plus(D(o.sellerDiscount));
    byDay.set(day, cur);
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, ...v, net: v.gross.minus(v.refund) }));
}

import "server-only";
import { D, div } from "@/lib/calc/decimal";
import { prisma } from "@/lib/db/client";
import { daysBetween } from "./period";

type Range = { start: string; end: string };
const REFUND = /CANCEL|RETURN/;

/**
 * 스마트스토어 주문(상품 + 옵션)으로 두 기간의 '하루 평균 판매 수량 · 금액'을 비교한다.
 * 취소 · 반품된 주문은 빼고 센다. 주문 데이터가 없으면 빈 배열.
 */
export async function optionComparison(brandId: string, pre: Range, post: Range) {
  const load = (r: Range) =>
    prisma.commerceProductOrder.findMany({ where: { brandId, orderDay: { gte: new Date(r.start), lte: new Date(r.end) } } });
  const [a, b] = await Promise.all([load(pre), load(post)]);
  const sum = (rows: typeof a) => {
    const m = new Map<string, { qty: number; amount: ReturnType<typeof D> }>();
    for (const o of rows) {
      if (o.totalPayment === null || (o.status && REFUND.test(o.status))) continue;
      const k = `${o.productName ?? "(이름 없음)"}\u0000${o.optionName ?? ""}`;
      const cur = m.get(k) ?? { qty: 0, amount: D(0) };
      cur.qty += o.quantity;
      cur.amount = cur.amount.plus(D(o.totalPayment));
      m.set(k, cur);
    }
    return m;
  };
  const ma = sum(a);
  const mb = sum(b);
  const preDays = daysBetween(pre);
  const postDays = daysBetween(post);
  const num = (c: ReturnType<typeof div>, dp: number) => (c.ok ? c.value.toDecimalPlaces(dp).toNumber() : null);
  return [...new Set([...ma.keys(), ...mb.keys()])]
    .map((k) => {
      const [product, option] = k.split("\u0000");
      const x = ma.get(k) ?? { qty: 0, amount: D(0) };
      const y = mb.get(k) ?? { qty: 0, amount: D(0) };
      return {
        product,
        option: option || "(옵션 없음)",
        preQtyPerDay: num(div(x.qty, preDays), 1),
        postQtyPerDay: num(div(y.qty, postDays), 1),
        qtyChangePerDay: num(div(D(y.qty).div(postDays).minus(D(x.qty).div(preDays)), 1), 1),
        prePricePerUnit: x.qty ? num(div(x.amount, x.qty), 0) : null,
        postPricePerUnit: y.qty ? num(div(y.amount, y.qty), 0) : null,
        postSalesPerDay: num(div(y.amount, postDays), 0),
      };
    })
    .sort((p, q) => (q.qtyChangePerDay ?? 0) - (p.qtyChangePerDay ?? 0));
}

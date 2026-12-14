/**
 * 매출 변화 나누기: 매출 = 방문수 × 구매전환율 × 건당 매출.
 * 세 요소가 각각 얼마만큼 매출을 바꿨는지 Shapley 방식으로 나눈다 (합계가 실제 변화와 정확히 같다).
 */
import { D, type Num } from "./decimal";
import { shapleyMultiplicative } from "./event";

export interface SalesFactors {
  visits: Num;
  payments: Num;
  sales: Num;
}

export function decomposeSales(before: SalesFactors, after: SalesFactors) {
  if (D(before.visits).lte(0) || D(after.visits).lte(0) || D(before.payments).lte(0) || D(after.payments).lte(0)) return null;
  const f = (x: SalesFactors) => [D(x.visits), D(x.payments).div(D(x.visits)), D(x.sales).div(D(x.payments))];
  const b = f(before);
  const a = f(after);
  const [visits, cvr, aov] = shapleyMultiplicative(b, a);
  return {
    total: D(after.sales).minus(D(before.sales)),
    visits,
    cvr,
    aov,
    before: { visits: b[0], cvr: b[1].times(100), aov: b[2] },
    after: { visits: a[0], cvr: a[1].times(100), aov: a[2] },
  };
}

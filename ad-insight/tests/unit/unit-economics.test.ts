import { pickCostAt } from "@/lib/calc/cost-history";
import { describe, expect, it } from "vitest";
import { toFixedNumber } from "@/lib/calc/decimal";
import { adThresholds, unitEconomics } from "@/lib/calc/unit-economics";

describe("상품 1개당 공헌이익", () => {
  // 시나노골드 2kg 24,900원 — 공헌이익 7,470원(30%)이 나오도록 구성한 예시 원가
  const base = { salePrice: 24900, purchaseCost: 11000, shippingCost: 3500, boxCost: 800, icePackCost: 0, laborCost: 500, platformFeeRate: 0.0563, wasteRate: 0 };
  it("판매가 · 원가로 공헌이익과 손익분기 ROAS", () => {
    const u = unitEconomics({ ...base, otherVariableCost: 24900 - 7470 - 11000 - 3500 - 800 - 500 - 24900 * 0.0563 })!;
    expect(toFixedNumber({ ok: true, value: u.contribution }, 0)).toBe(7470);
    expect(toFixedNumber(u.marginRate, 2)).toBe(0.3);
    expect(toFixedNumber(u.breakEvenRoas, 1)).toBe(333.3);
  });
  it("수수료가 정산에 이미 반영되면 다시 빼지 않음", () => {
    const a = unitEconomics(base)!;
    const b = unitEconomics({ ...base, feesAlreadyInSettlement: true })!;
    expect(b.contribution.minus(a.contribution).toNumber()).toBeCloseTo(24900 * 0.0563, 6);
  });
  it("원가 미등록 항목 표시", () => {
    expect(unitEconomics({ salePrice: 10000 })!.missing).toEqual(["매입원가", "배송비"]);
  });
  it("원가가 판매가보다 크면 손익분기 불가능", () => {
    const u = unitEconomics({ salePrice: 10000, purchaseCost: 12000, shippingCost: 0 })!;
    expect(u.breakEvenRoas.ok).toBe(false);
    const t = adThresholds(u, { expectedCvrRate: 0.05 });
    expect(t.maxCpa.ok).toBe(false);
    expect(t.maxCpc.ok).toBe(false);
  });
  it("판매가 없으면 null", () => expect(unitEconomics({ salePrice: null })).toBeNull());
});

describe("기간별 원가 (덮어쓰지 않음)", () => {
  const hist = [
    { id: "a", validFrom: "2026-11-01", validTo: "2026-11-30", purchaseCost: 10000 },
    { id: "b", validFrom: "2026-12-01", validTo: null, purchaseCost: 12000 },
  ];
  it("판매일에 맞는 원가 선택", () => {
    expect(pickCostAt(hist, "2026-11-15")?.id).toBe("a");
    expect(pickCostAt(hist, "2026-12-10")?.id).toBe("b");
    expect(pickCostAt(hist, "2026-10-01")).toBeNull();
  });
});

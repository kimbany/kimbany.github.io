import { describe, expect, it } from "vitest";
import { classifyProduct, normalizeProductName } from "@/lib/products/grouping";

describe("상품군 자동 분류", () => {
  it("중량 옵션이 달라도 같은 상품군", () => {
    for (const n of ["시나노골드 1kg", "시나노골드 2kg", "[선물용] 시나노 골드 3kg 특대과"]) {
      expect(classifyProduct(n)).toBe("시나노골드");
    }
  });
  it("레드샤인머스켓은 샤인머스켓보다 우선", () => {
    expect(classifyProduct("레드샤인머스켓 2kg")).toBe("레드샤인머스켓");
    expect(classifyProduct("샤인머스켓 2kg")).toBe("샤인머스켓");
  });
  it("모르는 상품은 null", () => {
    expect(classifyProduct("수박 8kg")).toBeNull();
  });
  it("이름 정리", () => {
    expect(normalizeProductName("[무료배송] 시나노골드 2kg (특대과)")).toBe("시나노골드");
  });
});

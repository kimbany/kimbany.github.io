import { describe, expect, it } from "vitest";
import { adviseCampaign } from "@/lib/analysis/campaign-advice";

describe("캠페인 판정", () => {
  it("광고비 적으면 성급히 평가하지 않음", () => expect(adviseCampaign({ spend: 5000, roas: 0, breakEvenRoas: 333 }).grade).toBe("판단 보류"));
  it("귤 ROAS 0% → 손해", () => expect(adviseCampaign({ spend: 71371, roas: 0, breakEvenRoas: 333 }).grade).toBe("손해"));
  it("사과 167% < 손익분기 333% → 주의", () => expect(adviseCampaign({ spend: 279361, roas: 167, breakEvenRoas: 333 }).grade).toBe("주의"));
  it("전체상품 953% → 이익 구간", () => expect(adviseCampaign({ spend: 36303, roas: 953, breakEvenRoas: 333 }).grade).toBe("이익 구간"));
});

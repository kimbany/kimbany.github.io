import { describe, expect, it } from "vitest";
import { D } from "@/lib/calc/decimal";
import { detectRange, type PeriodFacts, productTokens, verifyPeriodText } from "@/lib/agency/period-verify";

const ad = (name: string, spend: number, revenue: number, purchases = 5) => ({ name, campaign: "[자사몰] 전환_전체상품", spend: D(spend), revenue: D(revenue), purchases: D(purchases), clicks: D(100), impressions: D(5000) });
function facts(over: Partial<PeriodFacts> = {}): PeriodFacts {
  return {
    brandName: "몽프루이",
    platforms: ["META"],
    rangeFrom: "text",
    cur: {
      start: "2026-12-14",
      end: "2026-12-20",
      ads: { META: { spend: D(1_000_000), revenue: D(700_000), purchases: D(30), clicks: D(1000), impressions: D(40000) } },
      store: { sales: D(2_000_000), orders: D(60), visits: D(5000) },
      metaSplit: { clickPurchases: D(20), clickValue: D(450_000), viewPurchases: D(10), viewValue: D(250_000) },
    },
    prev: {
      start: "2026-12-07",
      end: "2026-12-13",
      ads: { META: { spend: D(800_000), revenue: D(640_000), purchases: D(25), clicks: D(900), impressions: D(35000) } },
      store: { sales: D(1_950_000), orders: D(58), visits: D(4800) },
      metaSplit: null,
    },
    metaAds: [ad("[전환] 261210_감홍사과_01", 400_000, 352_000), ad("[전환] 261212_감홍사과_02", 240_000, 211_200), ad("[전환] 261216_샤인머스켓_01", 500_000, 320_000)],
    ...over,
  };
}

describe("대행사 글 → 보고 기간 실제 숫자로 확인", () => {
  it("글에서 기간을 찾는다", () => {
    expect(detectRange("12/14~12/20 주간 리포트", "2026-12-29")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(detectRange("12월 14일 ~ 20일 성과", "2026-12-29")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(detectRange("2026-11-30 ~ 2026-12-06", "2026-12-29")).toEqual({ start: "2026-11-30", end: "2026-12-06" });
    // 올해 1월에 12월 이야기를 하면 작년
    expect(detectRange("12/14~12/20", "2027-01-05")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
    expect(detectRange("ROAS 88% 입니다", "2026-12-29")).toBeNull();
  });

  it("광고 이름에서 상품명 후보를 뽑는다", () => {
    expect(productTokens(["[전환] 261120_시나노골드_02", "[트래픽] 261126_블랙프라이데이_01", "[전환] 261116_샤인머스켓01_선물용"])).toEqual(expect.arrayContaining(["시나노골드", "블랙프라이데이"]));
    expect(productTokens(["[전환] 261120_시나노골드_02"])).not.toContain("전환");
  });

  it("상품별: '감홍사과 : 약 64만원 / ROAS 88%' → 광고 이름에 감홍사과가 든 광고 합계와 대조", () => {
    const r = verifyPeriodText("감홍사과 : 약 64만원 / ROAS 88%", facts());
    const c = r.claims[0];
    expect(c.verdict).toBe("MATCH");
    expect(c.checked).toContain("감홍사과");
    expect(c.actual.join(" ")).toContain("광고비 640,000원");
  });

  it("숫자가 다르면 계산 오류, 조금 다르면 집계 기준 차이", () => {
    const r = verifyPeriodText("샤인머스켓 : 약 50만원 / ROAS 64%\n홍시 : 약 49만원 / ROAS 70%\n메타 광고비 1,050,000원", facts());
    expect(r.claims[0].verdict).toBe("MATCH");
    // 홍시는 광고가 없음 → 확인 불가
    expect(r.claims[1].verdict).toBe("UNVERIFIABLE");
    expect(r.claims[1].actual.join(" ")).toContain("광고 이름에 '홍시'");
    expect(r.claims[2].verdict).toBe("BASIS_DIFF");
    expect(verifyPeriodText("메타 광고비 150만원", facts()).claims[0].verdict).toBe("CALC_ERROR");
  });

  it("전 기간 대비 변화: 방향이 반대면 계산 오류", () => {
    expect(verifyPeriodText("광고비는 전주 대비 25% 증가했습니다", facts()).claims[0].verdict).toBe("MATCH");
    expect(verifyPeriodText("자사몰 매출이 지난주보다 20% 감소했습니다", facts()).claims[0].verdict).toBe("CALC_ERROR");
  });

  it("메타 ROAS 는 클릭만 친 값도 같이, 큰 그림 점검 · 표", () => {
    const r = verifyPeriodText("메타 ROAS 70% 입니다. 신규 소재 덕분에 매출이 크게 늘었습니다.", facts());
    expect(r.claims[0].verdict).toBe("MATCH");
    expect(r.claims[0].actual.join(" ")).toContain("클릭해서 산 것만 치면 ROAS 45%");
    expect(r.checks.map((c) => c.key)).toEqual(expect.arrayContaining(["click-vs-view", "spend-vs-sales", "causal"]));
    expect(r.attribution?.total.clickPurchases).toBe("20");
    expect(r.mustWatch[0].title).toContain("ROAS 70%");
  });

  it("네이버 광고 브랜드는 메타를 찾지 않고, 캠페인 이름 · 스마트스토어 상품 매출로 확인한다", () => {
    const naver = facts({
      platforms: ["NAVER_SA", "NAVER_GFA"],
      metaAds: [],
      cur: {
        start: "2026-12-14",
        end: "2026-12-20",
        ads: { NAVER_SA: { spend: D(300_000), revenue: D(900_000), purchases: D(40), clicks: D(800), impressions: D(20000) }, NAVER_GFA: { spend: D(200_000), revenue: D(300_000), purchases: D(10), clicks: D(500), impressions: D(90000) } },
        store: { sales: D(3_000_000), orders: D(90), visits: D(7000) },
        metaSplit: null,
      },
      naverCampaigns: [{ name: "레몬_파워링크", platform: "NAVER_SA", kind: "POWERLINK", spend: D(70_000), revenue: D(210_000), purchases: D(9), clicks: D(100), impressions: D(3000) }],
      productSales: [{ name: "귤타민 사과 비타민 30포", sales: D(290_000), orders: D(12) }],
    });
    const r = verifyPeriodText("○총 지출 : 약 50만원\n사과 : 약 29만원\n배 : 약 12만원\n레몬 : 약 7만원", naver);
    expect(r.claims.map((c) => c.verdict)).toEqual(["MATCH", "MATCH", "UNVERIFIABLE", "MATCH"]);
    expect(r.claims[1].actual.join(" ")).toContain("실제 상품 매출(스마트스토어)");
    expect(r.claims[3].actual.join(" ")).toContain("광고비 70,000원");
    const why = r.claims[2].actual.join(" ");
    expect(why).not.toContain("메타");
    expect(why).toContain("네이버 광고 캠페인 · 광고그룹 이름에 '배'가 없어요");
  });

  it("소제목(1) 파워링크 / 2) 쇼핑검색)을 기억해 그 아래 숫자는 그 광고로 확인한다 — 실제 대행사 글", () => {
    const camp = (name: string, kind: "POWERLINK" | "SHOPPING", spend: number, revenue: number) => ({ name, platform: "NAVER_SA" as const, kind, spend: D(spend), revenue: D(revenue), purchases: D(1), clicks: D(100), impressions: D(1000) });
    const f = facts({
      platforms: ["NAVER_SA", "NAVER_GFA"],
      metaAds: [],
      cur: {
        start: "2026-10-01",
        end: "2026-11-30",
        ads: { NAVER_SA: { spend: D(6_000_000), revenue: D(4_100_000), purchases: D(90), clicks: D(9000), impressions: D(300000) }, NAVER_GFA: { spend: D(2_349_482), revenue: D(900_000), purchases: D(10), clicks: D(500), impressions: D(90000) } },
        store: { sales: D(9_000_000), orders: D(300), visits: D(20000) },
        metaSplit: null,
      },
      naverCampaigns: [
        camp("PL_사과", "POWERLINK", 290_000, 0),
        camp("PL_배", "POWERLINK", 120_000, 0),
        camp("PL_레몬", "POWERLINK", 70_000, 0),
        camp("쇼핑_감홍사과", "SHOPPING", 640_000, 563_200),
        camp("쇼핑_샤인머스캣", "SHOPPING", 500_000, 320_000),
        camp("쇼핑_홍시", "SHOPPING", 490_000, 343_000),
        camp("쇼핑_기타", "SHOPPING", 3_870_000, 2_873_800),
      ],
      productSales: [],
    });
    const text = `10.01~11.31 =

1. 파워링크/쇼핑검색/gfa

1) 파워링크
○총 지출 : 약 50만원
○세부 지출

사과 : 약 29만원
배 : 약 12만원
레몬 : 약 7만원

○ROAS
0%

2) 쇼핑검색
○총 지출 : 약 550만원
○세부지출 

감홍사과 : 약 64만원  / ROAS 88%
샤인머스캣 : 약 50만원 / ROAS 64%
홍시 : 약 49만원 / ROAS 70%


2. 세팅상 개선되어야 할 점

1) 파워링크 중단

- 쇼핑검색부터 잡고, 추후 진입`;
    expect(detectRange(text, "2026-12-29")).toEqual({ start: "2026-10-01", end: "2026-11-30" });
    const r = verifyPeriodText(text, f);
    const by = (start: string) => r.claims.find((c) => c.sentence.startsWith(start))!;
    expect(by("○총 지출 : 약 50만원").checked).toContain("파워링크 캠페인 3개");
    expect(by("○총 지출 : 약 50만원").verdict).toBe("MATCH");
    expect(by("사과").checked).toContain("PL_사과");
    expect(by("사과").verdict).toBe("MATCH");
    expect(by("레몬").verdict).toBe("MATCH");
    expect(by("0%").verdict).toBe("MATCH");
    expect(by("0%").actual.join(" ")).toContain("ROAS");
    expect(by("○총 지출 : 약 550만원").checked).toContain("쇼핑검색 캠페인 4개");
    expect(by("○총 지출 : 약 550만원").verdict).toBe("MATCH");
    expect(by("감홍사과").verdict).toBe("MATCH");
    expect(by("감홍사과").checked).toContain("쇼핑_감홍사과");
    expect(by("샤인머스캣").verdict).toBe("MATCH");
    expect(by("홍시").verdict).toBe("MATCH");
  });

  it("쇼핑검색 상품은 광고그룹 이름으로 찾는다 (캠페인 이름에 상품이 없을 때)", () => {
    const g = (name: string, spend: number, revenue: number) => ({ name, parent: "쇼핑검색_전체", platform: "NAVER_SA" as const, kind: "SHOPPING" as const, spend: D(spend), revenue: D(revenue), purchases: D(1), clicks: D(10), impressions: D(100) });
    const f = facts({
      platforms: ["NAVER_SA"],
      metaAds: [],
      naverCampaigns: [{ name: "쇼핑검색_전체", platform: "NAVER_SA", kind: "SHOPPING", spend: D(5_500_000), revenue: D(4_000_000), purchases: D(50), clicks: D(5000), impressions: D(90000) }],
      naverAdgroups: [g("감홍사과", 640_000, 563_200), g("샤인머스캣 2kg", 500_000, 320_000), g("기타", 4_360_000, 3_116_800)],
      productSales: [],
    });
    const r = verifyPeriodText("2) 쇼핑검색\n○세부지출\n감홍사과 : 약 64만원  / ROAS 88%\n샤인머스캣 : 약 50만원 / ROAS 64%", f);
    expect(r.claims.map((c) => c.verdict)).toEqual(["MATCH", "MATCH"]);
    expect(r.claims[0].checked).toContain("네이버 광고그룹 1개");
    expect(r.claims[0].checked).toContain("쇼핑검색_전체 › 감홍사과");
  });

  it("광고그룹 숫자가 기간 중 일부 날만 있으면 상품 합계를 내지 않는다", () => {
    const f = facts({
      platforms: ["NAVER_SA"],
      metaAds: [],
      naverCampaigns: [{ name: "쇼핑검색_전체", platform: "NAVER_SA", kind: "SHOPPING", spend: D(5_500_000), revenue: D(4_000_000), purchases: D(50), clicks: D(5000), impressions: D(90000) }],
      naverAdgroups: [{ name: "감홍사과", parent: "쇼핑검색_전체", platform: "NAVER_SA", kind: "SHOPPING", spend: D(300_000), revenue: D(200_000), purchases: D(1), clicks: D(10), impressions: D(100) }],
      adgroupDays: { cur: 3, prev: 0 },
      productSales: [],
    });
    const r = verifyPeriodText("2) 쇼핑검색\n감홍사과 : 약 64만원", f);
    expect(r.claims[0].verdict).toBe("UNVERIFIABLE");
    expect(r.claims[0].actual.join(" ")).toContain("7일 중 3일만");
  });

  it("종류를 모르는 캠페인(지운 캠페인 · 엑셀 업로드)이 섞여 있어도 아는 것만으로 확인하고 뺀 것을 알려 준다", () => {
    const c = (name: string, kind: "POWERLINK" | "SHOPPING" | null, spend: number) => ({ name, platform: "NAVER_SA" as const, kind, spend: D(spend), revenue: D(0), purchases: D(0), clicks: D(0), impressions: D(0) });
    const f = facts({ platforms: ["NAVER_SA"], metaAds: [], naverCampaigns: [c("PL_사과", "POWERLINK", 500_000), c("지운캠페인", null, 30_000), c("쇼핑_전체", "SHOPPING", 5_500_000)] });
    const r = verifyPeriodText("1) 파워링크\n○총 지출 : 약 50만원", f);
    expect(r.claims[0].verdict).toBe("MATCH");
    expect(r.claims[0].actual.join(" ")).toContain("지운캠페인");
  });

  it("캠페인 종류 정보가 없으면 파워링크 숫자를 전체 광고와 섞지 않고 '다음 수집 뒤'로 안내", () => {
    const f = facts({ platforms: ["NAVER_SA"], metaAds: [], naverCampaigns: [{ name: "A", platform: "NAVER_SA", kind: null, spend: D(1), revenue: D(0), purchases: D(0), clicks: D(0), impressions: D(0) }] });
    const r = verifyPeriodText("1) 파워링크\n○총 지출 : 약 50만원", f);
    expect(r.claims[0].verdict).toBe("UNVERIFIABLE");
    expect(r.claims[0].actual.join(" ")).toContain("캠페인 종류");
  });

  it("숫자가 없으면 확인할 것이 없다고 알려 준다", () => {
    const r = verifyPeriodText("이번 주도 열심히 운영했습니다.", facts({ rangeFrom: "default" }));
    expect(r.claims).toHaveLength(0);
    expect(r.omittedNegatives.join(" ")).toContain("지난주");
  });
});

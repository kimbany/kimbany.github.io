import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { D } from "@/lib/calc/decimal";
import { type MetaFacts, parseMetaReport, verifyMetaReport } from "@/lib/agency/meta-report";

function book() {
  const head = ["주 시작", "주 종료", "주차", "캠페인 목표", "캠페인명", "광고세트", "광고명", "품목", "spend", "impression", "click", "랜딩 도착", "장바구니", "결제 시작", "purchase", "purchase value", "ROAS"];
  const row = (s: string, e: string, obj: string, camp: string, prod: string, spend: number, landing: number, buy: number, value: number) => [new Date(`${s}T00:00:00`), new Date(`${e}T00:00:00`), 1, obj, camp, "세트", "광고", prod, spend, 1000, 50, landing, 1, 1, buy, value, value / spend];
  const aoa = [
    head,
    row("2026-12-07", "2026-12-13", "판매", "전환_전체", "시나노골드", 400000, 300, 20, 600000),
    row("2026-12-07", "2026-12-13", "판매", "전환_전체", "감귤", 200000, 200, 5, 100000),
    row("2026-12-07", "2026-12-13", "트래픽", "트래픽_전체", "감귤", 100000, 900, 0, 0),
    row("2026-12-14", "2026-12-20", "판매", "전환_전체", "시나노골드", 500000, 400, 26, 480000),
    ["※ 설명 줄", null, null, null, null, null, null, null, null],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["요약"], ["광고비", 100]]), "Comment");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Raw_Data");
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

describe("메타 대행사 주간 보고서", () => {
  it("원본 표를 찾아 주 · 캠페인 · 숫자를 읽는다 (설명 줄은 건너뜀)", () => {
    const r = parseMetaReport(book())!;
    expect(r.sheet).toBe("Raw_Data");
    expect(r.rows).toHaveLength(4);
    expect(r.weeks.map((w) => w.start)).toEqual(["2026-12-07", "2026-12-14"]);
    expect(r.rows[0]).toMatchObject({ objective: "판매", campaign: "전환_전체", product: "시나노골드" });
    expect(r.rows[0].purchases.toString()).toBe("20");
    expect(r.rows[0].value.toString()).toBe("600000");
  });

  it("메타 원본 표가 없는 엑셀은 null (기존 검증으로)", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["날짜", "광고비"], ["2026-12-01", 100]]), "S");
    expect(parseMetaReport(Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" })))).toBeNull();
  });

  const rep = parseMetaReport(book())!;
  const facts = (over: Partial<MetaFacts["weeks"][number]>[] = []): MetaFacts => ({
    brandName: "몽프루이",
    apiFirstDay: "2026-12-07",
    weeks: rep.weeks.map((w, i) => ({
      start: w.start,
      end: w.end,
      api: { spend: D(i === 0 ? 700000 : 500000), purchases: D(i === 0 ? 25 : 26), value: D(i === 0 ? 700000 : 480000), clicks: D(0), days: 7 },
      otherCampaigns: [],
      store: { grossSales: D(900000), paidOrders: D(40), visits: D(5000) },
      ...(over[i] ?? {}),
    })),
  });

  it("광고비 · 구매가 메타 API 와 같으면 '데이터 일치'", () => {
    const r = verifyMetaReport(rep, facts());
    expect(r.claims.map((c) => c.verdict)).toEqual(["MATCH", "MATCH"]);
  });

  it("광고비가 다르면 '계산 오류', 구매만 다르면 '집계 기준 차이'", () => {
    const f = facts();
    f.weeks[0].api = { ...f.weeks[0].api!, spend: D(650000) };
    f.weeks[1].api = { ...f.weeks[1].api!, purchases: D(20) };
    expect(verifyMetaReport(rep, f).claims.map((c) => c.verdict)).toEqual(["CALC_ERROR", "BASIS_DIFF"]);
  });

  it("클릭해서 산 것 · 보기만 하고 산 것: 표와 판정 (보기만 30% 이상이면 확인 필요)", () => {
    const f = facts();
    f.weeks[0].api!.split = { clickPurchases: D(15), clickValue: D(450000), viewPurchases: D(10), viewValue: D(250000) };
    f.weeks[1].api!.split = { clickPurchases: D(20), clickValue: D(380000), viewPurchases: D(6), viewValue: D(100000) };
    const r = verifyMetaReport(rep, f);
    expect(r.attribution!.total).toMatchObject({ spend: "1200000", clickPurchases: "35", viewPurchases: "16", clickValue: "830000" });
    const c = r.checks.find((x) => x.key === "click-vs-view")!;
    expect(c.verdict).toBe("NEEDS_CHECK");
    expect(c.evidence.at(-1)).toContain("클릭만 치면 ROAS 69%");
    expect(r.summaryEasy.some((s) => s.includes("보기만 하고 산 것 16건"))).toBe(true);
  });

  it("나눈 숫자가 없으면 표를 만들지 않고 '다음 수집 뒤' 안내", () => {
    const r = verifyMetaReport(rep, facts());
    expect(r.attribution).toBeNull();
    expect(r.omittedNegatives.some((o) => o.includes("다음 수집"))).toBe(true);
  });

  it("메타 숫자가 없는 주는 '검증 불가'", () => {
    const r = verifyMetaReport(rep, facts([{ api: null }]));
    expect(r.claims[0].verdict).toBe("UNVERIFIABLE");
  });

  it("메타 구매가 자사몰 결제 주문보다 많으면 '과장 가능성', 70% 이상이면 '확인 필요'", () => {
    const over = verifyMetaReport(rep, facts([{}, { store: { grossSales: D(600000), paidOrders: D(25), visits: D(5000) } }]));
    expect(over.checks.find((c) => c.key === "meta-vs-orders")!.verdict).toBe("EXAGGERATED");
    const high = verifyMetaReport(rep, facts([{ store: { grossSales: D(900000), paidOrders: D(30), visits: D(5000) } }, {}]));
    expect(high.checks.find((c) => c.key === "meta-vs-orders")!.verdict).toBe("NEEDS_CHECK");
    expect(verifyMetaReport(rep, facts()).checks.find((c) => c.key === "meta-vs-orders")!.verdict).toBe("WELL_SUPPORTED");
  });

  it("랜딩 도착이 자사몰 방문의 80% 이상이면 확인 필요", () => {
    const r = verifyMetaReport(rep, facts([{ store: { grossSales: D(900000), paidOrders: D(100), visits: D(1500) } }]));
    expect(r.checks.find((c) => c.key === "landing-vs-visits")!.verdict).toBe("NEEDS_CHECK");
  });

  it("메타 기준으로도 광고비 > 전환값이면 꼭 볼 것, 트래픽 캠페인 · 보고서 밖 캠페인 안내", () => {
    const f = facts();
    f.weeks[1].otherCampaigns = [{ name: "자사 전환광고", spend: D(30000), purchases: D(1), value: D(20000) }];
    const r = verifyMetaReport(rep, f);
    expect(r.mustWatch.some((w) => w.title.includes("ROAS 98%"))).toBe(true);
    expect(r.mustWatch.some((w) => w.title.includes("트래픽 캠페인"))).toBe(true);
    expect(r.checks.find((c) => c.key === "other-campaigns")!.evidence[0]).toContain("30,000원");
    expect(r.asks.length).toBeGreaterThan(0);
  });
});

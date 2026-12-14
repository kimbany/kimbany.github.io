import { describe, expect, it } from "vitest";
import { autoMap, parseDate, parseNumber, parseRows } from "@/lib/imports/parse";
import { reportType } from "@/lib/imports/report-types";

const sa = reportType("SA_CAMPAIGN_DAILY")!;
const store = reportType("STORE_DAILY")!;

describe("업로드 파싱", () => {
  it("날짜 형식", () => {
    expect(parseDate("2026.12.07")).toBe("2026-12-07");
    expect(parseDate("2026-12-07(월)")).toBe("2026-12-07");
    expect(parseDate("20261207")).toBe("2026-12-07");
    expect(parseDate("46363")).toBe("2026-12-07");
    expect(parseDate("2026-02-30")).toBeNull();
  });
  it("숫자 형식", () => {
    expect(parseNumber("1,234원")).toBe("1234");
    expect(parseNumber("-")).toBe("");
    expect(parseNumber("abc")).toBeNull();
  });
  it("칸 이름 자동 연결", () => {
    const m = autoMap(["일자", "캠페인 이름", "노출수", "클릭수", "총비용(VAT포함,원)", "전환수", "전환매출액(원)"], sa);
    expect(m).toMatchObject({ date: "일자", campaign: "캠페인 이름", spend: "총비용(VAT포함,원)", conversionRevenue: "전환매출액(원)" });
  });
  it("합계 행 건너뛰기 · 오류 행 표시 · 중복 행", () => {
    const rows = [
      { 일자: "2026.12.07", "캠페인 이름": "사과", 총비용: "10,000", 전환매출: "30,000" },
      { 일자: "2026.12.07", "캠페인 이름": "사과", 총비용: "1", 전환매출: "1" },
      { 일자: "합계", "캠페인 이름": "", 총비용: "10,001", 전환매출: "" },
      { 일자: "2026.13.01", "캠페인 이름": "배", 총비용: "1", 전환매출: "" },
      { 일자: "2026.12.08", "캠페인 이름": "배", 총비용: "x", 전환매출: "" },
    ];
    const r = parseRows(rows, sa, { date: "일자", campaign: "캠페인 이름", spend: "총비용", conversionRevenue: "전환매출" });
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toBe(1);
    expect(r.errors.map((e) => e.rowNo)).toEqual([3, 5, 6]);
    expect(r.periodStart).toBe("2026-12-07");
  });
  it("필수 칸이 연결 안 되면 전체 거부", () => {
    const r = parseRows([{ a: "1", b: "x" }], reportType("GFA_CAMPAIGN_DAILY")!, { date: "a", campaign: "b" });
    expect(r.rows).toHaveLength(0);
    expect(r.errors[0].message).toContain("광고비");
  });
});

describe("GFA 칸 자동 연결 — 구매완료 전환 우선", () => {
  it("총 전환 칸이 앞에 있어도 구매완료 전환 칸을 고른다", async () => {
    const { autoMap } = await import("@/lib/imports/parse");
    const { REPORT_TYPES } = await import("@/lib/imports/report-types");
    const def = REPORT_TYPES.find((d) => d.key === "GFA_CAMPAIGN_DAILY")!;
    const m = autoMap(["일자", "캠페인 이름", "총비용", "총 전환수", "총 전환매출액(원)", "구매완료 전환수", "구매완료 전환 매출액"], def);
    expect(m.conversions).toBe("구매완료 전환수");
    expect(m.conversionRevenue).toBe("구매완료 전환 매출액");
    expect(m.spend).toBe("총비용");
  });
});

describe("GFA(ADVoost) 리포트 칸 이름", () => {
  it("'기간' 은 날짜, '구매완료 수' 는 전환수로 연결된다", async () => {
    const { autoMap, parseDate } = await import("@/lib/imports/parse");
    const { REPORT_TYPES } = await import("@/lib/imports/report-types");
    const def = REPORT_TYPES.find((d) => d.key === "GFA_CAMPAIGN_DAILY")!;
    const h = "캠페인 이름,캠페인 ID,기간,총비용,노출수,평균 CPM,클릭수,평균 CPC,클릭률(%),총 전환수,구매완료 수,구매완료 전환매출액,총 광고수익률(%),구매완료 광고수익률(%)".split(",");
    const m = autoMap(h, def);
    expect(m).toMatchObject({ date: "기간", campaign: "캠페인 이름", spend: "총비용", conversions: "구매완료 수", conversionRevenue: "구매완료 전환매출액" });
    expect(parseDate("2026.12.14.")).toBe("2026-12-14");
  });
});

describe("보고서 종류 잘못 고름 경고", () => {
  it("광고 보고서를 매출로, 매출 파일을 광고로, GFA 를 검색광고로 올리면 경고", async () => {
    const { typeMismatch } = await import("@/lib/imports/parse");
    const gfa = ["캠페인 이름", "기간", "총비용", "평균 CPM", "구매완료 수"];
    expect(typeMismatch(gfa, "STORE_DAILY")).toContain("광고 보고서");
    expect(typeMismatch(gfa, "SA_CAMPAIGN_DAILY")).toContain("GFA");
    expect(typeMismatch(gfa, "GFA_CAMPAIGN_DAILY")).toBeNull();
    expect(typeMismatch(["날짜", "결제금액", "결제건수"], "GFA_CAMPAIGN_DAILY")).toContain("캠페인");
    expect(typeMismatch(["날짜", "결제금액", "결제건수"], "STORE_DAILY")).toBeNull();
  });
});

describe("스토어 파일: 방문수만 있어도 된다", () => {
  it("매출 칸 없이 유입수만 연결해도 읽고, 숫자 칸이 하나도 없으면 막는다", () => {
    const rows = [{ 날짜: "2026-12-01", 유입수: "120" }];
    const ok = parseRows(rows, store, { date: "날짜", visits: "유입수" });
    expect(ok.errors).toEqual([]);
    expect(ok.rows[0].values.visits).toBe("120");
    expect(parseRows(rows, store, { date: "날짜" }).errors[0].message).toContain("숫자 칸");
  });
});

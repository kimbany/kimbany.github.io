import { describe, expect, it } from "vitest";
import { type ChannelStatRow, analyzeChannels, isMaybePaid, isPaid, resolvePeriod } from "@/lib/analysis/channels";
import { autoMap, parsePeriod, parseRows, typeMismatch } from "@/lib/imports/parse";
import { reportType } from "@/lib/imports/report-types";

const r = (d: string, p: [string, string, string], visits: number, payments: number, sales: number, basis = "SESSION"): ChannelStatRow => {
  const [s, e = s] = d.split("~");
  return { periodStart: s, periodEnd: e, basis, path1: p[0], path2: p[1], path3: p[2], visits, payments, sales: String(sales) };
};
const ALL: [string, string, string] = ["전체", "전체", "전체"];
const SA: [string, string, string] = ["네이버 광고", "검색 광고", "쇼핑검색광고"];
const DIRECT: [string, string, string] = ["직유입", "-", "-"];
const CRITEO: [string, string, string] = ["네이버 외부", "ads.as.criteo.com", "-"];
const HOME: [string, string, string] = ["네이버 서비스", "스토어 내부", "스토어 홈"];

/** 하루치: 전체 = 경로 합 */
function day(d: string, ch: [[string, string, string], number, number, number][]) {
  const t = ch.reduce((a, [, v, p, s]) => [a[0] + v, a[1] + p, a[2] + s], [0, 0, 0]);
  return [r(d, ALL, t[0], t[1], t[2]), ...ch.map(([p, v, pay, s]) => r(d, p, v, pay, s))];
}

describe("업로드: 유입 경로별", () => {
  const def = reportType("STORE_CHANNEL")!;
  const headers = ["날짜", "경로(1단계)", "경로(2단계)", "경로(3단계)", "방문수", "상품결제건수", "판매금액(총)"];
  it("칸 자동 연결 · '전체' 줄도 저장 · 기간 줄은 기간 그대로", () => {
    const m = autoMap(headers, def);
    expect(m).toMatchObject({ date: "날짜", path1: "경로(1단계)", visits: "방문수", payments: "상품결제건수", sales: "판매금액(총)" });
    const rows = [
      { 날짜: "2026-11-18~2026-12-17", "경로(1단계)": "전체", "경로(2단계)": "전체", "경로(3단계)": "전체", 방문수: "7433", 상품결제건수: "230", "판매금액(총)": "5685080" },
      { 날짜: "2026-11-18", "경로(1단계)": "전체", "경로(2단계)": "전체", "경로(3단계)": "전체", 방문수: "224", 상품결제건수: "9", "판매금액(총)": "196150" },
      { 날짜: "2026-11-18", "경로(1단계)": "직유입", "경로(2단계)": "-", "경로(3단계)": "-", 방문수: "20", 상품결제건수: "0", "판매금액(총)": "0" },
      { 날짜: "2026-11-18", "경로(1단계)": "직유입", "경로(2단계)": "-", "경로(3단계)": "-", 방문수: "21", 상품결제건수: "0", "판매금액(총)": "0" },
    ];
    const p = parseRows(rows, def, m);
    expect(p.skipped).toBe(0);
    expect(p.rows.map((x) => x.values.date)).toEqual(["2026-11-18~2026-12-17", "2026-11-18", "2026-11-18"]);
    expect(p.errors).toHaveLength(1);
    expect(p.errors[0].message).toContain("날짜 · 경로");
    expect([p.periodStart, p.periodEnd]).toEqual(["2026-11-18", "2026-12-17"]);
    expect(typeMismatch(headers, "STORE_CHANNEL")).toBeNull();
    expect(typeMismatch(["날짜", "방문수"], "STORE_CHANNEL")).toContain("경로");
  });
  it("기간 읽기", () => {
    expect(parsePeriod("2026.12.03 ~ 2026.12.09")).toBe("2026-12-03~2026-12-09");
    expect(parsePeriod("2026-12-03")).toBe("2026-12-03");
    expect(parsePeriod("2026-12-09~2026-12-03")).toBeNull();
    expect(parsePeriod("어제")).toBeNull();
  });
});

describe("기간 찾기", () => {
  const rows = [
    ...day("2026-12-01", [[SA, 100, 2, 40000], [DIRECT, 50, 2, 50000]]),
    ...day("2026-12-02", [[SA, 120, 3, 60000], [DIRECT, 40, 1, 25000]]),
    r("2026-12-01~2026-12-02", ALL, 300, 7, 160000, "CUSTOMER"),
  ];
  it("하루 줄을 더한다 (모든 날이 있을 때)", () => {
    const p = resolvePeriod(rows, { start: "2026-12-01", end: "2026-12-02" }, "SESSION");
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.source).toBe("daily");
    expect(p.total.visits).toBe(310);
    expect(p.channels[0]).toMatchObject({ label: "네이버 광고 › 검색 광고 › 쇼핑검색광고", visits: 220, payments: 5, paid: true });
  });
  it("빠진 날이 있으면 계산하지 않는다", () => {
    const p = resolvePeriod(rows, { start: "2026-12-01", end: "2026-12-03" }, "SESSION");
    expect(p).toMatchObject({ ok: false, missingDays: ["2026-12-03"] });
  });
  it("같은 기간 합계 줄이 있으면 그대로 쓴다 (날짜별로 나누지 않음)", () => {
    const p = resolvePeriod(rows, { start: "2026-12-01", end: "2026-12-02" }, "CUSTOMER");
    expect(p.ok && p.source).toBe("range");
    expect(p.ok && p.total.visits).toBe(300);
    expect(resolvePeriod(rows, { start: "2026-12-01", end: "2026-12-01" }, "CUSTOMER").ok).toBe(false);
  });
  it("경로가 없는 기간 합계 한 줄보다 일별 경로별 합을 쓴다", () => {
    const withTotalOnly = [...rows, r("2026-12-01~2026-12-02", ALL, 310, 8, 175000)];
    const p = resolvePeriod(withTotalOnly, { start: "2026-12-01", end: "2026-12-02" }, "SESSION");
    expect(p.ok && p.source).toBe("daily");
    expect(p.ok && p.channels.length).toBe(2);
  });
  it("광고 경로 구분", () => {
    expect(isPaid({ path1: "네이버 광고", path2: "검색 광고", path3: "-" })).toBe(true);
    expect(isPaid({ path1: "네이버 외부", path2: "ads.as.criteo.com", path3: "-" })).toBe(false);
    expect(isMaybePaid({ path1: "네이버 외부", path2: "ads.as.criteo.com", path3: "-" })).toBe(true);
    expect(isMaybePaid({ path1: "네이버 외부", path2: "l.facebook.com", path3: "-" })).toBe(true);
    expect(isPaid({ path1: "직유입", path2: "-", path3: "-" })).toBe(false);
    expect(isPaid({ path1: "네이버 광고 외 마케팅채널", path2: "톡톡", path3: "-" })).toBe(false);
  });
});

describe("진단", () => {
  const W1 = { start: "2026-12-01", end: "2026-12-01" };
  const W2 = { start: "2026-12-02", end: "2026-12-02" };
  const run = (a: ReturnType<typeof day>, b: ReturnType<typeof day>, ads: Parameters<typeof analyzeChannels>[2] = []) => {
    const prev = resolvePeriod(a, W1, "SESSION");
    const cur = resolvePeriod(b, W2, "SESSION");
    if (!prev.ok || !cur.ok) throw new Error("no data");
    return analyzeChannels(cur, prev, ads);
  };

  it("모든 경로에서 같이 떨어지면 가게 쪽", () => {
    const a = run(
      day("2026-12-01", [[SA, 400, 20, 400000], [DIRECT, 200, 10, 250000], [HOME, 100, 6, 150000]]),
      day("2026-12-02", [[SA, 400, 10, 200000], [DIRECT, 200, 5, 125000], [HOME, 100, 3, 75000]]),
    );
    expect(a.findings[0]).toMatchObject({ level: "bad", title: "모든 경로에서 구매전환율이 같이 떨어졌어요" });
    expect(a.findings[0].conclusion).toContain("상세페이지");
  });

  it("광고 경로만 떨어지면 그 광고를 확인", () => {
    const a = run(
      day("2026-12-01", [[SA, 400, 20, 400000], [DIRECT, 300, 15, 300000], [HOME, 300, 15, 300000]]),
      day("2026-12-02", [[SA, 400, 14, 280000], [DIRECT, 300, 15, 300000], [HOME, 300, 15, 300000]]),
    );
    const f = a.findings.find((x) => x.title.startsWith("네이버 광고 › 검색 광고 › 쇼핑검색광고: 이 경로만"));
    expect(f?.level).toBe("bad");
    expect(f?.checked).toContain("5.0% → 3.5%");
    expect(a.findings.some((x) => x.title.includes("모든 경로"))).toBe(false);
  });

  it("광고로 들어왔는데 구매 0 · 많이 오는데 덜 삼 · 클릭 대비 방문 적음", () => {
    const a = run(
      day("2026-12-01", [[SA, 500, 25, 500000], [DIRECT, 300, 15, 300000], [CRITEO, 40, 0, 0]]),
      day("2026-12-02", [[SA, 500, 5, 100000], [DIRECT, 300, 30, 600000], [CRITEO, 60, 0, 0]]),
      [{ label: "네이버 검색광고", clicks: 1000, visits: 500 }],
    );
    const titles = a.findings.map((x) => `${x.level}:${x.title}`);
    expect(titles).toContain("warn:네이버 외부 › ads.as.criteo.com: 방문수 60인데 구매 0건");
    expect(titles).toContain("warn:네이버 광고 › 검색 광고 › 쇼핑검색광고: 많이 들어오는데 덜 사요");
    expect(titles).toContain("warn:네이버 검색광고: 광고 클릭에 비해 가게 방문이 적어요");
    expect(a.summary).toMatch(/^확인이 필요한 곳/);
    // 문제가 먼저
    expect(["bad", "warn"]).toContain(a.findings[0].level);
  });

  it("방문이 적은 경로는 판단하지 않는다", () => {
    const a = run(
      day("2026-12-01", [[SA, 500, 25, 500000], [CRITEO, 10, 0, 0]]),
      day("2026-12-02", [[SA, 500, 25, 500000], [CRITEO, 12, 0, 0]]),
    );
    expect(a.findings.some((x) => x.title.includes("criteo"))).toBe(false);
  });

  it("비교 기간 없이도 선택 기간만으로 본다", () => {
    const cur = resolvePeriod(day("2026-12-02", [[SA, 500, 25, 500000]]), W2, "SESSION");
    if (!cur.ok) throw new Error();
    const a = analyzeChannels(cur, null);
    expect(a.rows[0].prev).toBeNull();
    expect(a.total.cur?.cvr).toBe(5);
  });
});

describe("작은 숫자", () => {
  it("결제가 몇 건뿐인 경로는 전환율 변화로 판단하지 않는다 (3건 → 1건)", () => {
    const W1 = { start: "2026-12-01", end: "2026-12-01" };
    const W2 = { start: "2026-12-02", end: "2026-12-02" };
    const prev = resolvePeriod(day("2026-12-01", [[SA, 700, 20, 400000], [DIRECT, 210, 3, 60000]]), W1, "SESSION");
    const cur = resolvePeriod(day("2026-12-02", [[SA, 1200, 50, 1000000], [DIRECT, 200, 1, 20000]]), W2, "SESSION");
    if (!prev.ok || !cur.ok) throw new Error();
    const a = analyzeChannels(cur, prev);
    expect(a.findings.some((f) => f.title.startsWith("직유입: 이 경로만"))).toBe(false);
  });
});

describe("브랜드가 하는 외부 광고 설정", () => {
  const FB: [string, string, string] = ["네이버 외부", "l.facebook.com", "-"];
  const W = { start: "2026-12-02", end: "2026-12-02" };
  const cur = resolvePeriod(day("2026-12-02", [[SA, 500, 25, 500000], [FB, 60, 0, 0], [CRITEO, 50, 0, 0]]), W, "SESSION");
  if (!cur.ok) throw new Error();
  const find = (a: ReturnType<typeof analyzeChannels>, host: string) => a.findings.find((f) => f.title.includes(host));

  it("안 정했으면 '광고일 수 있음'", () => {
    const a = analyzeChannels(cur, null);
    expect(find(a, "facebook")?.level).toBe("warn");
    expect(a.rows.find((r) => r.label.includes("facebook"))).toMatchObject({ maybePaid: true, external: false, notAd: false });
  });
  it("메타 광고를 하는 브랜드(몽프루이)면 그 광고로 보고 확인 필요", () => {
    const a = analyzeChannels(cur, null, [], { externalAds: ["meta"] });
    const f = find(a, "facebook")!;
    expect(f.level).toBe("bad");
    expect(f.conclusion).toContain("메타");
    expect(f.conclusion).toContain("대행사");
    expect(a.rows.find((r) => r.label.includes("facebook"))).toMatchObject({ paid: true, external: true });
    // 크리테오는 안 한다고 했으니 공유로
    expect(find(a, "criteo")?.level).toBe("info");
  });
  it("외부 광고를 안 하는 브랜드(귤타민)면 공유로 보고 비용 없음", () => {
    const a = analyzeChannels(cur, null, [], { externalAds: [] });
    const f = find(a, "facebook")!;
    expect(f.level).toBe("info");
    expect(f.conclusion).toContain("비용은 들지 않아요");
    expect(a.rows.find((r) => r.label.includes("facebook"))).toMatchObject({ paid: false, maybePaid: false, notAd: true });
  });
});

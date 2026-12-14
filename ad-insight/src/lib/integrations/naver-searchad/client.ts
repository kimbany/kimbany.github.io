/**
 * 네이버 검색광고 API — 읽기 전용 클라이언트.
 *
 * 광고 운영에 영향을 주는 호출(입찰가 · 예산 · ON/OFF · 소재 변경)은 만들지 않는다.
 * 허용된 쓰기는 '보고서 생성 요청'(POST /stat-reports) 하나뿐이며, 광고 설정을 바꾸지 않는다.
 * 엔드포인트 · 필드는 공식 문서(naver.github.io/searchad-apidoc)에서 확인한 것만 쓴다.
 */
import { searchAdHeaders } from "./sign";

export const SEARCHAD_BASE = "https://api.searchad.naver.com";

export interface SearchAdCredential {
  apiKey: string;
  secretKey: string;
  customerId: string;
}

export class SearchAdError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryable: boolean,
  ) {
    super(message);
  }
}

/** 이 클라이언트가 부를 수 있는 (메서드, 경로) — 여기에 없는 호출은 거부한다 */
const ALLOWED: [string, RegExp][] = [
  ["GET", /^\/ncc\/campaigns(\/[\w-]+)?$/],
  ["GET", /^\/ncc\/adgroups(\/[\w-]+)?$/],
  ["GET", /^\/ncc\/keywords(\/[\w-]+)?$/],
  ["GET", /^\/ncc\/ads(\/[\w-]+)?$/],
  ["GET", /^\/stats$/],
  ["GET", /^\/stat-reports(\/[\w-]+)?$/],
  ["POST", /^\/stat-reports$/],
  ["GET", /^\/report-download$/],
];

export function isAllowedCall(method: string, path: string) {
  return ALLOWED.some(([m, re]) => m === method.toUpperCase() && re.test(path.split("?")[0]));
}

type Fetch = typeof fetch;

export class SearchAdClient {
  constructor(
    private cred: SearchAdCredential,
    private fetchImpl: Fetch = fetch,
  ) {}

  private async call<T>(method: "GET" | "POST", path: string, query?: Record<string, string | undefined>, body?: unknown): Promise<T> {
    if (!isAllowedCall(method, path)) throw new Error(`허용되지 않은 검색광고 API 호출: ${method} ${path}`);
    const qs = query ? new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => e[1] !== undefined)).toString() : "";
    const url = `${SEARCHAD_BASE}${path}${qs ? `?${qs}` : ""}`;
    const res = await this.fetchImpl(url, {
      method,
      headers: { ...searchAdHeaders(this.cred, method, path), ...(body ? { "Content-Type": "application/json; charset=UTF-8" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      // 응답 본문에 인증정보가 섞이지 않도록 길이만 제한해 보관
      throw new SearchAdError(`검색광고 API ${res.status}: ${text.slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500);
    }
    const ct = res.headers.get("content-type") ?? "";
    return (ct.includes("json") ? res.json() : res.text()) as Promise<T>;
  }

  campaigns(params: { campaignType?: string; baseSearchId?: string; recordSize?: number } = {}) {
    return this.call<SaCampaign[]>("GET", "/ncc/campaigns", { campaignType: params.campaignType, baseSearchId: params.baseSearchId, recordSize: params.recordSize?.toString() });
  }
  adgroups(nccCampaignId: string) {
    return this.call<SaAdgroup[]>("GET", "/ncc/adgroups", { nccCampaignId });
  }
  keywords(nccAdgroupId: string) {
    return this.call<SaKeyword[]>("GET", "/ncc/keywords", { nccAdgroupId });
  }
  ads(nccAdgroupId: string) {
    return this.call<unknown[]>("GET", "/ncc/ads", { nccAdgroupId });
  }

  /**
   * GET /stats — 기간 통계. ids 여러 개를 줄 때는 timeIncrement 가 allDays 만 된다 (문서 기준).
   * timeRange 는 KST 날짜 { since, until } (YYYY-MM-DD).
   */
  stats(p: { ids: string[]; fields: string[]; since: string; until: string; timeIncrement?: "1" | "allDays"; breakdown?: "pcMblTp" | "dayw" | "hh24" | "regnNo" }) {
    if (p.ids.length > 1 && p.timeIncrement === "1") throw new Error("ids 를 여러 개 줄 때는 timeIncrement=allDays 만 지원돼요");
    return this.call<{ data: Record<string, unknown>[] }>("GET", "/stats", {
      ...(p.ids.length === 1 ? { id: p.ids[0] } : { ids: p.ids.join(",") }),
      fields: JSON.stringify(p.fields),
      timeRange: JSON.stringify({ since: p.since, until: p.until }),
      timeIncrement: p.timeIncrement,
      breakdown: p.breakdown,
    });
  }

  /** 대용량 보고서 생성 요청 (광고 설정은 바꾸지 않음). statDt: YYYYMMDD */
  createStatReport(reportTp: StatReportType, statDt: string) {
    return this.call<SaStatReport>("POST", "/stat-reports", undefined, { reportTp, statDt });
  }
  statReport(reportJobId: string) {
    return this.call<SaStatReport>("GET", `/stat-reports/${reportJobId}`);
  }
  /** 보고서 파일(TSV) 내려받기. downloadUrl 의 쿼리를 그대로 쓰고, 서명 경로는 /report-download */
  async downloadReport(downloadUrl: string): Promise<string> {
    const u = new URL(downloadUrl);
    if (u.pathname !== "/report-download") throw new Error("예상하지 못한 보고서 주소예요");
    return this.call<string>("GET", "/report-download", Object.fromEntries(u.searchParams));
  }
}

export const STAT_FIELDS = ["impCnt", "clkCnt", "salesAmt", "ctr", "cpc", "ccnt", "convAmt", "ror"] as const;

export type StatReportType =
  | "AD"
  | "AD_DETAIL"
  | "AD_CONVERSION"
  | "AD_CONVERSION_DETAIL"
  | "ADEXTENSION"
  | "ADEXTENSION_CONVERSION"
  | "EXPKEYWORD"
  | "SHOPPINGKEYWORD_DETAIL"
  | "SHOPPINGKEYWORD_CONVERSION_DETAIL"
  | "CRITERION"
  | "CRITERION_CONVERSION";

export interface SaCampaign {
  nccCampaignId: string;
  name: string;
  campaignTp: string;
  status?: string;
  userLock?: boolean;
  dailyBudget?: number;
  useDailyBudget?: boolean;
}
export interface SaAdgroup {
  nccAdgroupId: string;
  nccCampaignId: string;
  name: string;
  status?: string;
}
export interface SaKeyword {
  nccKeywordId: string;
  nccAdgroupId: string;
  keyword: string;
  status?: string;
}
export interface SaStatReport {
  reportJobId: number | string;
  reportTp: string;
  statDt: string;
  status: "REGIST" | "RUNNING" | "BUILT" | "NONE" | "ERROR" | "WAITING" | "AGGREGATING";
  downloadUrl?: string;
}

/** /stats 응답 한 줄 → 저장용 숫자. salesAmt 는 부가세 포함 광고비 */
export function mapStatRow(r: Record<string, unknown>) {
  const n = (k: string) => (r[k] === undefined || r[k] === null ? "0" : String(r[k]));
  return {
    entityId: String(r.id ?? ""),
    impressions: BigInt(Math.round(Number(n("impCnt")))),
    clicks: BigInt(Math.round(Number(n("clkCnt")))),
    spend: n("salesAmt"),
    conversions: n("ccnt"),
    conversionRevenue: n("convAmt"),
  };
}

/**
 * 메타(페이스북 · 인스타그램) Marketing API — 읽기 전용 클라이언트.
 *
 * 광고를 바꾸는 호출(예산 · 입찰 · 켜고 끄기 · 소재)은 만들지 않는다. 허용 목록에 있는 것은
 * 광고 계정 성과 조회(GET /act_{id}/insights) 하나뿐이다.
 * 공식 문서에서 확인한 것만 쓴다 (docs/API_INTEGRATION.md 의 '메타' 부분):
 * - developers.facebook.com/docs/marketing-api/reference/ad-account/insights
 * - 필드: campaign_id, campaign_name, spend, impressions, clicks, inline_link_clicks, actions, action_values, account_currency, date_start, date_stop
 * - time_range {since, until} (until 포함), time_increment=1 (하루 한 줄), level=campaign
 * - appsecret_proof = HMAC-SHA256(access_token, app_secret) (앱 시크릿을 넣었을 때)
 */
import { createHmac } from "node:crypto";

export const META_API_VERSION = "v27.0";
export const META_BASE = "https://graph.facebook.com";

export interface MetaCredential {
  /** act_ 로 시작하는 광고 계정 ID (숫자만 넣어도 됨) */
  adAccountId: string;
  /** 시스템 사용자 토큰 (ads_read) */
  accessToken: string;
  /** 앱 시크릿 (선택). 있으면 appsecret_proof 를 붙인다 */
  appSecret?: string;
}

export class MetaError extends Error {
  constructor(
    message: string,
    public status: number,
    public retryable: boolean,
  ) {
    super(message);
  }
}

export const normalizeAccountId = (id: string) => {
  const digits = id.trim().replace(/^act_/i, "");
  if (!/^\d{5,25}$/.test(digits)) throw new MetaError("광고 계정 ID 는 숫자예요 (예: act_1234567890 또는 1234567890)", 400, false);
  return `act_${digits}`;
};

/** 이 클라이언트가 부를 수 있는 (메서드, 경로). 여기에 없는 호출은 거부한다 */
const ALLOWED: [string, RegExp][] = [["GET", /^\/v\d+\.\d+\/act_\d+\/insights$/]];
export function isAllowedCall(method: string, path: string) {
  return ALLOWED.some(([m, re]) => m === method.toUpperCase() && re.test(path.split("?")[0]));
}

export const INSIGHT_FIELDS = [
  "campaign_id",
  "campaign_name",
  "spend",
  "impressions",
  "clicks",
  "inline_link_clicks",
  "actions",
  "action_values",
  "account_currency",
  "date_start",
  "date_stop",
] as const;

/** 광고 단위 (상품별 확인용: 광고 이름에 상품명이 들어 있음) */
export const AD_INSIGHT_FIELDS = ["ad_id", "ad_name", ...INSIGHT_FIELDS] as const;

export interface ActionStat {
  action_type: string;
  /** 기본 기여 기간(광고 세트 설정, 보통 클릭 후 7일 + 조회 후 1일)의 값 */
  value: string;
  /** action_attribution_windows 로 요청했을 때만: 클릭 후 7일 · 조회 후 1일 값 */
  "7d_click"?: string;
  "1d_view"?: string;
}

/** 구매를 나눠 받을 기여 기간 (메타 문서: default = ["7d_click","1d_view"]) */
export const ATTRIBUTION_WINDOWS = ["7d_click", "1d_view"] as const;
export interface InsightRow {
  ad_id?: string;
  ad_name?: string;
  campaign_id?: string;
  campaign_name?: string;
  spend?: string;
  impressions?: string;
  clicks?: string;
  inline_link_clicks?: string;
  actions?: ActionStat[];
  action_values?: ActionStat[];
  account_currency?: string;
  date_start: string;
  date_stop: string;
}
interface InsightPage {
  data?: InsightRow[];
  paging?: { cursors?: { before?: string; after?: string }; next?: string };
}

/**
 * 구매로 볼 action_type. 메타 문서는 어느 것을 권하지 않아서, 광고 관리자 '구매' 열에 가까운 묶음(omni_purchase)을 먼저 쓰고,
 * 없으면 픽셀 구매(웹사이트) → purchase 순으로 쓴다. 어떤 것을 썼는지 attributionNote 에 남긴다.
 */
export const PURCHASE_TYPES = ["omni_purchase", "offsite_conversion.fb_pixel_purchase", "purchase"] as const;

export function pickPurchase(actions: ActionStat[] | undefined, values: ActionStat[] | undefined) {
  for (const t of PURCHASE_TYPES) {
    const a = actions?.find((x) => x.action_type === t);
    const v = values?.find((x) => x.action_type === t);
    if (a || v) {
      // 메타는 0 인 기간 칸을 빼고 준다 (예: 보기만 한 구매가 없으면 1d_view 가 없음) → 한 칸이라도 있으면 없는 칸은 0.
      // 구매가 있는데 기간 칸이 하나도 없을 때만 '모름'(null)으로 둔다.
      const keyed = (x: ActionStat | undefined) => !!x && (x["7d_click"] !== undefined || x["1d_view"] !== undefined);
      const nonzero = (x: ActionStat | undefined) => !!x && Number(x.value) !== 0;
      const ok = (keyed(a) || !nonzero(a)) && (keyed(v) || !nonzero(v));
      const get = (x: ActionStat | undefined, k: "7d_click" | "1d_view") => x?.[k] ?? "0";
      const split = [get(a, "7d_click"), get(v, "7d_click"), get(a, "1d_view"), get(v, "1d_view")];
      return {
        type: t,
        count: a?.value ?? "0",
        value: v?.value ?? "0",
        click: ok ? { count: split[0]!, value: split[1]! } : null,
        view: ok ? { count: split[2]!, value: split[3]! } : null,
      };
    }
  }
  // 구매가 없는 날: 나눠도 둘 다 0
  return { type: null, count: "0", value: "0", click: { count: "0", value: "0" }, view: { count: "0", value: "0" } };
}

const num = (s: string | undefined) => (s && /^-?\d+(\.\d+)?$/.test(s) ? s : "0");

/** 한 줄(캠페인 · 하루)을 저장할 모양으로. 클릭은 '링크 클릭'(가게로 넘어간 클릭)을 쓴다 */
export function mapInsightRow(r: InsightRow) {
  const p = pickPurchase(r.actions, r.action_values);
  return {
    date: r.date_start,
    entityId: r.campaign_id ?? "account",
    entityName: r.campaign_name ?? "(캠페인 이름 없음)",
    spend: num(r.spend),
    impressions: BigInt(num(r.impressions).split(".")[0]),
    clicks: BigInt(num(r.inline_link_clicks ?? r.clicks).split(".")[0]),
    conversions: num(p.count),
    conversionRevenue: num(p.value),
    purchaseType: p.type,
    clickConversions: p.click ? num(p.click.count) : null,
    clickRevenue: p.click ? num(p.click.value) : null,
    viewConversions: p.view ? num(p.view.count) : null,
    viewRevenue: p.view ? num(p.view.value) : null,
    currency: r.account_currency ?? null,
  };
}

type Fetch = typeof fetch;

export class MetaAdsClient {
  readonly accountId: string;
  constructor(
    private cred: MetaCredential,
    private fetchImpl: Fetch = fetch,
  ) {
    this.accountId = normalizeAccountId(cred.adAccountId);
  }

  private hide(text: string) {
    for (const v of [this.cred.accessToken, this.cred.appSecret]) if (v) text = text.split(v).join("(가림)");
    return text;
  }

  private async get<T>(path: string, query: Record<string, string>): Promise<T> {
    if (!isAllowedCall("GET", path)) throw new Error(`허용되지 않은 메타 API 호출: GET ${path}`);
    const q = new URLSearchParams({ ...query, access_token: this.cred.accessToken });
    if (this.cred.appSecret) q.set("appsecret_proof", createHmac("sha256", this.cred.appSecret).update(this.cred.accessToken).digest("hex"));
    const res = await this.fetchImpl(`${META_BASE}${path}?${q.toString()}`, { method: "GET" });
    const text = await res.text();
    let body: { error?: { code?: number; error_subcode?: number; message?: string } } & T;
    try {
      body = JSON.parse(text);
    } catch {
      throw new MetaError(`메타 API ${res.status}: ${this.hide(text).slice(0, 200)}`, res.status, res.status >= 500);
    }
    if (!res.ok || body.error) {
      const e = body.error ?? {};
      const code = e.code ?? 0;
      // 17 · 613 · 4 · 80000 번대: 호출 한도 → 잠시 뒤 다시. 190: 토큰 문제. 10 · 200 번대: 권한 문제
      const throttled = [4, 17, 613].includes(code) || (code >= 80000 && code < 80100) || res.status === 429;
      const hint =
        code === 190
          ? "토큰이 만료됐거나 잘못됐어요. 비즈니스 설정 › 시스템 사용자에서 토큰을 다시 만들어 넣어 주세요. "
          : code === 10 || (code >= 200 && code < 300)
            ? "권한이 없어요. 시스템 사용자에게 이 광고 계정이 '성과 보기(ANALYZE)' 이상으로 연결됐는지, 토큰에 ads_read 가 있는지 확인해 주세요. "
            : code === 100
              ? "광고 계정 ID 를 확인해 주세요. "
              : throttled
                ? "메타 호출 한도에 걸렸어요. 잠시 뒤 자동으로 다시 해요. "
                : "";
      throw new MetaError(`${hint}메타 API ${res.status} (code ${code}): ${this.hide(e.message ?? text).slice(0, 200)}`, res.status, throttled || res.status >= 500);
    }
    return body as T;
  }

  /** 캠페인별 하루 성과 (since ~ until, until 포함). 여러 쪽이면 after 커서로 끝까지 */
  dailyCampaignInsights(since: string, until: string): Promise<InsightRow[]> {
    return this.dailyInsights("campaign", since, until);
  }

  /** 광고별 하루 성과 (같은 insights 조회, level=ad) */
  dailyAdInsights(since: string, until: string): Promise<InsightRow[]> {
    return this.dailyInsights("ad", since, until);
  }

  private async dailyInsights(level: "campaign" | "ad", since: string, until: string): Promise<InsightRow[]> {
    const path = `/${META_API_VERSION}/${this.accountId}/insights`;
    const base = {
      level,
      time_range: JSON.stringify({ since, until }),
      time_increment: "1",
      fields: (level === "ad" ? AD_INSIGHT_FIELDS : INSIGHT_FIELDS).join(","),
      // 구매를 '클릭 후 7일' · '조회 후 1일'로 나눠 받는다. 각 값의 value 는 그대로 기본 기여 기간 값
      action_attribution_windows: JSON.stringify(ATTRIBUTION_WINDOWS),
      limit: "500",
    };
    const out: InsightRow[] = [];
    let after: string | undefined;
    for (let page = 0; page < 50; page++) {
      const r = await this.get<InsightPage>(path, after ? { ...base, after } : base);
      out.push(...(r.data ?? []));
      after = r.paging?.next ? r.paging.cursors?.after : undefined;
      if (!after) break;
    }
    return out;
  }

  /** 연결 확인: 최근 7일 계정 전체 광고비 · 통화 (읽기 1번) */
  async accountCheck(since: string, until: string) {
    const r = await this.get<InsightPage>(`/${META_API_VERSION}/${this.accountId}/insights`, {
      level: "account",
      time_range: JSON.stringify({ since, until }),
      fields: "spend,account_currency",
    });
    const row = r.data?.[0];
    return { spend: row?.spend ?? "0", currency: row?.account_currency ?? null };
  }
}

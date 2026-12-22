/**
 * 카페24 — 읽기 전용 클라이언트 (몽프루이 자사몰).
 *
 * 공식 문서 (docs/API_INTEGRATION.md 의 '카페24' 부분):
 * - OAuth 2.0: GET https://{mall_id}.cafe24api.com/api/v2/oauth/authorize (브라우저), POST .../api/v2/oauth/token (Basic client_id:client_secret)
 *   access token 2시간, refresh token 2주 · 쓸 때마다 새 것으로 바뀜(이전 것은 폐기)
 * - 주문 목록: GET /api/v2/admin/orders (scope mall.read_order, date_type=pay_date, 한 번에 3개월 미만, limit ≤ 1000, offset ≤ 15000)
 * - 방문자: GET https://ca-api.cafe24data.com/visitors/view (scope mall.read_analytics, 베타)
 *
 * 주문을 바꾸거나 상품을 고치는 호출은 만들지 않는다 (허용 목록).
 * 주문 응답에는 구매자 정보가 섞여 오지만, 저장하지 않고 날짜별 합계만 만든다 (aggregateCafe24Orders).
 */
import { D, type Decimal } from "@/lib/calc/decimal";

export const CAFE24_ANALYTICS_BASE = "https://ca-api.cafe24data.com";
export const CAFE24_SCOPES = ["mall.read_order", "mall.read_analytics"] as const;

export interface Cafe24Tokens {
  accessToken: string;
  refreshToken: string;
  /** access token 만료 시각 (ISO) */
  expiresAt: string;
  refreshExpiresAt: string;
}
export interface Cafe24Credential {
  mallId: string;
  clientId: string;
  clientSecret: string;
  tokens?: Cafe24Tokens | null;
}

export class Cafe24Error extends Error {
  constructor(
    message: string,
    public status: number,
    public retryable: boolean,
  ) {
    super(message);
  }
}

export const isValidMallId = (s: string) => /^[a-z0-9][a-z0-9-]{1,49}$/.test(s);
export const mallBase = (mallId: string) => {
  if (!isValidMallId(mallId)) throw new Cafe24Error("쇼핑몰 ID 를 확인해 주세요 (영문 소문자 · 숫자)", 400, false);
  return `https://${mallId}.cafe24api.com`;
};

/** 이 클라이언트가 부를 수 있는 (메서드, 호스트 종류, 경로) */
const ALLOWED: [string, "mall" | "analytics", RegExp][] = [
  ["POST", "mall", /^\/api\/v2\/oauth\/token$/],
  ["GET", "mall", /^\/api\/v2\/admin\/orders$/],
  ["GET", "analytics", /^\/visitors\/view$/],
];
export function isAllowedCall(method: string, host: "mall" | "analytics", path: string) {
  return ALLOWED.some(([m, h, re]) => m === method.toUpperCase() && h === host && re.test(path.split("?")[0]));
}

/** 브라우저로 보낼 로그인(동의) 주소. state 는 위조 방지용 임의 값 */
export function authorizeUrl(mallId: string, clientId: string, redirectUri: string, state: string) {
  const u = new URL(`${mallBase(mallId)}/api/v2/oauth/authorize`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("state", state);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("scope", CAFE24_SCOPES.join(" "));
  return u.toString();
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  refresh_token_expires_at: string;
  mall_id?: string;
  scopes?: string[];
}
const toTokens = (r: TokenResponse): Cafe24Tokens => ({
  accessToken: r.access_token,
  refreshToken: r.refresh_token,
  expiresAt: r.expires_at,
  refreshExpiresAt: r.refresh_token_expires_at,
});

/** 카페24 만료 시각은 시간대 표시 없이 온다 (예: 2021-03-01T14:00:00.000) → 한국 시간으로 본다 */
export function cafe24Time(s: string): number {
  return /[zZ]|[+-]\d\d:?\d\d$/.test(s) ? Date.parse(s) : Date.parse(`${s}+09:00`);
}

/** '2026-12-01T10:12:00+09:00' 같은 값을 한국 날짜(YYYY-MM-DD)로 */
export function seoulDay(s: string): string | null {
  const t = cafe24Time(s.replace(" ", "T"));
  if (Number.isNaN(t)) return null;
  return new Date(t + 9 * 3600_000).toISOString().slice(0, 10);
}

type Fetch = typeof fetch;

export class Cafe24Client {
  private tokens: Cafe24Tokens | null;
  constructor(
    private cred: Cafe24Credential,
    /** 토큰이 새로 나오면 바로 저장해야 한다 (refresh token 이 바뀌고 이전 것은 못 씀) */
    private onTokens: (t: Cafe24Tokens) => Promise<void>,
    private fetchImpl: Fetch = fetch,
    private now: () => number = Date.now,
  ) {
    this.tokens = cred.tokens ?? null;
  }

  private hide(text: string) {
    for (const v of [this.cred.clientSecret, this.tokens?.accessToken, this.tokens?.refreshToken]) if (v) text = text.split(v).join("(가림)");
    return text;
  }

  private async tokenRequest(body: Record<string, string>) {
    const path = "/api/v2/oauth/token";
    if (!isAllowedCall("POST", "mall", path)) throw new Error("허용되지 않은 카페24 호출");
    const res = await this.fetchImpl(`${mallBase(this.cred.mallId)}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.cred.clientId}:${this.cred.clientSecret}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(body).toString(),
    });
    const text = await res.text();
    if (!res.ok) {
      const hint =
        res.status === 400 || res.status === 401
          ? body.grant_type === "refresh_token"
            ? "카페24 연결이 풀렸어요 (2주 넘게 수집이 멈췄거나 앱 권한이 바뀜). 설정에서 '카페24 로그인으로 연결'을 다시 눌러 주세요. "
            : "Client ID · Secret 또는 Redirect URI 가 개발자센터에 적은 값과 같은지 확인해 주세요. "
          : "";
      throw new Cafe24Error(`${hint}카페24 토큰 ${res.status}: ${this.hide(text).slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500);
    }
    const t = toTokens(JSON.parse(text) as TokenResponse);
    this.tokens = t;
    await this.onTokens(t);
    return t;
  }

  /** 로그인 후 받은 code(1분 유효)로 토큰 받기 */
  exchangeCode(code: string, redirectUri: string) {
    return this.tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri });
  }

  /** 만료 5분 전이면 새로 받는다 */
  private async accessToken(): Promise<string> {
    const t = this.tokens;
    if (!t) throw new Cafe24Error("아직 카페24 로그인 연결을 하지 않았어요. 설정에서 '카페24 로그인으로 연결'을 눌러 주세요.", 401, false);
    if (cafe24Time(t.expiresAt) - this.now() > 5 * 60_000) return t.accessToken;
    if (cafe24Time(t.refreshExpiresAt) <= this.now())
      throw new Cafe24Error("카페24 연결이 2주 넘게 쓰이지 않아 풀렸어요. 설정에서 '카페24 로그인으로 연결'을 다시 눌러 주세요.", 401, false);
    return (await this.tokenRequest({ grant_type: "refresh_token", refresh_token: t.refreshToken })).accessToken;
  }

  private async get<T>(host: "mall" | "analytics", path: string, query: Record<string, string>): Promise<T> {
    if (!isAllowedCall("GET", host, path)) throw new Error(`허용되지 않은 카페24 호출: GET ${path}`);
    const base = host === "mall" ? mallBase(this.cred.mallId) : CAFE24_ANALYTICS_BASE;
    const url = `${base}${path}?${new URLSearchParams(query).toString()}`;
    const token = await this.accessToken();
    const version = process.env.CAFE24_API_VERSION;
    const call = (auth: string) =>
      this.fetchImpl(url, { method: "GET", headers: { Authorization: auth, "Content-Type": "application/json", ...(version ? { "X-Cafe24-Api-Version": version } : {}) } });
    let res = await call(`Bearer ${token}`);
    // 애널리틱스 문서 예시는 'Basic {access_token}' 으로 적혀 있어, Bearer 가 거절되면 한 번만 그 방식으로 다시 해 본다
    if (res.status === 401 && host === "analytics") res = await call(`Basic ${token}`);
    const text = await res.text();
    if (!res.ok) {
      const hint =
        res.status === 403
          ? "권한이 없어요. 개발자센터 앱의 권한에 주문 읽기 · 접속통계 읽기가 있는지, 로그인 연결 때 동의했는지 확인해 주세요. "
          : res.status === 401
            ? "카페24 인증이 거절됐어요. 설정에서 '카페24 로그인으로 연결'을 다시 눌러 주세요. "
            : res.status === 429
              ? "카페24 호출 한도에 걸렸어요. 잠시 뒤 자동으로 다시 해요. "
              : "";
      throw new Cafe24Error(`${hint}카페24 ${res.status}: ${this.hide(text).slice(0, 200)}`, res.status, res.status === 429 || res.status >= 500);
    }
    return JSON.parse(text) as T;
  }

  /** 결제일 기준 주문 (start~end 포함, 3개월 미만). 1000건씩 끝까지 */
  async paidOrders(start: string, end: string): Promise<Cafe24Order[]> {
    const out: Cafe24Order[] = [];
    for (let offset = 0; offset <= 15000; offset += 1000) {
      const r = await this.get<{ orders?: Cafe24Order[] }>("mall", "/api/v2/admin/orders", {
        shop_no: "1",
        date_type: "pay_date",
        start_date: start,
        end_date: end,
        limit: "1000",
        offset: String(offset),
      });
      const page = r.orders ?? [];
      out.push(...page);
      if (page.length < 1000) return out;
    }
    throw new Cafe24Error(`${start}~${end} 주문이 16,000건이 넘어 한 번에 받을 수 없어요. 기간을 나눠서 받아야 해요.`, 400, false);
  }

  /** 날짜별 방문자 수 (카페24 애널리틱스, 베타) */
  async dailyVisits(start: string, end: string): Promise<{ date: string; visits: number }[]> {
    const r = await this.get<Record<string, unknown>>("analytics", "/visitors/view", {
      mall_id: this.cred.mallId,
      shop_no: "1",
      start_date: start,
      end_date: end,
      device_type: "total",
      format_type: "day",
    });
    return parseVisits(r);
  }
}

/**
 * 애널리틱스 응답에서 날짜 · 방문자수를 꺼낸다. 문서에 응답을 감싸는 이름이 나와 있지 않아(예시는 리소스 이름으로 감쌈),
 * date 와 visit_count 가 있는 줄을 찾아 쓴다. 없으면 빈 목록.
 */
export function parseVisits(r: Record<string, unknown>): { date: string; visits: number }[] {
  const rows: unknown[] = [];
  for (const v of Object.values(r ?? {})) {
    if (Array.isArray(v)) rows.push(...v);
    else if (v && typeof v === "object") rows.push(v);
  }
  const out = new Map<string, number>();
  for (const x of rows) {
    const o = x as { date?: unknown; visit_count?: unknown };
    if (typeof o?.date !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(o.date)) continue;
    const n = Number(o.visit_count);
    if (!Number.isFinite(n) || n < 0) continue;
    const d = o.date.slice(0, 10);
    out.set(d, (out.get(d) ?? 0) + Math.round(n));
  }
  return [...out].map(([date, visits]) => ({ date, visits })).sort((a, b) => a.date.localeCompare(b.date));
}

/** 주문 목록에서 쓰는 칸만 (나머지 — 구매자 이름 · 이메일 · 회원 ID 등 — 은 읽지도 저장하지도 않음) */
export interface Cafe24Order {
  order_id?: string;
  payment_date?: string | null;
  paid?: string;
  canceled?: string;
  payment_amount?: string | null;
  initial_order_amount?: { payment_amount?: string | null } | null;
  actual_order_amount?: { payment_amount?: string | null } | null;
}

const money = (s: string | null | undefined): Decimal | null => (s != null && /^-?\d+(\.\d+)?$/.test(String(s)) ? D(String(s)) : null);

export interface Cafe24Day {
  date: string;
  gross: Decimal;
  refund: Decimal;
  net: Decimal;
  orders: number;
}

/**
 * 결제일 기준 하루 합계.
 * - 결제금액(총) = 주문할 때 결제한 금액(최초 주문 금액의 결제금액)
 * - 환불 = 최초 결제금액 − 지금 결제금액 (취소 · 반품으로 줄어든 만큼)
 * - 주문수 = 결제된 주문 수 (결제 여부 T · M)
 * 적립금 · 예치금으로 낸 금액은 결제금액에 들어가지 않는다 (카페24 payment_amount 기준).
 */
export function aggregateCafe24Orders(orders: Cafe24Order[], days: string[]): Cafe24Day[] {
  const map = new Map(days.map((d) => [d, { date: d, gross: D(0), refund: D(0), net: D(0), orders: 0 }]));
  const seen = new Set<string>();
  for (const o of orders) {
    if (o.paid !== "T" && o.paid !== "M") continue;
    if (o.order_id) {
      if (seen.has(o.order_id)) continue;
      seen.add(o.order_id);
    }
    const day = o.payment_date ? seoulDay(o.payment_date) : null;
    const row = day ? map.get(day) : undefined;
    if (!row) continue;
    const initial = money(o.initial_order_amount?.payment_amount) ?? money(o.payment_amount) ?? D(0);
    const actual = money(o.actual_order_amount?.payment_amount) ?? money(o.payment_amount) ?? initial;
    const refund = initial.minus(actual);
    row.gross = row.gross.plus(initial);
    row.refund = row.refund.plus(refund.gt(0) ? refund : D(0));
    row.orders += 1;
  }
  for (const r of map.values()) r.net = r.gross.minus(r.refund);
  return [...map.values()];
}

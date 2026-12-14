/**
 * 네이버 커머스 API (스마트스토어) — 읽기 전용 클라이언트.
 * 토큰: POST /v1/oauth2/token, client_secret_sign = base64( bcrypt( `${clientId}_${timestamp}`, clientSecret ) ).
 * 주문 · 상품 '조회'만 한다. 주문 상태 변경 · 발송 처리 · 상품 수정은 만들지 않는다.
 * 고객 이름 · 연락처 · 주소는 저장하지 않는다 (toSafeOrder 참고).
 */
import bcrypt from "bcryptjs";

export const COMMERCE_BASE = "https://api.commerce.naver.com/external";

export interface CommerceCredential {
  clientId: string;
  clientSecret: string;
  /** SELF(내 스토어) 또는 SELLER(판매자 계정 지정) */
  type?: "SELF" | "SELLER";
  accountId?: string;
}

export class CommerceError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string | undefined,
    public retryable: boolean,
  ) {
    super(message);
  }
}

export function commerceSecretSign(clientId: string, clientSecret: string, timestamp: number): string {
  const hashed = bcrypt.hashSync(`${clientId}_${timestamp}`, clientSecret);
  return Buffer.from(hashed, "utf-8").toString("base64");
}

type Fetch = typeof fetch;

export class CommerceClient {
  private token: { value: string; expiresAt: number } | null = null;
  constructor(
    private cred: CommerceCredential,
    private fetchImpl: Fetch = fetch,
  ) {}

  async getToken(force = false): Promise<string> {
    if (!force && this.token && this.token.expiresAt > Date.now() + 60_000) return this.token.value;
    const ts = Date.now();
    const body = new URLSearchParams({
      client_id: this.cred.clientId,
      timestamp: String(ts),
      grant_type: "client_credentials",
      client_secret_sign: commerceSecretSign(this.cred.clientId, this.cred.clientSecret, ts),
      type: this.cred.type ?? "SELF",
      ...(this.cred.accountId ? { account_id: this.cred.accountId } : {}),
    });
    const res = await this.fetchImpl(`${COMMERCE_BASE}/v1/oauth2/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    if (!res.ok) throw new CommerceError(`커머스 API 토큰 발급 실패 (${res.status})`, res.status, undefined, res.status >= 500 || res.status === 429);
    const j = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: j.access_token, expiresAt: Date.now() + j.expires_in * 1000 };
    return j.access_token;
  }

  // 호출 제한(429 GW.RATE_LIMIT)을 피하려고 호출 사이에 간격을 두고, 429 면 잠깐 쉬었다 다시 시도한다.
  private lastCallAt = 0;
  private async pace() {
    const gap = Number(process.env.COMMERCE_MIN_GAP_MS ?? 600);
    const wait = this.lastCallAt + gap - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    this.lastCallAt = Date.now();
  }

  private async call<T>(method: "GET" | "POST", path: string, query?: Record<string, string | undefined>, body?: unknown, retried = false, limited = 0): Promise<T> {
    const qs = query ? new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => e[1] !== undefined)).toString() : "";
    await this.pace();
    const res = await this.fetchImpl(`${COMMERCE_BASE}${path}${qs ? `?${qs}` : ""}`, {
      method,
      headers: { Authorization: `Bearer ${await this.getToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401 && !retried) {
      await this.getToken(true);
      return this.call<T>(method, path, query, body, true, limited);
    }
    if (res.status === 429 && limited < 4) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** limited));
      return this.call<T>(method, path, query, body, retried, limited + 1);
    }
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      throw new CommerceError(`커머스 API ${res.status} ${j.code ?? ""}`.trim(), res.status, j.code, res.status === 429 || res.status >= 500);
    }
    return res.json() as Promise<T>;
  }

  /** 변경된 상품주문 목록. lastChangedTo 생략 시 From + 24시간. limitCount 최대 300 */
  lastChangedStatuses(p: { lastChangedFrom: string; lastChangedTo?: string; moreSequence?: string; limitCount?: number }) {
    return this.call<{ data?: { lastChangeStatuses?: { productOrderId: string; lastChangedDate: string; productOrderStatus?: string }[]; more?: { moreFrom: string; moreSequence: string } } }>(
      "GET",
      "/v1/pay-order/seller/product-orders/last-changed-statuses",
      { lastChangedFrom: p.lastChangedFrom, lastChangedTo: p.lastChangedTo, moreSequence: p.moreSequence, limitCount: p.limitCount ? String(Math.min(300, p.limitCount)) : undefined },
    );
  }

  /** 상품주문 상세 (최대 300건) */
  queryProductOrders(productOrderIds: string[]) {
    if (productOrderIds.length > 300) throw new Error("한 번에 300건까지 조회할 수 있어요");
    return this.call<{ data?: Record<string, unknown>[] }>("POST", "/v1/pay-order/seller/product-orders/query", undefined, { productOrderIds });
  }

  /** 상품 목록 조회 (size 최대 500) */
  searchProducts(page = 1, size = 100) {
    return this.call<{ contents?: Record<string, unknown>[]; totalElements?: number }>("POST", "/v1/products/search", undefined, { page, size: Math.min(500, size) });
  }
}

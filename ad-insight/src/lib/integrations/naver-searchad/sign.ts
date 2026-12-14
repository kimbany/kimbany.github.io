/**
 * 네이버 검색광고 API 서명 (공식 문서 기준).
 * X-Signature = base64( HMAC-SHA256( secretKey, `${timestamp}.${METHOD}.${uri}` ) ), uri 는 쿼리스트링을 뺀 경로.
 */
import { createHmac } from "node:crypto";

export function signSearchAd(secretKey: string, timestamp: string, method: string, uri: string): string {
  const path = uri.split("?")[0];
  return createHmac("sha256", secretKey).update(`${timestamp}.${method.toUpperCase()}.${path}`).digest("base64");
}

export function searchAdHeaders(c: { apiKey: string; secretKey: string; customerId: string }, method: string, uri: string, now = Date.now()) {
  const ts = String(now);
  return {
    "X-Timestamp": ts,
    "X-API-KEY": c.apiKey,
    "X-Customer": c.customerId,
    "X-Signature": signSearchAd(c.secretKey, ts, method, uri),
  };
}

/**
 * API 인증정보 암호화 (AES-256-GCM). 키는 CREDENTIAL_ENCRYPTION_KEY(base64 32바이트) 환경변수.
 * 암호문 형식: v1:<iv b64>:<tag b64>:<data b64>
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

function getKey(raw = process.env.CREDENTIAL_ENCRYPTION_KEY): Buffer {
  if (!raw) throw new Error("CREDENTIAL_ENCRYPTION_KEY 환경변수가 필요합니다.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("CREDENTIAL_ENCRYPTION_KEY 는 base64 로 인코딩한 32바이트여야 합니다.");
  return key;
}

export function encryptSecret(plain: string, rawKey?: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", getKey(rawKey), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decryptSecret(token: string, rawKey?: string): string {
  const [v, iv, tag, data] = token.split(":");
  if (v !== "v1") throw new Error("알 수 없는 암호문 형식");
  const d = createDecipheriv("aes-256-gcm", getKey(rawKey), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}

/** 개인 식별자 가명처리 (되돌릴 수 없음). 재구매 분석용. */
export function pseudonymize(value: string, rawKey?: string): string {
  return createHmac("sha256", getKey(rawKey)).update(`pii:${value}`).digest("hex").slice(0, 32);
}

/** 화면 표시용 마스킹: abcd****wxyz */
export function mask(value: string): string {
  if (value.length <= 8) return "*".repeat(value.length);
  return `${value.slice(0, 4)}${"*".repeat(Math.min(8, value.length - 8))}${value.slice(-4)}`;
}

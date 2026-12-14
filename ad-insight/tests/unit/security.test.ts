import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret, mask, pseudonymize } from "@/lib/security/crypto";
import { excelSafe, redact, stripPii } from "@/lib/security/sanitize";
import { filterAllowedBrands } from "@/lib/auth/access";

const key = randomBytes(32).toString("base64");

describe("보안", () => {
  it("인증정보 암복호화 왕복, 다른 키로는 실패", () => {
    const enc = encryptSecret('{"secretKey":"abc"}', key);
    expect(enc).not.toContain("abc");
    expect(decryptSecret(enc, key)).toBe('{"secretKey":"abc"}');
    expect(() => decryptSecret(enc, randomBytes(32).toString("base64"))).toThrow();
  });
  it("가명처리는 같은 입력에 같은 값, 원문 미포함", () => {
    expect(pseudonymize("홍길동", key)).toBe(pseudonymize("홍길동", key));
    expect(pseudonymize("홍길동", key)).not.toContain("홍길동");
  });
  it("마스킹", () => expect(mask("0123456789abcdef")).toBe("0123********cdef"));
  it("로그 민감정보 제거", () => {
    expect(redact({ customerId: "1", secretKey: "x", nested: { apiLicense: "y" } })).toEqual({
      customerId: "1",
      secretKey: "[REDACTED]",
      nested: { apiLicense: "[REDACTED]" },
    });
  });
  it("엑셀 수식 삽입 방지", () => {
    expect(excelSafe("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(excelSafe("-1+1")).toBe("'-1+1");
    expect(excelSafe(123)).toBe(123);
  });
  it("PII 제거", () => expect(stripPii("연락 010-1234-5678 a@b.com")).toBe("연락 [전화번호] [이메일]"));
});

describe("브랜드 권한 격리", () => {
  it("지정 브랜드만", () => expect(filterAllowedBrands(["monfruit", "gyultamin"], ["gyultamin"])).toEqual(["gyultamin"]));
  it("지정이 없으면 조직 전체", () => expect(filterAllowedBrands(["monfruit", "gyultamin"], [])).toEqual(["monfruit", "gyultamin"]));
  it("다른 조직 브랜드 id 는 무시", () => expect(filterAllowedBrands(["monfruit"], ["other"])).toEqual([]));
});

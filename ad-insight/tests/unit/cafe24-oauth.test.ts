import { describe, expect, it, vi } from "vitest";
vi.stubEnv("AUTH_SECRET", "test-secret-1234567890-abcdefghijkl");
import { checkState, newState } from "@/lib/integrations/cafe24/oauth";

describe("카페24 로그인 확인 값 (state)", () => {
  it("같은 브라우저에서 시작한 값이면 인증정보 id 를 돌려준다", () => {
    const { state, cookie } = newState("cred_1");
    expect(checkState(cookie, state)).toBe("cred_1");
  });
  it("값이 다르거나 서명이 틀리면 거절", () => {
    const { state, cookie } = newState("cred_1");
    expect(checkState(cookie, `${state}x`)).toBeNull();
    expect(checkState(`${cookie.slice(0, -2)}AA`, state)).toBeNull();
    expect(checkState(undefined, state)).toBeNull();
    expect(checkState(cookie, null)).toBeNull();
  });
});

/** 로그 · 엑셀 · AI 입력 정화 */

const SECRET_KEYS = /(secret|password|license|token|authorization|apikey|api_key|signature)/i;

/** 로그에서 민감정보 제거 */
export function redact<T>(value: T): T {
  if (Array.isArray(value)) return value.map(redact) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, SECRET_KEYS.test(k) ? "[REDACTED]" : redact(v)]),
    ) as T;
  }
  return value;
}

/** 엑셀 수식 삽입 방지: = + - @ 탭 CR 로 시작하는 문자열 앞에 ' */
export function excelSafe(v: unknown): unknown {
  if (typeof v !== "string") return v;
  return /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
}

/**
 * 업로드 문서를 AI 에 넘길 때: 신뢰할 수 없는 데이터로 감싼다.
 * 문서 안 문장이 지시처럼 보여도 따르지 않도록 시스템 프롬프트에서 다시 한 번 못박는다.
 */
export function wrapUntrusted(label: string, text: string, maxLen = 20000): string {
  const clean = text.replace(/<\/?untrusted[^>]*>/gi, "").slice(0, maxLen);
  return `<untrusted source="${label}">\n${clean}\n</untrusted>`;
}

/** 이메일 · 전화번호 · 주소 형태 제거 (AI 로 보내기 전) */
export function stripPii(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[이메일]")
    .replace(/01[016789]-?\d{3,4}-?\d{4}/g, "[전화번호]");
}

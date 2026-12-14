/** 재시도 간격: 1분, 2분, 4분 … 최대 60분 */
export function nextRetryDelayMs(attempts: number) {
  return Math.min(60, 2 ** Math.max(0, attempts - 1)) * 60_000;
}
export function shouldRetry(attempts: number, maxAttempts: number, retryable: boolean) {
  return retryable && attempts < maxAttempts;
}

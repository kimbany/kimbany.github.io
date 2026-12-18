import { defineConfig } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3200);

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  workers: 1,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    // 미리 설치된 Chromium 을 쓰는 환경에서는 PW_CHROMIUM_PATH 로 지정
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: true,
    timeout: 120_000,
    // 데모 시드는 2026-12-13 까지라 '오늘'을 고정해야 날짜가 지나도 같은 결과가 나온다
    env: { ...(process.env as Record<string, string>), APP_TODAY: process.env.APP_TODAY ?? "2026-12-14" },
  },
});

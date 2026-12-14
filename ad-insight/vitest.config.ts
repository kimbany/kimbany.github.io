import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // 테스트는 Next 서버 밖에서 돌기 때문에 server-only 표시를 빈 모듈로 바꾼다
      "server-only": path.resolve(import.meta.dirname, "tests/support/empty.ts"),
    },
  },
  test: { include: ["tests/unit/**/*.test.ts"], environment: "node", env: { TZ: "UTC" } },
});

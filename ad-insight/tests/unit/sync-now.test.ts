import { expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");
vi.stubEnv("CREDENTIAL_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
// 네이버가 계속 오류를 내도 '지금 수집'이 끝없이 돌지 않고, 남은 작업은 대기열에 둔다
vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ title: "error" }), { status: 500 }));

it("지금 수집: 이 인증정보 작업만 바로 처리하고, 실패한 작업은 다음 수집으로 미룬다", async () => {
  const { prisma } = await import("@/lib/db/client");
  const { encryptSecret } = await import("@/lib/security/crypto");
  const { runNowFor } = await import("@/lib/sync/runner");
  const c = await prisma.apiCredential.create({
    data: { brandId: "b1", kind: "NAVER_SEARCHAD", label: "검색광고", publicId: "1", encryptedSecret: encryptSecret(JSON.stringify({ apiLicense: "a", secretKey: "s" })), lastTestOk: true },
  });
  const other = await prisma.syncJob.create({ data: { kind: "COMMERCE_ORDERS", brandId: "b1", targetId: "other", dedupeKey: "x" } });
  const r = await runNowFor(c, 60_000);
  expect(r.ran).toBeGreaterThan(0);
  const jobs = await prisma.syncJob.findMany({ where: { targetId: c.id } });
  expect(jobs.length).toBe(8); // 지난 120일 = 15일씩 8개
  expect((await prisma.syncJob.findUnique({ where: { id: other.id } }))!.status).toBe("QUEUED");
}, 60_000);

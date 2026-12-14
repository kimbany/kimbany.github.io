import "server-only";
import type { PrismaClient } from "@/generated/prisma/client";
import { DocClient } from "./doc-client";
import { FirestoreStore } from "./firestore-store";
import { CachedStore, MemoryStore } from "./store";

/**
 * 데이터 저장소 = Firestore (서버에서만 접근).
 * 앱 코드는 Prisma 와 같은 모양(prisma.brand.findMany …)으로 쓰고, 실제 저장은 DocClient 가 Firestore 에 한다.
 * 타입 검사는 prisma/schema.prisma 로 만든 타입을 그대로 쓴다.
 * DB_BACKEND=memory 이면 메모리에만 저장 (테스트 · 체험용, 껐다 켜면 사라짐).
 */
const globalForDb = globalThis as unknown as { prisma?: PrismaClient; docClient?: DocClient };

function create() {
  const store = process.env.DB_BACKEND === "memory" ? new MemoryStore() : new CachedStore(new FirestoreStore(), Number(process.env.DB_CACHE_MS ?? 30_000));
  const client = new DocClient(store);
  globalForDb.docClient = client;
  return client as unknown as PrismaClient;
}

export const prisma = globalForDb.prisma ?? create();
globalForDb.prisma = prisma;

/** 읽은 뒤 조건이 맞을 때만 바꾸기 (동시에 같은 작업을 잡지 않게) */
export function compareAndUpdate(model: string, id: string, check: (row: Record<string, unknown>) => boolean, data: Record<string, unknown>): Promise<boolean> {
  const d = (prisma as unknown as Record<string, { compareAndUpdate: (id: string, c: typeof check, d: typeof data) => Promise<boolean> }>)[model];
  return d.compareAndUpdate(id, check, data);
}

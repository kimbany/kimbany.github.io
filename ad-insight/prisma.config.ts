import { defineConfig } from "prisma/config";

// 데이터는 Firestore 에 저장한다. Prisma 는 schema.prisma 로 '타입'만 만든다 (prisma generate).
export default defineConfig({
  schema: "prisma/schema.prisma",
});

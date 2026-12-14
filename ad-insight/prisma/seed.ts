/**
 * 초기 데이터 넣기 (npm run db:seed). 여러 번 실행해도 안전 (upsert 만).
 * 운영(App Hosting)에서는 첫 로그인 때 자동으로 같은 작업을 해서 따로 실행하지 않아도 된다.
 */
import "dotenv/config";
import { bootstrap } from "@/lib/db/bootstrap";
import { prisma } from "@/lib/db/client";

bootstrap(prisma, { demo: (process.env.APP_MODE ?? "demo") !== "live", adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD })
  .then(() => {
    console.log("시드 완료 (upsert 만 수행)");
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

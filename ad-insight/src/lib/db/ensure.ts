import "server-only";
import { appMode } from "@/lib/data/mode";
import { bootstrap } from "./bootstrap";
import { prisma } from "./client";

let done = false;
/** 처음 실행이면 (조직이 하나도 없으면) 기본 데이터 · 관리자 계정을 만든다. 이미 있으면 아무것도 하지 않는다. */
export async function ensureBootstrapped() {
  if (done) return;
  const count = await prisma.organization.count();
  if (count === 0) {
    await bootstrap(prisma, { demo: appMode() === "demo", adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD });
  }
  done = true;
}

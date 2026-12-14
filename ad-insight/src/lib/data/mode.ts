/** 데모 모드 / 운영 모드. 운영(live) 모드에서는 데모 데이터(source=DEMO)를 절대 섞지 않는다. */
import type { DataSourceKind } from "@/generated/prisma/enums";

export type AppMode = "demo" | "live";

export function appMode(): AppMode {
  return process.env.APP_MODE === "live" ? "live" : "demo";
}

export function activeSources(): DataSourceKind[] {
  return appMode() === "live" ? ["API", "UPLOAD", "MANUAL"] : ["API", "UPLOAD", "MANUAL", "DEMO"];
}

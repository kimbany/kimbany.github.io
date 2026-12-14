import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runAlerts } from "@/lib/alerts/run";
import { prisma } from "@/lib/db/client";
import { purgeDemoOnce } from "@/lib/db/purge-demo";
import { addDays, seoulToday } from "@/lib/data/period";
import { claimJob, recomputeStoreDaysOnce, releaseStale, runJob, scheduleJobs } from "@/lib/sync/runner";

/**
 * 정해진 시간마다 Cloud Scheduler 가 부르는 주소 (예: 1시간마다).
 * 서버를 계속 켜 두지 않아도 되도록, 부를 때마다 수집 작업을 예약 · 실행하고 알림을 점검한다.
 * 헤더 x-cron-secret 이 CRON_SECRET 과 같아야만 동작한다.
 */
export const maxDuration = 300;

function authorized(req: Request) {
  const want = process.env.CRON_SECRET;
  const got = req.headers.get("x-cron-secret");
  if (!want || want.length < 16 || !got) return false;
  const a = Buffer.from(want);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!authorized(req)) return NextResponse.json({ error: "권한이 없어요." }, { status: 401 });
  const started = Date.now();
  const demoRemoved = await purgeDemoOnce();
  const storeDaysRecomputed = await recomputeStoreDaysOnce();
  await releaseStale();
  const scheduled = await scheduleJobs();
  let ran = 0;
  // 4분 안에서 대기열을 처리 (남은 건 다음 호출에서)
  while (Date.now() - started < 240_000) {
    const job = await claimJob(`cron-${started}`);
    if (!job) break;
    await runJob(job);
    ran++;
  }
  // 어제까지 7일 기준으로 알림 점검 (사이트 안에만 표시, 외부 발송 없음)
  const brands = await prisma.brand.findMany({ select: { id: true } });
  const today = seoulToday();
  await runAlerts(brands.map((b) => b.id), { start: addDays(today, -7), end: addDays(today, -1) });
  return NextResponse.json({ ok: true, scheduled, ran, demoRemoved, storeDaysRecomputed });
}

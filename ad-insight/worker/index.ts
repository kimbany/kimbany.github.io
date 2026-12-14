/**
 * 수집 worker: `npm run worker` 로 앱과 따로 실행한다.
 * - 1시간마다 수집 작업 예약 (SYNC_INTERVAL_MINUTES 로 변경)
 * - 대기열의 작업을 하나씩 실행 (여러 worker 를 띄워도 같은 작업을 잡지 않음)
 * - 광고 설정을 바꾸는 호출은 하지 않는다.
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import { claimJob, releaseStale, runJob, scheduleJobs } from "../src/lib/sync/runner";

const workerId = `worker-${randomUUID().slice(0, 8)}`;
const intervalMin = Number(process.env.SYNC_INTERVAL_MINUTES ?? 60);
let stopping = false;
let lastSchedule = 0;

async function tick() {
  if (Date.now() - lastSchedule > intervalMin * 60_000) {
    lastSchedule = Date.now();
    await releaseStale();
    const n = await scheduleJobs();
    if (n) console.log(`[${workerId}] 수집 작업 ${n}개 예약`);
  }
  const job = await claimJob(workerId);
  if (!job) return false;
  console.log(`[${workerId}] 실행: ${job.kind} (${job.id}) 시도 ${job.attempts}`);
  await runJob(job);
  return true;
}

async function main() {
  console.log(`[${workerId}] 시작 · 예약 간격 ${intervalMin}분`);
  while (!stopping) {
    try {
      const worked = await tick();
      if (!worked) await new Promise((r) => setTimeout(r, 15_000));
    } catch (e) {
      console.error(`[${workerId}] 오류`, (e as Error).message);
      await new Promise((r) => setTimeout(r, 30_000));
    }
  }
  process.exit(0);
}
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { stopping = true; });
main();

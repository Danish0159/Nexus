import { jobNames, WORKSPACE_QUEUE } from "@workspace/shared";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { REDIS_URL, STATS_CRON_EVERY_MS } from "./config.js";
import { handleNotify, handleProcessAttachment, handleStatsRollup, isKnownJob } from "./jobs.js";

function connection(): Redis {
  return new Redis(REDIS_URL, { maxRetriesPerRequest: null });
}

export async function startQueueWorker(): Promise<{ worker: Worker; queue: Queue }> {
  const queue = new Queue(WORKSPACE_QUEUE, { connection: connection() });

  await queue.upsertJobScheduler(
    "stats-rollup",
    { every: STATS_CRON_EVERY_MS },
    { name: jobNames.statsRollup, data: {} },
  );

  const worker = new Worker(
    WORKSPACE_QUEUE,
    async (job) => {
      if (job.name === jobNames.notify) {
        await handleNotify(job);
        return;
      }
      if (job.name === jobNames.statsRollup) {
        await handleStatsRollup();
        return;
      }
      if (job.name === jobNames.processAttachment) {
        await handleProcessAttachment(job);
        return;
      }
      console.warn(`[worker] unknown job name: ${job.name}`);
    },
    { connection: connection(), concurrency: 2 },
  );

  worker.on("failed", (job, err) => {
    if (job && isKnownJob(job.name)) {
      console.error(`[worker] job ${job.name}#${job.id} failed:`, err.message);
    }
  });

  console.log(
    `[worker] BullMQ queue="${WORKSPACE_QUEUE}" | stats cron every ${STATS_CRON_EVERY_MS}ms`,
  );

  return { worker, queue };
}

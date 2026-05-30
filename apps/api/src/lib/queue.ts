import { jobNames, notifyJobDataSchema, processAttachmentJobDataSchema, WORKSPACE_QUEUE, type NotifyJobData, type ProcessAttachmentJobData } from "@workspace/shared";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { REDIS_URL } from "../config.js";

let queue: Queue | null = null;

function getQueueConnection(): Redis {
  return new Redis(REDIS_URL, { maxRetriesPerRequest: null });
}

function getQueue(): Queue {
  if (!queue) {
    queue = new Queue(WORKSPACE_QUEUE, { connection: getQueueConnection() });
  }
  return queue;
}

/** Fire-and-forget: HTTP must succeed even if Redis/BullMQ is down. */
export function enqueueNotify(data: NotifyJobData): void {
  const parsed = notifyJobDataSchema.safeParse(data);
  if (!parsed.success) {
    console.error("[api] invalid notify job payload", parsed.error.flatten());
    return;
  }

  void getQueue()
    .add(jobNames.notify, parsed.data, {
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: 200,
      removeOnFail: 50,
    })
    .catch((err: unknown) => {
      console.error("[api] enqueue notify failed", err);
    });
}

/** After upload saved — worker runs a fake virus scan / metadata pass. */
export function enqueueProcessAttachment(data: ProcessAttachmentJobData): void {
  const parsed = processAttachmentJobDataSchema.safeParse(data);
  if (!parsed.success) {
    console.error("[api] invalid process-attachment payload", parsed.error.flatten());
    return;
  }

  void getQueue()
    .add(jobNames.processAttachment, parsed.data, {
      attempts: 2,
      backoff: { type: "fixed", delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 50,
    })
    .catch((err: unknown) => {
      console.error("[api] enqueue process-attachment failed", err);
    });
}

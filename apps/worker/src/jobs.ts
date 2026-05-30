import { jobNames, notifyJobDataSchema, processAttachmentJobDataSchema } from "@workspace/shared";
import { prisma } from "@workspace/db";
import type { Job } from "bullmq";

export async function handleNotify(job: Job): Promise<void> {
  const data = notifyJobDataSchema.parse(job.data);
  const target = data.assigneeEmail ? ` → ${data.assigneeEmail}` : "";
  console.log(
    `[worker] notify (${data.kind}) ticket=${data.ticketId} "${data.title}" by ${data.actorEmail}${target}`,
  );
}

export async function handleStatsRollup(): Promise<void> {
  const rows = await prisma.ticket.groupBy({
    by: ["status"],
    _count: { id: true },
  });
  const byStatus = Object.fromEntries(rows.map((r) => [r.status, r._count.id]));
  console.log(`[worker] stats rollup (all orgs) tickets by status:`, byStatus);
}

export async function handleProcessAttachment(job: Job): Promise<void> {
  const data = processAttachmentJobDataSchema.parse(job.data);
  // Stub: real apps might virus-scan, generate thumbnails, push to S3, etc.
  console.log(
    `[worker] process attachment id=${data.attachmentId} ticket=${data.ticketId} "${data.filename}" (${data.mimeType}) — virus scan stub OK`,
  );
}

export function isKnownJob(name: string): boolean {
  return (
    name === jobNames.notify ||
    name === jobNames.statsRollup ||
    name === jobNames.processAttachment
  );
}

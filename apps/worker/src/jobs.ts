import { jobNames, notifyJobDataSchema } from "@workspace/shared";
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

export function isKnownJob(name: string): boolean {
  return name === jobNames.notify || name === jobNames.statsRollup;
}

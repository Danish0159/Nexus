import { getRedis } from "../redis.js";

const TTL_SEC = 30;

export function orgSummaryKey(orgId: string): string {
  return `cache:org:${orgId}:summary`;
}

export async function invalidateOrgSummary(orgId: string): Promise<void> {
  try {
    await getRedis().del(orgSummaryKey(orgId));
  } catch (err) {
    console.warn("[cache] invalidate failed:", err);
  }
}

export async function readOrgSummaryCache<T>(orgId: string): Promise<T | null> {
  try {
    const raw = await getRedis().get(orgSummaryKey(orgId));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch (err) {
    console.warn("[cache] read failed:", err);
    return null;
  }
}

export async function writeOrgSummaryCache(orgId: string, value: unknown): Promise<void> {
  try {
    await getRedis().set(orgSummaryKey(orgId), JSON.stringify(value), "EX", TTL_SEC);
  } catch (err) {
    console.warn("[cache] write failed:", err);
  }
}

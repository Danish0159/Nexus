import { Redis } from "ioredis";
import { REDIS_URL } from "./config.js";

let client: Redis | null = null;

export function getRedis(): Redis {
  if (!client) {
    client = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
  }
  return client;
}

export async function pingRedis(): Promise<void> {
  const redis = getRedis();
  if (redis.status !== "ready") {
    await redis.connect();
  }
  const pong = await redis.ping();
  if (pong !== "PONG") {
    throw new Error(`Unexpected Redis PING response: ${pong}`);
  }
}

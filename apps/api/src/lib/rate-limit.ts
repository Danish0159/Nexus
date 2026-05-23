import type { NextFunction, Request, Response } from "express";
import { getRedis } from "../redis.js";

/** Fixed-window limiter backed by Redis INCR (shared across API instances). */
export function rateLimit(opts: { windowSec: number; max: number; keyPrefix: string }) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const key = `${opts.keyPrefix}:${ip}`;

    try {
      const redis = getRedis();
      const count = await redis.incr(key);
      if (count === 1) {
        await redis.expire(key, opts.windowSec);
      }

      if (count > opts.max) {
        const ttl = await redis.ttl(key);
        if (ttl > 0) {
          res.setHeader("Retry-After", String(ttl));
        }
        res.status(429).json({ error: "Too many requests" });
        return;
      }

      next();
    } catch (err) {
      console.warn("[rate-limit] Redis unavailable, allowing request:", err);
      next();
    }
  };
}

/** Stricter cap on login — easy to hit in the UI for learning. */
export const loginRateLimit = rateLimit({
  keyPrefix: "rl:auth:login",
  windowSec: 60,
  max: 5,
});

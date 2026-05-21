import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "./tokens.js";

export type AuthedRequest = Request & { userId?: string };

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  const token =
    header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined;

  if (!token) {
    res.status(401).json({ error: "Missing access token" });
    return;
  }

  const claims = verifyAccessToken(token);
  if (!claims) {
    res.status(401).json({ error: "Invalid or expired access token" });
    return;
  }

  req.userId = claims.sub;
  next();
}

import { compare, hash } from "bcrypt";
import { OrgRole, prisma } from "@workspace/db";
import {
  authResponseSchema,
  loginBodySchema,
  meResponseSchema,
  registerBodySchema,
} from "@workspace/shared";
import { Router, type Response } from "express";
import { REFRESH_COOKIE } from "../config.js";
import type { AuthedRequest } from "./middleware.js";
import { requireAuth } from "./middleware.js";
import { loginRateLimit } from "../lib/rate-limit.js";
import { hashRefreshToken, newRefreshToken, signAccessToken } from "./tokens.js";

export const authRouter: Router = Router();

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

async function uniqueOrgSlug(base: string): Promise<string> {
  let slug = base || "org";
  let n = 0;
  while (await prisma.organization.findUnique({ where: { slug } })) {
    n += 1;
    slug = `${base}-${n}`;
  }
  return slug;
}

async function loadUserWithMemberships(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      memberships: {
        select: {
          role: true,
          org: { select: { id: true, name: true, slug: true } },
        },
      },
    },
  });

  return {
    user: { id: user.id, email: user.email, name: user.name },
    memberships: user.memberships.map((m) => ({
      orgId: m.org.id,
      orgName: m.org.name,
      orgSlug: m.org.slug,
      role: m.role,
    })),
  };
}

function setRefreshCookie(res: Response, raw: string, expiresAt: Date): void {
  res.cookie(REFRESH_COOKIE, raw, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/v1/auth",
    expires: expiresAt,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, { path: "/api/v1/auth" });
}

async function issueSession(userId: string, res: Response) {
  const { raw, hash: tokenHash, expiresAt } = newRefreshToken();
  await prisma.refreshToken.create({
    data: { userId, tokenHash, expiresAt },
  });
  setRefreshCookie(res, raw, expiresAt);
  const { user, memberships } = await loadUserWithMemberships(userId);
  return authResponseSchema.parse({
    accessToken: signAccessToken(userId),
    user,
    memberships,
  });
}

authRouter.post("/register", async (req, res) => {
  const parsed = registerBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten().formErrors.join(", ") || "Invalid body" });
    return;
  }

  const { email, password, name, orgName } = parsed.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }

  const passwordHash = await hash(password, 10);
  const slug = await uniqueOrgSlug(slugify(orgName));

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: { email, name, passwordHash },
    });
    const org = await tx.organization.create({
      data: { name: orgName, slug },
    });
    await tx.orgMember.create({
      data: { orgId: org.id, userId: created.id, role: OrgRole.OWNER },
    });
    return created;
  });

  const body = await issueSession(user.id, res);
  res.status(201).json(body);
});

authRouter.post("/login", loginRateLimit, async (req, res) => {
  const parsed = loginBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid email or password" });
    return;
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await compare(password, user.passwordHash))) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const body = await issueSession(user.id, res);
  res.json(body);
});

authRouter.post("/refresh", async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!raw) {
    res.status(401).json({ error: "Missing refresh token" });
    return;
  }

  const tokenHash = hashRefreshToken(raw);
  const stored = await prisma.refreshToken.findFirst({
    where: { tokenHash, expiresAt: { gt: new Date() } },
  });

  if (!stored) {
    clearRefreshCookie(res);
    res.status(401).json({ error: "Invalid or expired refresh token" });
    return;
  }

  await prisma.refreshToken.delete({ where: { id: stored.id } });
  const body = await issueSession(stored.userId, res);
  res.json(body);
});

authRouter.post("/logout", async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (raw) {
    const tokenHash = hashRefreshToken(raw);
    await prisma.refreshToken.deleteMany({ where: { tokenHash } });
  }
  clearRefreshCookie(res);
  res.status(204).send();
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const payload = await loadUserWithMemberships(req.userId!);
  res.json(meResponseSchema.parse(payload));
});

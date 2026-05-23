import type { OrgRole } from "./domain.js";

/** Actions checked on API routes and mirrored in the UI (hide buttons). */
export const orgActions = [
  "org:read",
  "org:update",
  "member:read",
  "member:update_role",
  "project:read",
  "project:create",
  "project:update",
  "project:delete",
  "ticket:read",
  "ticket:create",
  "ticket:update",
  "ticket:comment",
] as const;

export type OrgAction = (typeof orgActions)[number];

const rolePermissions: Record<OrgRole, ReadonlySet<OrgAction>> = {
  VIEWER: new Set([
    "org:read",
    "member:read",
    "project:read",
    "ticket:read",
  ]),
  MEMBER: new Set([
    "org:read",
    "member:read",
    "project:read",
    "project:create",
    "project:update",
    "ticket:read",
    "ticket:create",
    "ticket:update",
    "ticket:comment",
  ]),
  ADMIN: new Set([
    "org:read",
    "org:update",
    "member:read",
    "member:update_role",
    "project:read",
    "project:create",
    "project:update",
    "project:delete",
    "ticket:read",
    "ticket:create",
    "ticket:update",
    "ticket:comment",
  ]),
  OWNER: new Set(orgActions),
};

export function can(role: OrgRole, action: OrgAction): boolean {
  return rolePermissions[role].has(action);
}

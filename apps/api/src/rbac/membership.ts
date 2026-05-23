import { OrgRole, prisma } from "@workspace/db";

export type OrgMembership = {
  memberId: string;
  orgId: string;
  userId: string;
  role: OrgRole;
};

export async function getOrgMembership(
  userId: string,
  orgId: string,
): Promise<OrgMembership | null> {
  const row = await prisma.orgMember.findUnique({
    where: { orgId_userId: { orgId, userId } },
    select: { id: true, orgId: true, userId: true, role: true },
  });
  if (!row) return null;
  return {
    memberId: row.id,
    orgId: row.orgId,
    userId: row.userId,
    role: row.role,
  };
}

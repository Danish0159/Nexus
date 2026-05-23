import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { OrgRole } from "@workspace/shared";
import {
  apiCreateProject,
  apiDeleteProject,
  apiGetOrg,
  apiGetOrgMembers,
  apiGetOrgProjects,
  apiGetOrgSummary,
  apiGetProject,
  apiUpdateMemberRole,
  apiUpdateOrg,
  apiUpdateProject,
} from "./api-client";

export const orgKeys = {
  all: ["orgs"] as const,
  detail: (orgId: string) => [...orgKeys.all, orgId] as const,
  summary: (orgId: string) => [...orgKeys.all, orgId, "summary"] as const,
  members: (orgId: string) => [...orgKeys.all, orgId, "members"] as const,
  projects: (orgId: string) => [...orgKeys.all, orgId, "projects"] as const,
};

export const projectKeys = {
  all: ["projects"] as const,
  detail: (projectId: string) => [...projectKeys.all, projectId] as const,
};

export function useOrgQuery(orgId: string) {
  return useQuery({
    queryKey: orgKeys.detail(orgId),
    queryFn: () => apiGetOrg(orgId),
  });
}

export function useOrgSummaryQuery(orgId: string) {
  return useQuery({
    queryKey: orgKeys.summary(orgId),
    queryFn: () => apiGetOrgSummary(orgId),
  });
}

export function useOrgMembersQuery(orgId: string) {
  return useQuery({
    queryKey: orgKeys.members(orgId),
    queryFn: () => apiGetOrgMembers(orgId),
  });
}

export function useOrgProjectsQuery(orgId: string) {
  return useQuery({
    queryKey: orgKeys.projects(orgId),
    queryFn: () => apiGetOrgProjects(orgId),
  });
}

export function useProjectQuery(projectId: string) {
  return useQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: () => apiGetProject(projectId),
  });
}

export function useUpdateOrgMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => apiUpdateOrg(orgId, name),
    onSuccess: (data) => {
      queryClient.setQueryData(orgKeys.detail(orgId), data);
      queryClient.invalidateQueries({ queryKey: orgKeys.summary(orgId) });
    },
  });
}

export function useUpdateMemberRoleMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: OrgRole }) =>
      apiUpdateMemberRole(orgId, memberId, role),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.members(orgId) });
    },
  });
}

export function useCreateProjectMutation(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; description?: string }) =>
      apiCreateProject(orgId, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.projects(orgId) });
      queryClient.invalidateQueries({ queryKey: orgKeys.summary(orgId) });
    },
  });
}

export function useUpdateProjectMutation(projectId: string, orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { name?: string; description?: string | null }) =>
      apiUpdateProject(projectId, body),
    onSuccess: (data) => {
      queryClient.setQueryData(projectKeys.detail(projectId), data);
      queryClient.invalidateQueries({ queryKey: orgKeys.projects(orgId) });
    },
  });
}

export function useDeleteProjectMutation(projectId: string, orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiDeleteProject(projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orgKeys.projects(orgId) });
      queryClient.invalidateQueries({ queryKey: orgKeys.summary(orgId) });
    },
  });
}

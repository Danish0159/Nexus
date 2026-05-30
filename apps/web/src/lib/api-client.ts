/**
 * Browser HTTP client for the Express API (port 4000).
 * Not Next.js Route Handlers — no duplicate backend; just fetch wrappers.
 */
import type {
  Attachment,
  AttachmentsResponse,
  AuthResponse,
  Comment,
  CommentsResponse,
  MeResponse,
  OrgDetail,
  OrgMembersResponse,
  OrgProjectsResponse,
  OrgSummary,
  OrgRole,
  Project,
  OrgMember,
  Ticket,
  TicketDetailResponse,
  TicketListResponse,
  TicketStatus,
} from "@workspace/shared";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const TOKEN_KEY = "access_token";

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setAccessToken(token: string): void {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearAccessToken(): void {
  sessionStorage.removeItem(TOKEN_KEY);
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error ?? res.statusText;
  } catch {
    return res.statusText;
  }
}

export async function apiRegister(body: {
  email: string;
  password: string;
  name: string;
  orgName: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/v1/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json() as Promise<AuthResponse>;
}

export async function apiLogin(body: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json() as Promise<AuthResponse>;
}

export async function apiMe(): Promise<MeResponse> {
  const token = getAccessToken();
  if (!token) throw new Error("Not logged in");

  const res = await fetch(`${API_URL}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json() as Promise<MeResponse>;
}

export async function apiRefresh(): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/api/v1/auth/refresh`, {
    method: "POST",
    credentials: "include",
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json() as Promise<AuthResponse>;
}

export async function apiLogout(): Promise<void> {
  await fetch(`${API_URL}/api/v1/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
  clearAccessToken();
}

export function saveAuthSession(data: AuthResponse): void {
  setAccessToken(data.accessToken);
}

/** Ensures a valid access token, then loads the current user. */
export async function fetchMe(): Promise<MeResponse> {
  if (!getAccessToken()) {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
  }
  try {
    return await apiMe();
  } catch {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
    return apiMe();
  }
}

export function authResponseToMe(data: AuthResponse): MeResponse {
  return { user: data.user, memberships: data.memberships };
}

async function apiAuthFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!getAccessToken()) {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
  }

  const headers = new Headers(init.headers);
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401) {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
    headers.set("Authorization", `Bearer ${getAccessToken()!}`);
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  }

  if (!res.ok) throw new Error(await parseError(res));
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export function apiGetOrg(orgId: string): Promise<OrgDetail> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}`);
}

export function apiGetOrgSummary(orgId: string): Promise<OrgSummary> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}/summary`);
}

export function apiUpdateOrg(orgId: string, name: string): Promise<OrgDetail> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

export function apiGetOrgMembers(orgId: string): Promise<OrgMembersResponse> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}/members`);
}

export function apiUpdateMemberRole(
  orgId: string,
  memberId: string,
  role: OrgRole,
): Promise<{ member: OrgMember }> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}/members/${memberId}`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  });
}

export function apiGetOrgProjects(orgId: string): Promise<OrgProjectsResponse> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}/projects`);
}

export function apiCreateProject(
  orgId: string,
  body: { name: string; description?: string },
): Promise<{ project: Project; role: OrgRole }> {
  return apiAuthFetch(`/api/v1/orgs/${orgId}/projects`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function apiGetProject(
  projectId: string,
): Promise<{ project: Project; role: OrgRole }> {
  return apiAuthFetch(`/api/v1/projects/${projectId}`);
}

export function apiUpdateProject(
  projectId: string,
  body: { name?: string; description?: string | null },
): Promise<{ project: Project; role: OrgRole }> {
  return apiAuthFetch(`/api/v1/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function apiDeleteProject(projectId: string): Promise<void> {
  return apiAuthFetch(`/api/v1/projects/${projectId}`, { method: "DELETE" });
}

export function apiListProjectTickets(
  projectId: string,
  opts?: { cursor?: string; limit?: number; badN1?: boolean; debug?: boolean },
): Promise<TicketListResponse> {
  const params = new URLSearchParams();
  if (opts?.cursor) params.set("cursor", opts.cursor);
  if (opts?.limit) params.set("limit", String(opts.limit));
  if (opts?.badN1) params.set("badN1", "1");
  if (opts?.debug) params.set("debug", "1");
  const qs = params.toString();
  return apiAuthFetch(
    `/api/v1/projects/${projectId}/tickets${qs ? `?${qs}` : ""}`,
  );
}

export function apiCreateTicket(
  projectId: string,
  body: { title: string; body: string; assigneeId?: string },
): Promise<{ ticket: Ticket; role: OrgRole }> {
  return apiAuthFetch(`/api/v1/projects/${projectId}/tickets`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function apiGetTicket(ticketId: string): Promise<TicketDetailResponse> {
  return apiAuthFetch(`/api/v1/tickets/${ticketId}`);
}

export function apiUpdateTicket(
  ticketId: string,
  body: {
    title?: string;
    body?: string;
    status?: TicketStatus;
    assigneeId?: string | null;
  },
): Promise<TicketDetailResponse> {
  return apiAuthFetch(`/api/v1/tickets/${ticketId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function apiGetTicketComments(ticketId: string): Promise<CommentsResponse> {
  return apiAuthFetch(`/api/v1/tickets/${ticketId}/comments`);
}

export function apiCreateComment(
  ticketId: string,
  body: string,
): Promise<{ comment: Comment }> {
  return apiAuthFetch(`/api/v1/tickets/${ticketId}/comments`, {
    method: "POST",
    body: JSON.stringify({ body }),
  });
}

export function apiGetTicketAttachments(ticketId: string): Promise<AttachmentsResponse> {
  return apiAuthFetch(`/api/v1/tickets/${ticketId}/attachments`);
}

export async function apiUploadAttachment(
  ticketId: string,
  file: File,
): Promise<{ attachment: Attachment }> {
  if (!getAccessToken()) {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
  }

  const form = new FormData();
  form.append("file", file);

  const headers = new Headers();
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res = await fetch(`${API_URL}/api/v1/tickets/${ticketId}/attachments`, {
    method: "POST",
    headers,
    body: form,
    credentials: "include",
  });

  if (res.status === 401) {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
    headers.set("Authorization", `Bearer ${getAccessToken()!}`);
    res = await fetch(`${API_URL}/api/v1/tickets/${ticketId}/attachments`, {
      method: "POST",
      headers,
      body: form,
      credentials: "include",
    });
  }

  if (!res.ok) throw new Error(await parseError(res));
  return res.json() as Promise<{ attachment: Attachment }>;
}

export async function apiDownloadAttachment(
  ticketId: string,
  attachmentId: string,
  filename: string,
): Promise<void> {
  if (!getAccessToken()) {
    const refreshed = await apiRefresh();
    saveAuthSession(refreshed);
  }

  const headers = new Headers();
  const token = getAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(
    `${API_URL}/api/v1/tickets/${ticketId}/attachments/${attachmentId}/file`,
    { headers, credentials: "include" },
  );
  if (!res.ok) throw new Error(await parseError(res));

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Browser HTTP client for the Express API (port 4000).
 * Not Next.js Route Handlers — no duplicate backend; just fetch wrappers.
 */
import type { AuthResponse, MeResponse } from "@workspace/shared";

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

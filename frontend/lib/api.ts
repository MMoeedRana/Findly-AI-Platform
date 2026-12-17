// API-ready service layer. Phase 1 has no backend integration, so services
// resolve the preview data from lib/data.ts. Phase 2 swaps these bodies for
// apiFetch() calls to the FastAPI backend without changing any page code.
import { claims, matches, notifications, reports, users } from "./data";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  return (await res.json()) as T;
}

const preview = <T,>(data: T): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(data), 350));

export const reportService = { list: () => preview(reports), get: (id: string) => preview(reports.find((r) => r.id === id) ?? null) };
export const matchService = { list: () => preview(matches) };
export const claimService = { list: () => preview(claims) };
export const notificationService = { list: () => preview(notifications) };
export const userService = { list: () => preview(users) };

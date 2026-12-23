// Typed service layer for the FastAPI backend. Components never call fetch directly.
import type {
  AppNotification, Branding, SavedSearch, Category, Claim, ClaimMessage, ClaimStatus, MatchSuggestion, Paged, Report, ReportKind, ReportStatus, UserRecord,
} from "./types";

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function request<T>(path: string, init: { method?: string; json?: unknown; form?: FormData } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: init.method ?? "GET",
      credentials: "include",
      headers: init.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.form ?? (init.json !== undefined ? JSON.stringify(init.json) : undefined),
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Please check that the backend is running.");
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const details = body?.error?.details as { field: string; message: string }[] | undefined;
    const extra = details?.length ? `: ${details.map((d) => `${d.field} ${d.message}`).join(", ")}` : "";
    throw new ApiError(res.status, `${body?.error?.message ?? "Request failed"}${extra}`);
  }
  return body as T;
}

const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && p.set(k, String(v)));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const imageSrc = (url: string) => `${API_ORIGIN}${url}`;
/** Resized copy for lists and cards (the server checks privacy first). */
export const thumbSrc = (url: string, w = 480) => `${API_ORIGIN}${url}?w=${w}`;

/* ---------- mappers ---------- */
const mapReport = (r: any): Report => ({
  id: r.id, kind: r.kind, title: r.title, category: r.category, categoryId: r.category_id, color: r.color, brand: r.brand ?? undefined,
  description: r.description, features: r.distinguishing_features ?? "", date: r.date, location: r.approximate_location, status: r.status,
  owner: r.owner_name ?? undefined, images: r.images, isOwner: r.is_owner, processingStatus: r.processing_status ?? undefined,
  processingError: r.processing_error ?? undefined, privateDetails: r.private_details ?? undefined, latitude: r.latitude ?? undefined, longitude: r.longitude ?? undefined,
});
const mapMatch = (m: any): MatchSuggestion => ({
  id: m.id, lost: mapReport(m.lost), found: mapReport(m.found), score: m.combined_similarity, imageSimilarity: m.image_similarity, textSimilarity: m.text_similarity,
  attributeSimilarity: m.attribute_similarity, locationSimilarity: m.location_similarity, level: m.level, status: m.match_status, explanation: m.explanation ?? "",
  role: m.my_role, claimStatus: m.my_claim_status,
});
const mapClaim = (c: any): Claim => ({
  id: c.id, matchId: c.match_id, itemTitle: c.item_title, created: c.created_at, status: c.status, message: c.message, details: c.private_verification_details ?? undefined,
  note: c.reviewer_note ?? undefined, claimant: c.claimant_name ?? undefined, canReview: c.can_review,
  role: c.role, timeline: (c.timeline ?? []).map((e: any) => ({ event: e.event, actor: e.actor_role, at: e.created_at })), handedOverAt: c.handed_over_at ?? undefined, receivedAt: c.received_at ?? undefined,
  messagesBlocked: !!c.messages_blocked, disputed: !!c.disputed, disputeNote: c.dispute_note ?? undefined, canMarkHandover: !!c.can_mark_handover, canConfirmReceipt: !!c.can_confirm_receipt, canDispute: !!c.can_dispute, unreadMessages: c.unread_messages ?? 0,
});
const mapUser = (u: any): UserRecord => ({
  id: u.id, name: u.full_name, email: u.email, role: u.role, status: u.account_status, reports: u.report_count ?? 0, joined: u.created_at, phone: u.phone ?? undefined,
  preferences: u.preferences ?? undefined,
});
const mapNote = (n: any): AppNotification => ({
  id: n.id, type: n.notification_type.startsWith("match") ? "match" : n.notification_type.startsWith("claim") || n.notification_type === "more_information_requested" || n.notification_type === "more_info_requested" ? "claim" : "report",
  title: n.title, message: n.message, time: n.created_at, read: n.is_read,
  href: n.related_match_id ? (n.notification_type.startsWith("match") ? "/matches" : "/claims") : n.related_lost_report_id ? `/reports/lost/${n.related_lost_report_id}` : n.related_found_report_id ? `/reports/found/${n.related_found_report_id}` : "/notifications",
});
const paged = <A, T>(p: any, fn: (a: A) => T): Paged<T> => ({ items: p.items.map(fn), total: p.total, page: p.page, pages: p.pages });

/* ---------- services ---------- */
export interface Me {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  phone?: string;
  preferences: Record<string, boolean>;
  joined: string;
}
const mapMe = (u: any): Me => ({ id: u.id, name: u.full_name, email: u.email, role: u.role, phone: u.phone ?? undefined, preferences: u.preferences ?? {}, joined: u.created_at });

export const authService = {
  me: async () => mapMe(await request("/auth/me")),
  login: async (email: string, password: string) => mapMe(await request("/auth/login", { method: "POST", json: { email, password } })),
  register: async (fullName: string, email: string, password: string) =>
    mapMe(await request("/auth/register", { method: "POST", json: { full_name: fullName, email, password } })),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  forgot: (email: string) => request<{ message: string; email_configured: boolean }>("/auth/forgot-password", { method: "POST", json: { email } }),
  reset: (token: string, password: string) => request<{ message: string }>("/auth/reset-password", { method: "POST", json: { token, password } }),
  updateProfile: async (data: { full_name?: string; phone?: string; preferences?: Record<string, boolean> }) => mapMe(await request("/users/me", { method: "PATCH", json: data })),
  changePassword: (current: string, next: string) => request<void>("/users/me/password", { method: "POST", json: { current_password: current, new_password: next } }),
};

export interface ReportFilters {
  kind: ReportKind; q?: string; categoryId?: string; excludeCategoryId?: string; brand?: string; color?: string; location?: string; dateFrom?: string; dateTo?: string; status?: string; sort?: string; page?: number; pageSize?: number;
}
export interface ReportInput {
  title: string; category: string; description: string; brand?: string; color: string; features?: string; date: string; location: string; extra?: string; latitude?: number; longitude?: number;
}
const reportBody = (kind: ReportKind, v: ReportInput) => ({
  title: v.title, description: v.description, category_id: v.category, brand: v.brand || null, color: v.color, distinguishing_features: v.features || null,
  approximate_location: v.location, latitude: v.latitude ?? null, longitude: v.longitude ?? null, ...(kind === "lost" ? { lost_date: v.date, additional_details: v.extra || null } : { found_date: v.date, private_verification_details: v.extra || null }),
});

export const reportService = {
  categories: () => request<Category[]>("/reports/categories"),
  search: async (f: ReportFilters) =>
    paged(await request(`/reports${qs({ kind: f.kind, q: f.q, category_id: f.categoryId, exclude_category_id: f.excludeCategoryId, brand: f.brand, color: f.color, location: f.location, date_from: f.dateFrom, date_to: f.dateTo, status: f.status, sort: f.sort, page: f.page, page_size: f.pageSize })}`), mapReport),
  mine: async (f: ReportFilters) => paged(await request(`/reports/mine${qs({ kind: f.kind, q: f.q, category_id: f.categoryId, status: f.status, page: f.page, page_size: f.pageSize })}`), mapReport),
  get: async (kind: ReportKind, id: string) => mapReport(await request(`/reports/${kind}/${id}`)),
  create: async (kind: ReportKind, v: ReportInput, images: File[]) => {
    const form = new FormData();
    form.append("data", JSON.stringify(reportBody(kind, v)));
    images.forEach((f) => form.append("images", f));
    return mapReport(await request(`/reports/${kind}`, { method: "POST", form }));
  },
  /** Same as create, but reports upload progress (0 to 1). fetch cannot do this, so XMLHttpRequest is used. */
  createWithProgress: (kind: ReportKind, v: ReportInput, images: File[], onProgress: (p: number) => void) =>
    new Promise<Report>((resolve, reject) => {
      const form = new FormData();
      form.append("data", JSON.stringify(reportBody(kind, v)));
      images.forEach((f) => form.append("images", f));
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API_BASE_URL}/reports/${kind}`);
      xhr.withCredentials = true;
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onerror = () => reject(new ApiError(0, "Cannot reach the server. Please check that the backend is running."));
      xhr.onload = () => {
        let body: any = null;
        try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(mapReport(body));
        else reject(new ApiError(xhr.status, body?.error?.message ?? "Request failed"));
      };
      xhr.send(form);
    }),
  update: async (kind: ReportKind, id: string, v: ReportInput) => mapReport(await request(`/reports/${kind}/${id}`, { method: "PATCH", json: reportBody(kind, v) })),
  addImages: (kind: ReportKind, id: string, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    return request(`/images/${kind}/${id}`, { method: "POST", form });
  },
  removeImage: (imageId: string) => request<void>(`/images/${imageId}`, { method: "DELETE" }),
  close: async (kind: ReportKind, id: string, resolution: "resolved" | "closed") => mapReport(await request(`/reports/${kind}/${id}/close`, { method: "POST", json: { resolution } })),
  remove: (kind: ReportKind, id: string) => request<void>(`/reports/${kind}/${id}`, { method: "DELETE" }),
};

export const matchService = {
  list: async (f: { q?: string; reportId?: string; categoryId?: string; level?: string; sort?: string; page?: number; pageSize?: number } = {}) =>
    paged(await request(`/matches${qs({ q: f.q, report_id: f.reportId, category_id: f.categoryId, level: f.level, sort: f.sort, page: f.page, page_size: f.pageSize })}`), mapMatch),
  reprocess: (kind: ReportKind, id: string) => request(`/matches/reprocess/${kind}/${id}`, { method: "POST" }),
};

export const claimService = {
  create: async (matchId: string, message: string, details?: string) =>
    mapClaim(await request("/claims", { method: "POST", json: { match_id: matchId, message, private_verification_details: details || null } })),
  mine: async (page = 1) => paged(await request(`/claims/mine${qs({ page })}`), mapClaim),
  received: async (page = 1) => paged(await request(`/claims/received${qs({ page })}`), mapClaim),
  review: async (id: string, status: string, note?: string) => mapClaim(await request(`/claims/${id}/review`, { method: "PATCH", json: { status, note: note || null } })),
  respond: async (id: string, message: string) => mapClaim(await request(`/claims/${id}/respond`, { method: "POST", json: { message } })),
  handover: async (id: string) => mapClaim(await request(`/claims/${id}/handover`, { method: "POST" })),
  confirmReceipt: async (id: string) => mapClaim(await request(`/claims/${id}/confirm-receipt`, { method: "POST" })),
  dispute: async (id: string, note: string) => mapClaim(await request(`/claims/${id}/dispute`, { method: "POST", json: { note } })),
  messages: async (id: string): Promise<ClaimMessage[]> => (await request<any[]>(`/claims/${id}/messages`)).map((m) => ({ id: m.id, mine: m.mine, sender: m.sender_name, role: m.sender_role, body: m.body, at: m.created_at, read: m.read })),
  reportMessage: (id: string, messageId: string, note: string) => request(`/claims/${id}/messages/${messageId}/report`, { method: "POST", json: { note } }),
  blockMessages: (id: string) => request(`/claims/${id}/block-messages`, { method: "POST" }),
  send: (id: string, body: string) => request(`/claims/${id}/messages`, { method: "POST", json: { body } }),
};

export const notificationService = {
  list: async (page = 1, unreadOnly = false) => paged(await request(`/notifications${qs({ page, unread_only: unreadOnly ? "true" : undefined })}`), mapNote),
  unreadCount: async () => (await request<{ count: number }>("/notifications/unread-count")).count,
  read: (id: string) => request<void>(`/notifications/${id}/read`, { method: "POST" }),
  readAll: () => request<void>("/notifications/read-all", { method: "POST" }),
};

export interface Analytics {
  totals: { users: number; lost_reports: number; found_reports: number; matches: number; pending_claims: number; resolved_reports: number; failed_jobs: number; completed_claims: number; approved_claims: number };
  reports_over_time: { month: string; lost: number; found: number }[];
  category_distribution: { category: string; count: number }[];
  match_status_counts: Record<string, number>;
  resolution_rate: number;
  color_distribution: { color: string; count: number }[];
  matches: { suggested: number; strong: number; potential: number; marked_valid: number; marked_invalid: number };
  claims: { total: number; approved: number; confirmed_returns: number; approval_rate: number | null; avg_days_to_return: number | null };
  ai_jobs: Record<string, number>;
}
export interface PlatformSettings {
  require_report_review: boolean; ai_enabled: boolean; storage_provider: string; email_configured: boolean; clip_model: string; text_model: string;
  weights: Record<string, number>; thresholds: Record<string, number>; max_images_per_report: number; max_image_mb: number;
}

export const adminService = {
  users: async (f: { q?: string; status?: string; page?: number } = {}) => paged(await request(`/admin/users${qs({ q: f.q, account_status: f.status, page: f.page })}`), mapUser),
  setUserStatus: async (id: string, action: "suspend" | "reactivate") => mapUser(await request(`/admin/users/${id}/${action}`, { method: "POST" })),
  reports: async (kind: ReportKind, page = 1, status?: string) => paged(await request(`/admin/reports${qs({ kind, page, report_status: status })}`), mapReport),
  moderate: async (kind: ReportKind, id: string, status: ReportStatus) => mapReport(await request(`/admin/reports/${kind}/${id}/status`, { method: "PATCH", json: { status } })),
  claims: async (page = 1) => paged(await request(`/admin/claims${qs({ page })}`), mapClaim),
  reviewClaim: async (id: string, status: ClaimStatus, note?: string) => mapClaim(await request(`/admin/claims/${id}`, { method: "PATCH", json: { status, note: note || null } })),
  matches: async (page = 1) => paged(await request(`/admin/matches${qs({ page })}`), mapMatch),
  reviewMatch: async (id: string, status: "valid" | "invalid") => mapMatch(await request(`/admin/matches/${id}`, { method: "PATCH", json: { match_status: status } })),
  retryMatch: (id: string) => request(`/admin/matches/${id}/retry`, { method: "POST" }),
  analytics: () => request<Analytics>("/admin/analytics"),
  aiStatus: () => request<AiStatus>("/admin/ai/status"),
  aiJobs: (status?: string, page = 1) => request<{ items: AiJob[]; total: number; page: number; pages: number }>(`/admin/ai/jobs${qs({ job_status: status, page })}`),
  retryJob: (id: string) => request(`/admin/ai/jobs/${id}/retry`, { method: "POST" }),
  audit: () => request<{ id: string; action: string; entity_type: string; created_at: string }[]>("/admin/audit?limit=8"),
  categories: () => request<{ id: string; name: string; is_active: boolean }[]>("/admin/categories"),
  addCategory: (name: string) => request("/admin/categories", { method: "POST", json: { name } }),
  toggleCategory: (id: string) => request(`/admin/categories/${id}/toggle`, { method: "POST" }),
  settings: () => request<PlatformSettings>("/admin/settings"),
};

export const brandingService = {
  get: () => request<Branding>("/branding"),
  save: (b: Branding) => request<Branding>("/admin/branding", { method: "PUT", json: b }),
  reset: () => request<Branding>("/admin/branding/reset", { method: "POST" }),
  upload: (field: "logo" | "favicon", file: File) => { const form = new FormData(); form.append("file", file); return request<Branding>(`/admin/branding/${field}`, { method: "POST", form }); },
  remove: (field: "logo" | "favicon") => request<Branding>(`/admin/branding/${field}`, { method: "DELETE" }),
};

export interface PublicStats { lost_reports: number; found_reports: number; returned: number; suggested_matches: number }
export const statsService = { publicStats: () => request<PublicStats>("/stats/public") };

export interface AiStatus {
  ai_enabled: boolean; image_model: string; text_model: string; worker_mode: string; jobs: Record<"queued" | "running" | "done" | "failed", number>;
  weights: Record<string, number>; thresholds: Record<string, number>; max_candidates: number; max_date_gap_days: number;
}
export interface AiJob { id: string; kind: string; report_id: string; status: string; attempts: number; max_attempts: number; last_error: string | null; created_at: string; finished_at: string | null }

export interface SavedSearchInput { name: string; kind: ReportKind; q?: string; category_id?: string; exclude_category_id?: string; color?: string; location?: string; notify: boolean }
export const savedSearchService = {
  list: () => request<SavedSearch[]>("/saved-searches"),
  create: (b: SavedSearchInput) => request<SavedSearch>("/saved-searches", { method: "POST", json: b }),
  setNotify: (id: string, notify: boolean) => request<SavedSearch>(`/saved-searches/${id}`, { method: "PATCH", json: { notify } }),
  remove: (id: string) => request<void>(`/saved-searches/${id}`, { method: "DELETE" }),
};

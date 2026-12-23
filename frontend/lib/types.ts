export type ReportKind = "lost" | "found";
export type ReportStatus = "active" | "matched" | "claimed" | "resolved" | "closed" | "pending_review" | "hidden";
export type ClaimStatus = "pending" | "under_review" | "more_info" | "approved" | "handover_pending" | "rejected" | "completed";
export type MatchLevel = "strong" | "potential" | "low";
export type UserStatus = "active" | "suspended";
export type NotificationType = "match" | "claim" | "report";

export interface ReportImage {
  id: string;
  url: string;
}

export interface Report {
  id: string;
  kind: ReportKind;
  title: string;
  category: string;
  categoryId: string;
  color: string;
  brand?: string;
  description: string;
  features: string;
  date: string;
  location: string;
  status: ReportStatus;
  owner?: string;
  images: ReportImage[];
  isOwner: boolean;
  processingStatus?: string;
  processingError?: string;
  privateDetails?: string;
  latitude?: number;
  longitude?: number;
}

export interface MatchSuggestion {
  id: string;
  lost: Report;
  found: Report;
  score: number | null;
  imageSimilarity: number | null;
  textSimilarity: number | null;
  attributeSimilarity: number | null;
  locationSimilarity: number | null;
  level: MatchLevel;
  status: string;
  explanation: string;
  role: "lost_owner" | "found_owner" | "admin";
  claimStatus: ClaimStatus | null;
}

export interface Claim {
  id: string;
  matchId: string;
  itemTitle: string;
  created: string;
  status: ClaimStatus;
  message: string;
  details?: string;
  note?: string;
  claimant?: string;
  canReview: boolean;
  role: "claimant" | "finder" | "admin";
  timeline: { event: string; actor: string; at: string }[];
  handedOverAt?: string;
  receivedAt?: string;
  disputed: boolean;
  disputeNote?: string;
  canMarkHandover: boolean;
  canConfirmReceipt: boolean;
  canDispute: boolean;
  unreadMessages: number;
  messagesBlocked: boolean;
}
export interface SavedSearch { id: string; name: string; kind: ReportKind; q: string | null; category_id: string | null; exclude_category_id: string | null; color: string | null; location: string | null; notify: boolean }
export interface ClaimMessage { id: string; mine: boolean; sender: string; role: string; body: string; at: string; read: boolean }

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  time: string;
  read: boolean;
  href: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  status: UserStatus;
  reports: number;
  joined: string;
  phone?: string;
  preferences?: Record<string, boolean>;
}

export interface Category {
  id: string;
  name: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pages: number;
}

export const BRAND_ICONS = ["home", "search", "info", "help", "dashboard", "lost", "found", "reports", "matches", "claims", "bell", "user", "settings", "users", "flag", "gavel", "chart", "palette", "link"] as const;
export type BrandIcon = (typeof BRAND_ICONS)[number];
export interface BrandLink {
  label: string;
  href: string;
  icon: BrandIcon;
  visible: boolean;
}
export const BRAND_COLOR_KEYS = ["primary", "accent", "sidebar", "footer", "background", "text", "card", "border", "muted"] as const;
export type BrandColorKey = (typeof BRAND_COLOR_KEYS)[number];
export interface Branding {
  name: string;
  tagline: string;
  footer_text: string;
  colors: Record<BrandColorKey, string>;
  links: { public: BrandLink[]; user: BrandLink[]; admin: BrandLink[] };
  logo?: string | null;
  favicon?: string | null;
}

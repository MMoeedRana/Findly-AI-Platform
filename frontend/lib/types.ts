export type ReportKind = "lost" | "found";
export type ReportStatus = "active" | "matched" | "claimed" | "resolved" | "closed" | "pending_review" | "hidden";
export type ClaimStatus = "pending" | "under_review" | "more_info" | "approved" | "rejected" | "completed";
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
}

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

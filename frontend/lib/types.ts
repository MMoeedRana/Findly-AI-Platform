export type ReportKind = "lost" | "found";
export type ReportStatus = "active" | "matched" | "claimed" | "resolved" | "closed" | "pending_review" | "hidden";
export type ClaimStatus = "pending" | "under_review" | "more_info" | "approved" | "rejected" | "completed";
export type MatchLevel = "strong" | "potential" | "low";
export type UserStatus = "active" | "suspended";
export type NotificationType = "match" | "claim" | "report";

export interface Report {
  id: string;
  kind: ReportKind;
  title: string;
  category: string;
  color: string;
  brand?: string;
  description: string;
  features: string;
  date: string;
  location: string;
  status: ReportStatus;
  owner: string;
}

export interface MatchSuggestion {
  id: string;
  lost: Report;
  found: Report;
  score: number | null;
  level: MatchLevel;
  factors: { label: string; value: string }[];
}

export interface Claim {
  id: string;
  itemTitle: string;
  submitted: string;
  status: ClaimStatus;
  verification: string;
  claimant: string;
  note: string;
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
}

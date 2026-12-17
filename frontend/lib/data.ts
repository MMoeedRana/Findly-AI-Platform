// PREVIEW DATA ONLY. These records are fictional UI samples, not real users or reports.
import type { AppNotification, Claim, MatchSuggestion, Report, UserRecord } from "./types";

export const categories = ["Electronics", "Wallets", "Bags", "Documents", "Keys", "Clothing", "Accessories", "Books", "Other"];
export const colors = ["Black", "White", "Grey", "Blue", "Red", "Green", "Brown", "Yellow", "Silver", "Other"];

export const reports: Report[] = [
  { id: "r1", kind: "lost", title: "Black leather wallet", category: "Wallets", color: "Black", brand: "Hidesign", description: "Slim bifold wallet lost near the main library.", features: "Small scratch on the front flap", date: "2026-11-28", location: "Main Library, Block A", status: "active", owner: "Sample User" },
  { id: "r2", kind: "lost", title: "Silver laptop 14 inch", category: "Electronics", color: "Silver", brand: "Dell", description: "Laptop in a grey sleeve, lost in a lecture hall.", features: "Sticker of a mountain on the lid", date: "2026-12-02", location: "Lecture Hall 3", status: "matched", owner: "Sample User" },
  { id: "r3", kind: "found", title: "Blue backpack", category: "Bags", color: "Blue", brand: "Adidas", description: "Backpack found on a bench outside the cafeteria.", features: "Keychain attached to the zipper", date: "2026-12-05", location: "Cafeteria courtyard", status: "active", owner: "Sample User" },
  { id: "r4", kind: "found", title: "Set of three keys", category: "Keys", color: "Silver", description: "Keys on a red ring found in the parking area.", features: "Red tag on the ring", date: "2026-12-07", location: "North parking", status: "claimed", owner: "Sample User" },
  { id: "r5", kind: "lost", title: "Student ID card holder", category: "Documents", color: "Brown", description: "Brown holder with a student card inside.", features: "Torn corner", date: "2026-11-20", location: "Admin Block", status: "resolved", owner: "Sample User" },
  { id: "r6", kind: "found", title: "Wireless earbuds case", category: "Electronics", color: "White", brand: "Generic", description: "White charging case found in a classroom.", features: "Engraved initials", date: "2026-12-10", location: "Classroom 12", status: "active", owner: "Sample User" },
  { id: "r7", kind: "lost", title: "Green scarf", category: "Clothing", color: "Green", description: "Wool scarf lost in the sports ground.", features: "Fringe on both ends", date: "2026-12-11", location: "Sports Ground", status: "closed", owner: "Sample User" },
  { id: "r8", kind: "found", title: "Black leather wallet", category: "Wallets", color: "Black", description: "Wallet found at the library entrance.", features: "Hidden details kept private", date: "2026-11-29", location: "Library entrance", status: "active", owner: "Sample Finder" },
];

export const recentItems = ["r1", "r3", "r6"].map((id) => reports.find((r) => r.id === id)!);

export const matches: MatchSuggestion[] = [
  {
    id: "m1",
    lost: reports[0],
    found: reports[7],
    score: null,
    level: "potential",
    factors: [
      { label: "Image similarity", value: "Pending Phase 2" },
      { label: "Text similarity", value: "Pending Phase 2" },
      { label: "Category", value: "Same category" },
      { label: "Date compatibility", value: "Found after loss date" },
    ],
  },
  {
    id: "m2",
    lost: reports[1],
    found: reports[5],
    score: null,
    level: "low",
    factors: [
      { label: "Image similarity", value: "Pending Phase 2" },
      { label: "Text similarity", value: "Pending Phase 2" },
      { label: "Category", value: "Same category" },
      { label: "Date compatibility", value: "Within 14 days" },
    ],
  },
];

export const claims: Claim[] = [
  { id: "c1", itemTitle: "Black leather wallet", submitted: "2026-12-01", status: "under_review", verification: "Awaiting private details review", claimant: "Sample User", note: "Described the card hidden inside the wallet." },
  { id: "c2", itemTitle: "Set of three keys", submitted: "2026-12-08", status: "more_info", verification: "More information requested", claimant: "Sample Claimant", note: "Please describe the key ring tag." },
  { id: "c3", itemTitle: "Student ID card holder", submitted: "2026-11-22", status: "completed", verification: "Verified and returned", claimant: "Sample User", note: "Item returned at the admin office." },
  { id: "c4", itemTitle: "Silver laptop 14 inch", submitted: "2026-12-03", status: "pending", verification: "Not reviewed yet", claimant: "Sample User", note: "Provided the sticker description." },
];

export const notifications: AppNotification[] = [
  { id: "n1", type: "match", title: "Possible match found", message: "A found report may be similar to your lost wallet.", time: "2 hours ago", read: false, href: "/matches" },
  { id: "n2", type: "claim", title: "More information requested", message: "The owner asked for extra details on your key claim.", time: "Yesterday", read: false, href: "/claims" },
  { id: "n3", type: "report", title: "Report status changed", message: "Your scarf report was closed.", time: "3 days ago", read: true, href: "/reports" },
  { id: "n4", type: "claim", title: "Claim completed", message: "Your ID card holder was marked as returned.", time: "1 week ago", read: true, href: "/claims" },
];

export const users: UserRecord[] = [
  { id: "u1", name: "Sample User", email: "user1@example.com", role: "user", status: "active", reports: 5, joined: "2026-09-12" },
  { id: "u2", name: "Sample Finder", email: "user2@example.com", role: "user", status: "active", reports: 2, joined: "2026-10-03" },
  { id: "u3", name: "Sample Claimant", email: "user3@example.com", role: "user", status: "suspended", reports: 1, joined: "2026-10-21" },
  { id: "u4", name: "Sample Admin", email: "admin@example.com", role: "admin", status: "active", reports: 0, joined: "2026-08-30" },
];

export const monthlyReports = [
  { label: "Jul", lost: 12, found: 8 },
  { label: "Aug", lost: 18, found: 11 },
  { label: "Sep", lost: 26, found: 17 },
  { label: "Oct", lost: 22, found: 19 },
  { label: "Nov", lost: 31, found: 24 },
  { label: "Dec", lost: 19, found: 15 },
];

export const categoryShare = [
  { label: "Electronics", value: 32 },
  { label: "Wallets", value: 24 },
  { label: "Bags", value: 18 },
  { label: "Keys", value: 12 },
  { label: "Other", value: 14 },
];

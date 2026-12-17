import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MatchCard, NotificationList, StatusBadge } from "./shared";
import type { MatchSuggestion, Report } from "@/lib/types";

const report = (kind: "lost" | "found"): Report => ({
  id: kind, kind, title: `${kind} wallet`, category: "Wallets", categoryId: "c", color: "Black", description: "d", features: "", date: "2026-01-10",
  location: "Library", status: "active", images: [], isOwner: true,
});
const match = (over: Partial<MatchSuggestion> = {}): MatchSuggestion => ({
  id: "m1", lost: report("lost"), found: report("found"), score: 0.82, imageSimilarity: 0.9, textSimilarity: null, attributeSimilarity: 1, locationSimilarity: 0.3,
  level: "strong", status: "suggested", explanation: "Factors: same category.", role: "lost_owner", claimStatus: null, ...over,
});
afterEach(cleanup);
const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

describe("match results rendering", () => {
  it("shows a similarity score, level and claim action, not an ownership probability", () => {
    wrap(<MatchCard match={match()} />);
    expect(screen.getByText("82%")).toBeTruthy();
    expect(screen.getByText("Strong possible match")).toBeTruthy();
    expect(screen.getByText(/not a probability of ownership/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit claim" })).toBeTruthy();
  });
  it("marks unavailable signals and hides the claim button when a claim exists", () => {
    wrap(<MatchCard match={match({ claimStatus: "pending" })} />);
    expect(screen.getByText("Not available")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Submit claim" })).toBeNull();
    expect(screen.getByText("Pending")).toBeTruthy();
  });
  it("lets finders review claims instead of claiming", () => {
    wrap(<MatchCard match={match({ role: "found_owner" })} />);
    expect(screen.getByRole("link", { name: "Review claims" })).toBeTruthy();
  });
});

describe("shared components", () => {
  it("renders status badges and unread notifications", () => {
    render(<StatusBadge status="resolved" />);
    expect(screen.getByText("Resolved")).toBeTruthy();
    render(<NotificationList onRead={() => undefined} items={[{ id: "1", type: "match", title: "Possible match found", message: "m", time: new Date().toISOString(), read: false, href: "/matches" }]} />);
    expect(screen.getByLabelText("Unread")).toBeTruthy();
  });
});

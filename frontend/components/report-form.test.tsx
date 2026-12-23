import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/components/map-picker", () => ({ MapPicker: () => <div>map</div> }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  reportService: { categories: async () => [{ id: "c1", name: "Wallets", description: "" }] },
}));
import { ReportForm } from "./report-form";

const wrap = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe("report wizard", () => {
  it("blocks the next step until the current step is valid and shows clear messages", async () => {
    wrap(<ReportForm kind="lost" />);
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(await screen.findByText("Title must be at least 3 characters")).toBeTruthy();
    expect(screen.getByText("Select a category")).toBeTruthy();
    expect(screen.queryByText("Describe it")).toBeNull(); // still on step 1
  });

  it("moves forward when valid and saves a draft in the browser without photos", async () => {
    wrap(<ReportForm kind="lost" />);
    fireEvent.change(screen.getByPlaceholderText("e.g. Black leather wallet"), { target: { value: "Black wallet" } });
    await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(1));
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "c1" } });
    fireEvent.click(screen.getByRole("button", { name: /Next/ }));
    expect(await screen.findByText("Describe it")).toBeTruthy();
    const draft = JSON.parse(localStorage.getItem("findly-draft-lost") ?? "{}");
    expect(draft.title).toBe("Black wallet");
    expect("images" in draft).toBe(false);
  });
});

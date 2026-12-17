import { describe, expect, it } from "vitest";
import { foundReportSchema, loginSchema, lostReportSchema, registerSchema, resetSchema } from "./schemas";

const valid = { title: "Black wallet", category: "c1", description: "A slim black leather wallet", color: "Black", date: "2026-01-10", location: "Main Library", images: [] };
const file = new File(["x"], "a.png", { type: "image/png" });

describe("form validation", () => {
  it("rejects bad login input", () => {
    expect(loginSchema.safeParse({ email: "nope", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success).toBe(true);
  });
  it("requires a strong, matching password on registration", () => {
    const base = { fullName: "Ali Khan", email: "ali@example.com" };
    expect(registerSchema.safeParse({ ...base, password: "short1", confirmPassword: "short1" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "NoNumbersHere", confirmPassword: "NoNumbersHere" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "Passw0rd123", confirmPassword: "Different123" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: "Passw0rd123", confirmPassword: "Passw0rd123" }).success).toBe(true);
    expect(resetSchema.safeParse({ password: "Passw0rd123", confirmPassword: "Passw0rd123" }).success).toBe(true);
  });
  it("validates report dates and required fields", () => {
    expect(lostReportSchema.safeParse(valid).success).toBe(true);
    expect(lostReportSchema.safeParse({ ...valid, date: "2999-01-01" }).success).toBe(false);
    expect(lostReportSchema.safeParse({ ...valid, title: "x" }).success).toBe(false);
    expect(lostReportSchema.safeParse({ ...valid, category: "" }).success).toBe(false);
  });
  it("limits images and requires one for found reports", () => {
    expect(foundReportSchema.safeParse(valid).success).toBe(false);
    expect(foundReportSchema.safeParse({ ...valid, images: [file] }).success).toBe(true);
    expect(lostReportSchema.safeParse({ ...valid, images: Array(6).fill(file) }).success).toBe(false);
  });
});

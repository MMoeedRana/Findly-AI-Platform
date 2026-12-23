"use client";

// Platform branding (name, colors, navigation links) is stored by the backend and edited by administrators.
// This file applies it: colors become CSS variables, the name and links are read with useBrand().
import { usePathname } from "next/navigation";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { brandingService } from "@/lib/api";
import type { BrandColorKey, Branding } from "@/lib/types";

const l = (label: string, href: string, icon: Branding["links"]["public"][number]["icon"]) => ({ label, href, icon, visible: true });
// Fallback used only until the server answers. Keep in sync with backend/app/modules/branding.py.
export const DEFAULT_BRAND: Branding = {
  name: "Findly AI",
  tagline: "A smart lost and found platform for universities. AI-assisted suggestions help people find their belongings faster.",
  footer_text: "Final year project, Department of Computer Science.",
  colors: { primary: "#4f46e5", accent: "#0d9488", sidebar: "#0f1b3d", footer: "#0a1230", background: "#f4f6fa", text: "#0f172a", card: "#ffffff", border: "#e2e8f0", muted: "#64748b" },
  links: {
    public: [l("Home", "/", "home"), l("Search items", "/search", "search"), l("About", "/about", "info"), l("Help", "/help", "help")],
    user: [l("Dashboard", "/dashboard", "dashboard"), l("Report Lost", "/report/lost", "lost"), l("Report Found", "/report/found", "found"), l("My Reports", "/reports", "reports"), l("Matches", "/matches", "matches"),
      l("Claims", "/claims", "claims"), l("Notifications", "/notifications", "bell"), l("Profile", "/profile", "user"), l("Settings", "/settings", "settings")],
    admin: [l("Overview", "/admin", "dashboard"), l("Users", "/admin/users", "users"), l("Reports", "/admin/reports", "flag"), l("Claims", "/admin/claims", "gavel"), l("Matches", "/admin/matches", "matches"), l("AI processing", "/admin/ai", "chart"),
      l("Analytics", "/admin/analytics", "chart"), l("Branding", "/admin/branding", "palette"), l("Settings", "/admin/settings", "settings")],
  },
};

export const COLOR_VARS: Record<BrandColorKey, string> = {
  primary: "--color-indigo-brand", accent: "--color-teal-brand", sidebar: "--color-navy-900", footer: "--color-navy-950",
  background: "--color-background", text: "--color-foreground", card: "--color-card", border: "--color-border", muted: "--color-muted",
};
export const CACHE_KEY = "findly-brand-colors";

export function applyColors(colors: Branding["colors"]) {
  const vars: Record<string, string> = {};
  (Object.keys(COLOR_VARS) as BrandColorKey[]).forEach((k) => { vars[COLOR_VARS[k]] = colors[k]; });
  Object.entries(vars).forEach(([k, v]) => document.documentElement.style.setProperty(k, v));
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(vars)); } catch { /* storage unavailable */ }
}

function channel(v: number) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
const luminance = (hex: string) => 0.2126 * channel(parseInt(hex.slice(1, 3), 16)) + 0.7152 * channel(parseInt(hex.slice(3, 5), 16)) + 0.0722 * channel(parseInt(hex.slice(5, 7), 16));
/** WCAG contrast ratio of two #rrggbb colors (1 to 21). */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function useBrand(): Branding {
  const { data } = useQuery({ queryKey: ["branding"], queryFn: brandingService.get, staleTime: 5 * 60_000, retry: 0 });
  return data ?? DEFAULT_BRAND;
}

export function BrandProvider({ children }: { children: React.ReactNode }) {
  const brand = useBrand();
  const pathname = usePathname();
  React.useEffect(() => { applyColors(brand.colors); }, [brand.colors]);
  React.useEffect(() => {
    // Replace every existing icon link with the configured favicon (or restore the default one).
    document.querySelectorAll("link[rel~='icon']").forEach((n) => n.remove());
    const link = document.createElement("link");
    link.rel = "icon";
    link.href = brand.favicon || "/favicon.ico";
    document.head.appendChild(link);
  }, [brand.favicon]);
  React.useEffect(() => {
    // Page titles come from static metadata that says "Findly AI"; show the configured name instead.
    const t = window.setTimeout(() => { document.title = document.title.replace(/Findly AI/g, brand.name); }, 50);
    return () => window.clearTimeout(t);
  }, [brand.name, pathname]);
  return <>{children}</>;
}

/** The configured platform name, for use inside text in server-rendered pages. */
export function BrandName() {
  return <>{useBrand().name}</>;
}

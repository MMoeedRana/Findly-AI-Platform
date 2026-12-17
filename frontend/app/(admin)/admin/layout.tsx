import { DashboardShell } from "@/components/layout";

// Phase 1: layout separation only. Role checks (admin-only access) are enforced by the backend in Phase 2.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell admin>{children}</DashboardShell>;
}

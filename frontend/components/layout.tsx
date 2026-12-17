"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BarChart3, Bell, ClipboardList, FileSearch, Flag, Gavel, Home, LayoutDashboard, LogOut, Menu, PackageCheck, PackageSearch,
  Search, Settings, ShieldCheck, Sparkles, User, Users, X, type LucideIcon,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthGuard, useMe } from "@/components/auth";
import { Button } from "@/components/ui";
import { authService, notificationService } from "@/lib/api";
import { cn } from "@/lib/utils";

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2 font-bold" aria-label="Findly AI home">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-brand to-teal-brand text-white">
        <Search className="h-5 w-5" />
      </span>
      <span className={cn("text-lg tracking-tight", light ? "text-white" : "text-navy-900")}>Findly AI</span>
    </Link>
  );
}

const publicLinks = [
  { href: "/", label: "Home" },
  { href: "/search", label: "Search items" },
  { href: "/about", label: "About" },
  { href: "/help", label: "Help" },
];

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const { data: me } = useMe();
  const authLinks = me ? (
    <Button asChild size="sm"><Link href="/dashboard">Dashboard</Link></Button>
  ) : (
    <>
      <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>
      <Button asChild size="sm"><Link href="/register">Get started</Link></Button>
    </>
  );
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {publicLinks.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "rounded-lg px-3 py-2 text-sm font-medium",
                pathname === l.href ? "bg-slate-100 text-navy-900" : "text-slate-600 hover:text-navy-900",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 md:flex">{authLinks}</div>
        <button className="cursor-pointer rounded-lg p-2 md:hidden" aria-label="Toggle menu" onClick={() => setOpen(!open)}>
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-border bg-white px-4 pb-4 md:hidden">
          {publicLinks.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 text-sm font-medium text-slate-700">
              {l.label}
            </Link>
          ))}
          <div className="mt-2 flex gap-2">{authLinks}</div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="bg-navy-950 text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-3 max-w-sm text-sm text-slate-400">
            A smart lost and found platform for universities. AI-assisted suggestions help people find their belongings faster.
          </p>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold text-white">Platform</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/report/lost" className="hover:text-white">Report lost item</Link></li>
            <li><Link href="/report/found" className="hover:text-white">Report found item</Link></li>
            <li><Link href="/search" className="hover:text-white">Search items</Link></li>
            <li><Link href="/about" className="hover:text-white">About</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-3 text-sm font-semibold text-white">Support</h4>
          <ul className="space-y-2 text-sm">
            <li><Link href="/help" className="hover:text-white">Help and FAQ</Link></li>
            <li><Link href="/login" className="hover:text-white">Log in</Link></li>
            <li><Link href="/register" className="hover:text-white">Create account</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-slate-500">
        © 2026 Findly AI. Final year project, Department of Computer Science.
      </div>
    </footer>
  );
}

/* ---------- Dashboard shell (sidebar + topbar) ---------- */
interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const userNav: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/report/lost", label: "Report Lost", icon: PackageSearch },
  { href: "/report/found", label: "Report Found", icon: PackageCheck },
  { href: "/reports", label: "My Reports", icon: ClipboardList },
  { href: "/matches", label: "Matches", icon: Sparkles },
  { href: "/claims", label: "Claims", icon: FileSearch },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

export const adminNav: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/reports", label: "Reports", icon: Flag },
  { href: "/admin/claims", label: "Claims", icon: Gavel },
  { href: "/admin/matches", label: "Matches", icon: Sparkles },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function SidebarContent({ items, admin, onNavigate }: { items: NavItem[]; admin?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useMe();
  async function logout() {
    await authService.logout().catch(() => undefined);
    qc.clear();
    router.push("/login");
  }
  return (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-5">
        <Logo light />
      </div>
      {admin && (
        <div className="mx-4 mt-4 flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-semibold text-teal-300">
          <ShieldCheck className="h-4 w-4" /> Admin area
        </div>
      )}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Dashboard">
        {[...items, ...(me?.role === "admin" && !admin ? [{ href: "/admin", label: "Admin panel", icon: ShieldCheck }] : [])].map((item) => {
          const active = item.href === "/admin" || item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white",
              )}
            >
              <item.icon className="h-5 w-5" /> {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="space-y-1 border-t border-white/10 p-3 text-sm">
        <Link href={admin ? "/dashboard" : "/"} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-slate-300 hover:bg-white/10">
          <Home className="h-5 w-5" /> {admin ? "User view" : "Public site"}
        </Link>
        <button onClick={logout} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-slate-300 hover:bg-white/10">
          <LogOut className="h-5 w-5" /> Log out
        </button>
      </div>
    </div>
  );
}

export function DashboardShell({ children, admin }: { children: React.ReactNode; admin?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const { data: me } = useMe();
  const { data: unread } = useQuery({ queryKey: ["unread"], queryFn: notificationService.unreadCount, enabled: !!me, refetchInterval: 30_000 });
  const initials = (me?.name ?? "?").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const items = admin ? adminNav : userNav;
  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">
        <SidebarContent items={items} admin={admin} />
      </aside>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/60 lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85%] shadow-xl lg:hidden">
            <DialogPrimitive.Title className="sr-only">Navigation menu</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Dashboard navigation links</DialogPrimitive.Description>
            <SidebarContent items={items} admin={admin} onNavigate={() => setOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button className="cursor-pointer rounded-lg p-2 hover:bg-slate-100 lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
              <Menu className="h-6 w-6" />
            </button>
            <span className="font-semibold text-navy-900 lg:hidden">Findly AI</span>
            <span className="hidden text-sm font-medium text-muted lg:block">{admin ? "Administration" : "My workspace"}</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/notifications" className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100" aria-label="Notifications">
              <Bell className="h-5 w-5" />
              {!!unread && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-brand px-1 text-[10px] font-bold text-white">{unread > 99 ? "99+" : unread}</span>}
            </Link>
            <Link href="/profile" className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-brand" aria-label="Profile">
              {initials}
            </Link>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8"><AuthGuard admin={admin}>{children}</AuthGuard></main>
      </div>
    </div>
  );
}

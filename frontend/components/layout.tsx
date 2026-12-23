"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  BarChart3, Bell, ClipboardList, FileSearch, Flag, Gavel, Home, LayoutDashboard, LogOut, Menu, PackageCheck, PackageSearch,
  CircleHelp, Info, Link2, Palette, Search, Settings, ShieldCheck, Sparkles, User, Users, X, type LucideIcon,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthGuard, useMe } from "@/components/auth";
import { Button } from "@/components/ui";
import { useBrand } from "@/components/brand";
import { authService, notificationService } from "@/lib/api";
import type { BrandIcon, BrandLink } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<BrandIcon, LucideIcon> = {
  home: Home, search: Search, info: Info, help: CircleHelp, dashboard: LayoutDashboard, lost: PackageSearch, found: PackageCheck, reports: ClipboardList, matches: Sparkles, claims: FileSearch,
  bell: Bell, user: User, settings: Settings, users: Users, flag: Flag, gavel: Gavel, chart: BarChart3, palette: Palette, link: Link2,
};
export const brandIcon = (name: BrandIcon) => ICONS[name] ?? Link2;
const isExternal = (href: string) => href.startsWith("https://");
/** A link from the branding settings: internal paths use the router, https links open in a new tab. */
function BrandAnchor({ link, ...props }: { link: BrandLink } & Omit<React.ComponentProps<typeof Link>, "href">) {
  return isExternal(link.href) ? <a href={link.href} target="_blank" rel="noopener noreferrer" {...(props as object)} /> : <Link href={link.href} {...props} />;
}

export function Logo({ light }: { light?: boolean }) {
  const { name, logo } = useBrand();
  return (
    <Link href="/" className="group flex items-center gap-2.5 font-bold" aria-label={`${name} home`}>
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="h-9 w-9 rounded-xl object-contain" />
      ) : (
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-brand to-teal-brand text-white shadow-md shadow-indigo-brand/30 transition-transform group-hover:rotate-6">
          <Search className="h-5 w-5" />
        </span>
      )}
      <span className={cn("text-lg tracking-tight", light ? "text-white" : "text-foreground")}>{name}</span>
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const { data: me } = useMe();
  const publicLinks = useBrand().links.public.filter((x) => x.visible);
  React.useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  const authLinks = me ? (
    <Button asChild size="sm"><Link href="/dashboard">Dashboard</Link></Button>
  ) : (
    <>
      <Button asChild variant="ghost" size="sm"><Link href="/login">Log in</Link></Button>
      <Button asChild size="sm" variant="indigo" className="shadow-md shadow-indigo-brand/25"><Link href="/register">Get started</Link></Button>
    </>
  );
  return (
    <header className={cn("sticky top-0 z-40 border-b bg-white/80 backdrop-blur-xl transition-shadow", scrolled ? "border-border shadow-soft" : "border-transparent")}>
      <div className="flex h-16 items-center justify-between px-3 sm:px-5 lg:px-8">
        <Logo />
        <nav className="hidden items-center gap-1 rounded-full border border-border bg-white/70 p-1 md:flex" aria-label="Main">
          {publicLinks.map((l) => {
            const active = pathname === l.href;
            return (
              <BrandAnchor key={l.href} link={l} className={cn("relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors", active ? "text-white" : "text-slate-600 hover:text-foreground")}>
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-navy-900" transition={{ type: "spring", stiffness: 380, damping: 30 }} />}
                <span className="relative">{l.label}</span>
              </BrandAnchor>
            );
          })}
        </nav>
        <div className="hidden items-center gap-2 md:flex">{authLinks}</div>
        <button className="cursor-pointer rounded-lg p-2 md:hidden" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-border bg-white md:hidden">
            <div className="px-4 pb-4">
              {publicLinks.map((l) => (
                <BrandAnchor key={l.href} link={l} onClick={() => setOpen(false)} className={cn("block rounded-lg px-3 py-3 text-sm font-medium", pathname === l.href ? "bg-slate-100 text-foreground" : "text-slate-700")}>
                  {l.label}
                </BrandAnchor>
              ))}
              <div className="mt-2 flex gap-2">{authLinks}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

export function Footer() {
  const brand = useBrand();
  return (
    <footer className="bg-navy-950 text-slate-300">
      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-3 max-w-sm text-sm text-slate-400">{brand.tagline}</p>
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
        © 2026 {brand.name}. {brand.footer_text}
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
            <BrandAnchor
              key={item.href}
              link={{ ...item, icon: "link", visible: true }}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-white/15 text-white" : "text-slate-300 hover:bg-white/10 hover:text-white",
              )}
            >
              <item.icon className="h-5 w-5" /> {item.label}
            </BrandAnchor>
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
  const { name, links } = useBrand();
  const items: NavItem[] = (admin ? links.admin : links.user).filter((x) => x.visible).map((x) => ({ href: x.href, label: x.label, icon: brandIcon(x.icon) }));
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
            <span className="font-semibold text-foreground lg:hidden">{name}</span>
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

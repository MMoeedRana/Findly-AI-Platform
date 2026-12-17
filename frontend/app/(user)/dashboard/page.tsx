"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ClipboardList, FileSearch, PackageCheck, PackageSearch, Sparkles } from "lucide-react";
import { Button, Card, Skeleton } from "@/components/ui";
import { ItemCard, ListSkeleton, MatchLevelBadge, PageHeader, PreviewBadge, StatCard } from "@/components/shared";
import { claimService, matchService, reportService } from "@/lib/api";

export default function DashboardPage() {
  const reports = useQuery({ queryKey: ["reports"], queryFn: reportService.list });
  const matches = useQuery({ queryKey: ["matches"], queryFn: matchService.list });
  const claims = useQuery({ queryKey: ["claims"], queryFn: claimService.list });

  const mine = reports.data ?? [];
  const pending = (claims.data ?? []).filter((c) => c.status === "pending" || c.status === "under_review").length;

  return (
    <>
      <PageHeader
        title="Welcome back, Sample"
        description="Here is an overview of your reports and activity."
        actions={<><Button asChild variant="outline"><Link href="/report/found">Report found</Link></Button><Button asChild><Link href="/report/lost">Report lost</Link></Button></>}
      />
      <div className="mb-3 flex items-center gap-2 text-sm text-muted"><PreviewBadge /> Figures below come from sample data until the backend is connected.</div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Lost reports" value={reports.isLoading ? "…" : mine.filter((r) => r.kind === "lost").length} icon={PackageSearch} />
        <StatCard label="Found reports" value={reports.isLoading ? "…" : mine.filter((r) => r.kind === "found").length} icon={PackageCheck} tone="teal" />
        <StatCard label="Possible matches" value={matches.isLoading ? "…" : (matches.data ?? []).length} icon={Sparkles} tone="blue" />
        <StatCard label="Pending claims" value={claims.isLoading ? "…" : pending} icon={FileSearch} tone="amber" />
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold text-navy-900">Recent reports</h2>
      {reports.isLoading ? <ListSkeleton count={3} /> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{mine.slice(0, 3).map((r) => <ItemCard key={r.id} report={r} />)}</div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
          <h2 className="mb-3 text-lg font-bold text-navy-900">Recent matching activity</h2>
          {matches.isLoading ? <Skeleton className="h-20 w-full" /> : (
            <ul className="divide-y divide-border">
              {(matches.data ?? []).map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="truncate font-medium text-slate-900">{m.lost.title}</p><p className="text-xs text-muted">Suggestion pending review</p></div>
                  <MatchLevelBadge level={m.level} />
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="ghost" size="sm" className="mt-2"><Link href="/matches">View all matches</Link></Button>
        </Card>
        <Card className="min-w-0 p-5">
          <h2 className="mb-3 text-lg font-bold text-navy-900">Quick actions</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { href: "/report/lost", label: "Report lost item", icon: PackageSearch },
              { href: "/report/found", label: "Report found item", icon: PackageCheck },
              { href: "/reports", label: "Manage my reports", icon: ClipboardList },
              { href: "/claims", label: "Track my claims", icon: FileSearch },
            ].map((a) => (
              <Link key={a.href} href={a.href} className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm font-semibold text-slate-800 hover:border-indigo-brand hover:bg-indigo-50/40">
                <a.icon className="h-5 w-5 text-indigo-brand" />{a.label}
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}

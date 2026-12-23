"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Clock, FileSearch, PackageCheck, PackageSearch, Sparkles, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { BarChart, ErrorState, PageHeader, StatCard } from "@/components/shared";
import { adminService } from "@/lib/api";
import { timeAgo } from "@/lib/utils";

export default function AdminOverview() {
  const stats = useQuery({ queryKey: ["admin", "analytics"], queryFn: adminService.analytics });
  const audit = useQuery({ queryKey: ["admin", "audit"], queryFn: adminService.audit });
  if (stats.isError) return <ErrorState error={stats.error} onRetry={() => stats.refetch()} />;
  const t = stats.data?.totals;
  const v = (n?: number) => (stats.isLoading ? "…" : (n ?? 0));
  return (
    <>
      <PageHeader title="Admin overview" description="Live platform totals from the database." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total users" value={v(t?.users)} icon={Users} />
        <StatCard label="Lost reports" value={v(t?.lost_reports)} icon={PackageSearch} tone="blue" />
        <StatCard label="Found reports" value={v(t?.found_reports)} icon={PackageCheck} tone="teal" />
        <StatCard label="Potential matches" value={v(t?.matches)} icon={Sparkles} tone="blue" />
        <StatCard label="Pending claims" value={v(t?.pending_claims)} icon={FileSearch} tone="amber" />
        <StatCard label="Resolved reports" value={v(t?.resolved_reports)} icon={Clock} tone="teal" />
        <StatCard label="Approved claims" value={v(t?.approved_claims)} icon={FileSearch} tone="blue" hint="Human-approved, not yet returned" />
        <StatCard label="Confirmed returns" value={v(t?.completed_claims)} icon={PackageCheck} tone="teal" hint="Finder and claimant both confirmed" />
        <StatCard label="Failed AI jobs" value={v(t?.failed_jobs)} icon={Sparkles} tone="amber" hint="See AI processing" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold text-foreground">Reports over time (last 6 months)</h2>
          {(stats.data?.reports_over_time.length ?? 0) === 0 ? <p className="text-sm text-muted">No reports in this period yet.</p> : <BarChart data={stats.data!.reports_over_time.map((m) => ({ label: m.month.slice(5), lost: m.lost, found: m.found }))} />}
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-lg font-bold text-foreground">Recent activity</h2>
          {(audit.data?.length ?? 0) === 0 ? <p className="text-sm text-muted">No activity recorded yet.</p> : (
            <ul className="space-y-3 text-sm text-slate-600">{audit.data!.map((a) => <li key={a.id} className="border-l-2 border-indigo-brand pl-3"><span className="font-medium text-slate-800">{a.action.replaceAll("_", " ")}</span><br /><span className="text-xs text-muted">{timeAgo(a.created_at)}</span></li>)}</ul>
          )}
          <Button asChild variant="ghost" size="sm" className="mt-3"><Link href="/admin/analytics">Open analytics</Link></Button>
        </Card>
      </div>
    </>
  );
}

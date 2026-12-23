"use client";

import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { BarChart, ErrorState, PageHeader, ShareBars } from "@/components/shared";
import { adminService, API_BASE_URL } from "@/lib/api";

async function download(name: string) {
  const res = await fetch(`${API_BASE_URL}/admin/export/${name}.csv`, { credentials: "include" });
  if (!res.ok) { window.alert("Export failed"); return; }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = `findly-${name}.csv`; a.click();
  URL.revokeObjectURL(url);
}

export default function AdminAnalytics() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["admin", "analytics"], queryFn: adminService.analytics });
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  if (isLoading || !data) return <PageHeader title="Analytics" description="Loading…" />;
  const { lost_reports: lost, found_reports: found } = data.totals;
  const total = lost + found;
  const cats = data.category_distribution;
  const catTotal = cats.reduce((s, c) => s + c.count, 0);
  return (
    <>
      <PageHeader title="Analytics" description="Calculated from the database." actions={<>{["reports", "claims", "matches"].map((n) => <Button key={n} size="sm" variant="outline" onClick={() => void download(n)}><Download className="h-4 w-4" />{n} CSV</Button>)}</>} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold text-foreground">Reports over time</h2>
          {data.reports_over_time.length === 0 ? <p className="text-sm text-muted">No reports yet.</p> : <BarChart data={data.reports_over_time.map((m) => ({ label: m.month, lost: m.lost, found: m.found }))} />}
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold text-foreground">Lost vs found</h2>
          {total === 0 ? <p className="text-sm text-muted">No reports yet.</p> : (
            <>
              <div className="flex h-4 overflow-hidden rounded-full bg-slate-100"><div className="bg-indigo-brand" style={{ width: `${(lost / total) * 100}%` }} /><div className="flex-1 bg-teal-brand" /></div>
              <div className="mt-3 flex justify-between text-sm"><span className="text-indigo-brand">Lost: {lost}</span><span className="text-teal-brand">Found: {found}</span></div>
            </>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold text-foreground">Category distribution</h2>
          {catTotal === 0 ? <p className="text-sm text-muted">No reports yet.</p> : <ShareBars data={cats.map((c) => ({ label: c.category, value: Math.round((c.count / catTotal) * 100) }))} />}
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-lg font-bold text-foreground">Match counts</h2>
          <ul className="space-y-1 text-sm">{Object.entries(data.match_status_counts).map(([k, v]) => <li key={k} className="flex justify-between"><span className="capitalize text-slate-600">{k}</span><span className="font-semibold">{v}</span></li>)}</ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold text-foreground">Most common colors</h2>
          {data.color_distribution.length === 0 ? <p className="text-sm text-muted">No reports yet.</p> : <ShareBars data={data.color_distribution.map((c) => ({ label: c.color, value: Math.round((c.count / total) * 100) }))} />}
        </Card>
        <Card className="p-5">
          <h2 className="mb-1 text-lg font-bold text-foreground">Suggestions (AI similarity)</h2>
          <p className="mb-3 text-xs text-muted">Computed scores only. They are not decisions.</p>
          <ul className="space-y-1 text-sm">{[["Suggested", data.matches.suggested], ["Strong possible", data.matches.strong], ["Potential", data.matches.potential], ["Marked valid by admin", data.matches.marked_valid], ["Marked invalid by admin", data.matches.marked_invalid]].map(([k, v]) => <li key={k} className="flex justify-between"><span className="text-slate-600">{k}</span><span className="font-semibold">{v}</span></li>)}</ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-1 text-lg font-bold text-foreground">Claims (human decisions)</h2>
          <p className="mb-3 text-xs text-muted">Approved by a finder or admin, and returns confirmed by both people.</p>
          <ul className="space-y-1 text-sm">{[["Claims submitted", data.claims.total], ["Approved", data.claims.approved], ["Approval rate", data.claims.approval_rate === null ? "n/a" : `${Math.round(data.claims.approval_rate * 100)}%`], ["Confirmed returns", data.claims.confirmed_returns], ["Average days to return", data.claims.avg_days_to_return ?? "n/a"]].map(([k, v]) => <li key={k as string} className="flex justify-between"><span className="text-slate-600">{k}</span><span className="font-semibold">{v}</span></li>)}</ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-lg font-bold text-foreground">AI processing jobs</h2>
          <ul className="space-y-1 text-sm">{["done", "failed", "queued", "running"].map((k) => <li key={k} className="flex justify-between"><span className="capitalize text-slate-600">{k}</span><span className="font-semibold">{data.ai_jobs[k] ?? 0}</span></li>)}</ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-2 text-lg font-bold text-foreground">Resolution statistics</h2>
          <p className="text-3xl font-bold text-foreground">{Math.round(data.resolution_rate * 100)}%</p>
          <p className="text-sm text-muted">{data.totals.resolved_reports} of {total} reports resolved</p>
        </Card>
      </div>
    </>
  );
}

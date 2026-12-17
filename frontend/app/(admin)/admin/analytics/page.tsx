import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { BarChart, Notice, PageHeader, ShareBars } from "@/components/shared";
import { categoryShare, monthlyReports } from "@/lib/data";

export const metadata: Metadata = { title: "Analytics" };

export default function AdminAnalytics() {
  const lost = monthlyReports.reduce((s, m) => s + m.lost, 0);
  const found = monthlyReports.reduce((s, m) => s + m.found, 0);
  return (
    <>
      <PageHeader title="Analytics" description="Trends in reports, categories and resolutions." />
      <div className="mb-5"><Notice tone="warn">All charts on this page use demo data for layout preview only. They do not describe real activity.</Notice></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5 lg:col-span-2"><h2 className="mb-4 text-lg font-bold text-navy-900">Reports over time (demo)</h2><BarChart data={monthlyReports} /></Card>
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold text-navy-900">Lost vs found (demo)</h2>
          <div className="flex h-4 overflow-hidden rounded-full"><div className="bg-indigo-brand" style={{ width: `${(lost / (lost + found)) * 100}%` }} /><div className="flex-1 bg-teal-brand" /></div>
          <div className="mt-3 flex justify-between text-sm"><span className="text-indigo-brand">Lost: {lost}</span><span className="text-teal-brand">Found: {found}</span></div>
        </Card>
        <Card className="p-5"><h2 className="mb-4 text-lg font-bold text-navy-900">Category distribution (demo)</h2><ShareBars data={categoryShare} /></Card>
        <Card className="p-5 lg:col-span-2">
          <h2 className="mb-2 text-lg font-bold text-navy-900">Resolution statistics</h2>
          <p className="text-sm text-muted">Resolution and recovery rates will be calculated from real report data in Phase 2.</p>
        </Card>
      </div>
    </>
  );
}

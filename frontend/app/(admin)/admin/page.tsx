"use client";

import Link from "next/link";
import { Clock, FileSearch, PackageCheck, PackageSearch, Sparkles, Users } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { BarChart, Notice, PageHeader, PreviewBadge, StatCard } from "@/components/shared";
import { monthlyReports } from "@/lib/data";

const activity = [
  "New lost report submitted (sample)",
  "Claim moved to under review (sample)",
  "User account suspended (sample)",
  "Match marked as invalid (sample)",
];

export default function AdminOverview() {
  return (
    <>
      <PageHeader title="Admin overview" description="Platform activity at a glance." actions={<PreviewBadge />} />
      <div className="mb-5"><Notice tone="warn">Figures are placeholders (not real counts). Live statistics come from the database in Phase 2.</Notice></div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Total users" value="—" icon={Users} hint="Connected in Phase 2" />
        <StatCard label="Lost reports" value="—" icon={PackageSearch} tone="blue" hint="Connected in Phase 2" />
        <StatCard label="Found reports" value="—" icon={PackageCheck} tone="teal" hint="Connected in Phase 2" />
        <StatCard label="Potential matches" value="—" icon={Sparkles} tone="blue" hint="Connected in Phase 2" />
        <StatCard label="Pending claims" value="—" icon={FileSearch} tone="amber" hint="Connected in Phase 2" />
        <StatCard label="Resolved reports" value="—" icon={Clock} tone="teal" hint="Connected in Phase 2" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-lg font-bold text-navy-900">Reports over time</h2><PreviewBadge text="Demo chart" /></div>
          <BarChart data={monthlyReports} />
        </Card>
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-lg font-bold text-navy-900">Recent activity</h2><PreviewBadge /></div>
          <ul className="space-y-3 text-sm text-slate-600">{activity.map((a) => <li key={a} className="border-l-2 border-indigo-brand pl-3">{a}</li>)}</ul>
          <Button asChild variant="ghost" size="sm" className="mt-3"><Link href="/admin/analytics">Open analytics</Link></Button>
        </Card>
      </div>
    </>
  );
}

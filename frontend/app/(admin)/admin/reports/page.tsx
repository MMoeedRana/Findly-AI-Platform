"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, ConfirmDialog, Tabs } from "@/components/ui";
import { DataTable, PageHeader, PreviewBadge, StatusBadge } from "@/components/shared";
import { reportService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ReportKind, ReportStatus } from "@/lib/types";

const actions: { label: string; status: ReportStatus; danger?: boolean }[] = [
  { label: "Approve", status: "active" },
  { label: "Hide", status: "hidden", danger: true },
  { label: "Close", status: "closed", danger: true },
];

export default function AdminReports() {
  const { data, isLoading } = useQuery({ queryKey: ["reports"], queryFn: reportService.list });
  const [kind, setKind] = useState<ReportKind>("lost");
  const [override, setOverride] = useState<Record<string, ReportStatus>>({});
  const rows = (data ?? []).filter((r) => r.kind === kind).map((r) => ({ ...r, status: override[r.id] ?? r.status }));

  return (
    <>
      <PageHeader title="Manage reports" description="Moderate lost and found reports." actions={<PreviewBadge />} />
      <div className="mb-4"><Tabs value={kind} onChange={setKind} options={[{ value: "lost", label: "Lost reports" }, { value: "found", label: "Found reports" }]} /></div>
      <DataTable
        loading={isLoading}
        rows={rows}
        columns={[
          { header: "Report", cell: (r) => <div><p className="font-semibold text-slate-900">{r.title}</p><p className="text-xs text-muted">{r.category} · {r.location}</p></div> },
          { header: "Reporter", cell: (r) => r.owner },
          { header: "Date", cell: (r) => formatDate(r.date) },
          { header: "Moderation status", cell: (r) => <StatusBadge status={r.status} /> },
          { header: "Actions", className: "text-right", cell: (r) => (
            <div className="flex justify-end gap-1.5">
              {actions.map((a) => (
                <ConfirmDialog key={a.label} trigger={<Button variant="outline" size="sm">{a.label}</Button>} title={`${a.label} this report?`} description="Preview action: only this page updates. Moderation is stored and audited in Phase 2." confirmLabel={a.label} danger={a.danger} onConfirm={() => setOverride({ ...override, [r.id]: a.status })} />
              ))}
            </div>
          ) },
        ]}
      />
    </>
  );
}

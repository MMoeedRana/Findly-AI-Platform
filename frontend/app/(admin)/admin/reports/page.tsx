"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, ConfirmDialog, Pagination, Tabs } from "@/components/ui";
import { DataTable, ErrorState, PageHeader, StatusBadge } from "@/components/shared";
import { adminService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ReportKind, ReportStatus } from "@/lib/types";

const actions: { label: string; status: ReportStatus; danger?: boolean }[] = [
  { label: "Approve", status: "active" },
  { label: "Hide", status: "hidden", danger: true },
  { label: "Close", status: "closed", danger: true },
];

export default function AdminReports() {
  const qc = useQueryClient();
  const [kind, setKind] = useState<ReportKind>("lost");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["admin", "reports", kind, page], queryFn: () => adminService.reports(kind, page) });
  const moderate = useMutation({ mutationFn: ({ id, status }: { id: string; status: ReportStatus }) => adminService.moderate(kind, id, status), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin"] }) });
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  return (
    <>
      <PageHeader title="Manage reports" description="Moderate lost and found reports. Every action is written to the audit log." />
      <div className="mb-4"><Tabs value={kind} onChange={(v) => { setKind(v); setPage(1); }} options={[{ value: "lost", label: "Lost reports" }, { value: "found", label: "Found reports" }]} /></div>
      <DataTable
        loading={isLoading}
        rows={data?.items ?? []}
        columns={[
          { header: "Report", cell: (r) => <div><Link href={`/reports/${r.kind}/${r.id}`} className="font-semibold text-slate-900 hover:text-indigo-brand">{r.title}</Link><p className="text-xs text-muted">{r.category} · {r.location}</p></div> },
          { header: "Reporter", cell: (r) => r.owner ?? "—" },
          { header: "Date", cell: (r) => formatDate(r.date) },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
          { header: "Actions", className: "text-right", cell: (r) => (
            <div className="flex justify-end gap-1.5">
              {actions.filter((a) => a.status !== r.status).map((a) => (
                <ConfirmDialog key={a.label} trigger={<Button variant="outline" size="sm">{a.label}</Button>} title={`${a.label} this report?`} description="The new status applies immediately and is recorded in the audit log." confirmLabel={a.label} danger={a.danger} onConfirm={() => moderate.mutate({ id: r.id, status: a.status })} />
              ))}
            </div>
          ) },
        ]}
      />
      {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}

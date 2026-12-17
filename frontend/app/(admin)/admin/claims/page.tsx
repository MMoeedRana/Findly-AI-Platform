"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Button, ConfirmDialog } from "@/components/ui";
import { ClaimBadge, DataTable, Notice, PageHeader, PreviewBadge } from "@/components/shared";
import { claimService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ClaimStatus } from "@/lib/types";

const actions: { label: string; status: ClaimStatus; danger?: boolean }[] = [
  { label: "Request info", status: "more_info" },
  { label: "Approve", status: "approved" },
  { label: "Reject", status: "rejected", danger: true },
];

export default function AdminClaims() {
  const { data, isLoading } = useQuery({ queryKey: ["claims"], queryFn: claimService.list });
  const [override, setOverride] = useState<Record<string, ClaimStatus>>({});
  const rows = (data ?? []).map((c) => ({ ...c, status: override[c.id] ?? c.status }));
  return (
    <>
      <PageHeader title="Manage claims" description="Review submitted claims and update their status." actions={<PreviewBadge />} />
      <div className="mb-5"><Notice><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Private details</span>Claim verification details are visible to authorized reviewers only. Sample notes are shown here.</Notice></div>
      <DataTable
        loading={isLoading}
        rows={rows}
        columns={[
          { header: "Item", cell: (c) => <div><p className="font-semibold text-slate-900">{c.itemTitle}</p><p className="text-xs text-muted">{c.note}</p></div> },
          { header: "Claimant", cell: (c) => c.claimant },
          { header: "Submitted", cell: (c) => formatDate(c.submitted) },
          { header: "Status", cell: (c) => <ClaimBadge status={c.status} /> },
          { header: "Review", className: "text-right", cell: (c) => (
            <div className="flex justify-end gap-1.5">
              {actions.map((a) => (
                <ConfirmDialog key={a.label} trigger={<Button variant="outline" size="sm">{a.label}</Button>} title={`${a.label}?`} description="Preview action: the status changes on this page only. Claim decisions are saved and audited in Phase 2." confirmLabel={a.label} danger={a.danger} onConfirm={() => setOverride({ ...override, [c.id]: a.status })} />
              ))}
            </div>
          ) },
        ]}
      />
    </>
  );
}

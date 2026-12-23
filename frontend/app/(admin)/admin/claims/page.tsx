"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { Button, Pagination, Textarea } from "@/components/ui";
import { ClaimBadge, DataTable, ErrorState, Notice, PageHeader } from "@/components/shared";
import { adminService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ClaimStatus } from "@/lib/types";

const NEXT: Record<string, { label: string; status: ClaimStatus }[]> = {
  pending: [{ label: "Review", status: "under_review" }, { label: "Request info", status: "more_info" }, { label: "Approve", status: "approved" }, { label: "Reject", status: "rejected" }],
  under_review: [{ label: "Request info", status: "more_info" }, { label: "Approve", status: "approved" }, { label: "Reject", status: "rejected" }],
  more_info: [{ label: "Review", status: "under_review" }, { label: "Reject", status: "rejected" }],
  approved: [{ label: "Force complete (admin)", status: "completed" }, { label: "Reject", status: "rejected" }],
  handover_pending: [{ label: "Force complete (dispute)", status: "completed" }, { label: "Reject", status: "rejected" }],
};

export default function AdminClaims() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [note, setNote] = useState("");
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["admin", "claims", page], queryFn: () => adminService.claims(page) });
  const review = useMutation({ mutationFn: ({ id, status }: { id: string; status: ClaimStatus }) => adminService.reviewClaim(id, status, note), onSuccess: () => { setNote(""); qc.invalidateQueries({ queryKey: ["admin"] }); } });
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  return (
    <>
      <PageHeader title="Manage claims" description="Review submitted claims and update their status." />
      <div className="mb-5"><Notice><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Private details</span>Claim verification details are visible to authorized reviewers only. Do not share them.</Notice></div>
      <div className="mb-4"><Textarea className="min-h-14" placeholder="Optional note sent to the claimant with the next action" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reviewer note" /></div>
      {review.isError && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{(review.error as Error).message}</p>}
      <DataTable
        loading={isLoading}
        rows={data?.items ?? []}
        columns={[
          { header: "Item and details", cell: (c) => <div className="max-w-xs"><p className="font-semibold text-slate-900">{c.itemTitle}</p><p className="text-xs text-muted">{c.message}</p>{c.details && <p className="mt-1 text-xs text-slate-600">Private: {c.details}</p>}</div> },
          { header: "Claimant", cell: (c) => c.claimant ?? "—" },
          { header: "Submitted", cell: (c) => formatDate(c.created) },
          { header: "Status", cell: (c) => <ClaimBadge status={c.status} /> },
          { header: "Review", className: "text-right", cell: (c) => (
            <div className="flex flex-wrap justify-end gap-1.5">
              {(NEXT[c.status] ?? []).map((a) => <Button key={a.status} variant={a.status === "rejected" ? "danger" : "outline"} size="sm" disabled={review.isPending} onClick={() => review.mutate({ id: c.id, status: a.status })}>{a.label}</Button>)}
            </div>
          ) },
        ]}
      />
      {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}

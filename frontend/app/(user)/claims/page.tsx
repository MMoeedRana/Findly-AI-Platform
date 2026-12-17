"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, ShieldCheck } from "lucide-react";
import { Button, Card, EmptyState, Tabs, Textarea } from "@/components/ui";
import { ClaimBadge, ErrorState, ListSkeleton, Notice, PageHeader } from "@/components/shared";
import { claimService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { Claim } from "@/lib/types";

const REVIEW = [
  { status: "under_review", label: "Start review" }, { status: "more_info", label: "Request info" },
  { status: "approved", label: "Approve" }, { status: "rejected", label: "Reject" }, { status: "completed", label: "Mark returned" },
];
const NEXT: Record<string, string[]> = {
  pending: ["under_review", "more_info", "approved", "rejected"], under_review: ["more_info", "approved", "rejected"], more_info: ["under_review", "rejected"], approved: ["completed", "rejected"],
};

function ClaimCard({ claim, reviewer }: { claim: Claim; reviewer: boolean }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const done = () => { setNote(""); qc.invalidateQueries({ queryKey: ["claims"] }); qc.invalidateQueries({ queryKey: ["reports"] }); qc.invalidateQueries({ queryKey: ["unread"] }); };
  const review = useMutation({ mutationFn: (status: string) => claimService.review(claim.id, status, note), onSuccess: done });
  const respond = useMutation({ mutationFn: () => claimService.respond(claim.id, note), onSuccess: done });
  const err = (review.error ?? respond.error) as Error | null;
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="font-semibold text-slate-900">{claim.itemTitle}</h2><p className="text-xs text-muted">Submitted {formatDate(claim.created)}{claim.claimant ? ` by ${claim.claimant}` : ""}</p></div>
        <ClaimBadge status={claim.status} />
      </div>
      <p className="mt-3 text-sm text-slate-700">{claim.message}</p>
      {claim.details && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Private verification details</span><span className="whitespace-pre-line">{claim.details}</span></p>}
      {claim.note && <p className="mt-3 flex items-start gap-2 text-sm font-medium text-slate-800"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-brand" />Reviewer note: {claim.note}</p>}
      {reviewer && claim.canReview && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <Textarea className="min-h-16" placeholder="Optional note to the claimant" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reviewer note" />
          <div className="flex flex-wrap gap-2">
            {REVIEW.filter((a) => NEXT[claim.status]?.includes(a.status)).map((a) => (
              <Button key={a.status} size="sm" variant={a.status === "rejected" ? "danger" : a.status === "approved" ? "accent" : "outline"} disabled={review.isPending} onClick={() => review.mutate(a.status)}>{a.label}</Button>
            ))}
          </div>
        </div>
      )}
      {!reviewer && claim.status === "more_info" && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <Textarea className="min-h-16" placeholder="Add the requested details" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Your reply" />
          <Button size="sm" disabled={note.trim().length < 3 || respond.isPending} onClick={() => respond.mutate()}>Send details</Button>
        </div>
      )}
      {err && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{err.message}</p>}
    </Card>
  );
}

export default function ClaimsPage() {
  const [tab, setTab] = useState<"mine" | "received">("mine");
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["claims", tab], queryFn: () => (tab === "mine" ? claimService.mine() : claimService.received()) });
  return (
    <>
      <PageHeader title="Claims" description="Track your claims and review claims on items you found." />
      <div className="mb-5"><Notice>Private verification details are visible only to the claimant, the finder and administrators. An AI match never proves ownership.</Notice></div>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} options={[{ value: "mine", label: "My claims" }, { value: "received", label: "Claims on my found items" }]} /></div>
      {isLoading ? <ListSkeleton count={2} className="grid gap-4" /> : isError ? <ErrorState error={error} onRetry={() => refetch()} /> : data!.items.length === 0 ? (
        <EmptyState title="No claims" text={tab === "mine" ? "Open a suggested match and submit a claim if an item is yours." : "Claims on your found items will appear here."} />
      ) : (
        <div className="grid gap-4">{data!.items.map((c) => <ClaimCard key={c.id} claim={c} reviewer={tab === "received"} />)}</div>
      )}
    </>
  );
}

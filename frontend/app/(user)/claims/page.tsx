"use client";

import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui";
import { ClaimBadge, ListSkeleton, Notice, PageHeader, PreviewBadge } from "@/components/shared";
import { claimService } from "@/lib/api";
import { formatDate } from "@/lib/utils";

export default function ClaimsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["claims"], queryFn: claimService.list });
  return (
    <>
      <PageHeader title="My claims" description="Track the claims you have submitted and their verification status." actions={<PreviewBadge />} />
      <div className="mb-5"><Notice>Your private verification details are never shown publicly. Only the report owner or an admin can review them.</Notice></div>
      {isLoading ? <ListSkeleton count={3} className="grid gap-4" /> : (
        <div className="grid gap-4">
          {(data ?? []).map((c) => (
            <Card key={c.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="font-semibold text-slate-900">{c.itemTitle}</h2><p className="text-xs text-muted">Submitted {formatDate(c.submitted)}</p></div>
                <ClaimBadge status={c.status} />
              </div>
              <p className="mt-3 text-sm text-slate-600">{c.note}</p>
              <p className="mt-3 flex items-center gap-2 text-sm font-medium text-slate-800"><ShieldCheck className="h-4 w-4 text-teal-brand" />Verification: {c.verification}</p>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

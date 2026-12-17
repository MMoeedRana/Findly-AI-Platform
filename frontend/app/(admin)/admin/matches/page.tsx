"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, Pagination } from "@/components/ui";
import { ErrorState, ListSkeleton, MATCH_DISCLAIMER, MatchLevelBadge, Notice, PageHeader } from "@/components/shared";
import { adminService } from "@/lib/api";

export default function AdminMatches() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["admin", "matches", page], queryFn: () => adminService.matches(page) });
  const review = useMutation({ mutationFn: ({ id, status }: { id: string; status: "valid" | "invalid" }) => adminService.reviewMatch(id, status), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "matches"] }) });
  const retry = useMutation({ mutationFn: adminService.retryMatch });
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  return (
    <>
      <PageHeader title="Manage matches" description="Review suggested matches. Invalid matches are hidden from users." />
      <div className="mb-5"><Notice tone="warn">{MATCH_DISCLAIMER}</Notice></div>
      {isLoading ? <ListSkeleton count={2} className="grid gap-4" /> : (data!.items.length === 0 ? <p className="text-sm text-muted">No matches have been generated yet.</p> : (
        <div className="grid gap-4">
          {data!.items.map((m) => (
            <Card key={m.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold text-slate-900">{m.lost.title} ↔ {m.found.title}</p><p className="text-xs text-muted">Lost: {m.lost.location} · Found: {m.found.location}</p></div>
                <div className="flex items-center gap-2"><MatchLevelBadge level={m.level} /><Badge tone={m.status === "invalid" ? "red" : m.status === "valid" ? "green" : "slate"}>{m.status}</Badge><span className="text-sm font-bold text-foreground">{m.score === null ? "n/a" : `${Math.round(m.score * 100)}%`}</span></div>
              </div>
              <p className="mt-3 text-sm text-slate-600">{m.explanation}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant="accent" disabled={review.isPending} onClick={() => review.mutate({ id: m.id, status: "valid" })}>Mark valid</Button>
                <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ id: m.id, status: "invalid" })}>Mark invalid</Button>
                <Button size="sm" variant="ghost" disabled={retry.isPending} onClick={() => retry.mutate(m.id)}>Retry matching</Button>
              </div>
            </Card>
          ))}
        </div>
      ))}
      {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
    </>
  );
}

"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, Card } from "@/components/ui";
import { ListSkeleton, MATCH_DISCLAIMER, MatchLevelBadge, Notice, PageHeader, PreviewBadge } from "@/components/shared";
import { matchService } from "@/lib/api";

export default function AdminMatches() {
  const { data, isLoading } = useQuery({ queryKey: ["matches"], queryFn: matchService.list });
  const [review, setReview] = useState<Record<string, "valid" | "invalid">>({});
  return (
    <>
      <PageHeader title="Manage matches" description="Review suggested matches and mark them valid or invalid." actions={<PreviewBadge />} />
      <div className="mb-5"><Notice tone="warn">{MATCH_DISCLAIMER}</Notice></div>
      {isLoading ? <ListSkeleton count={2} className="grid gap-4" /> : (
        <div className="grid gap-4">
          {(data ?? []).map((m) => (
            <Card key={m.id} className="p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><p className="font-semibold text-slate-900">{m.lost.title} ↔ {m.found.title}</p><p className="text-xs text-muted">Lost: {m.lost.location} · Found: {m.found.location}</p></div>
                <div className="flex items-center gap-2"><MatchLevelBadge level={m.level} />{review[m.id] && <Badge tone={review[m.id] === "valid" ? "green" : "red"}>Marked {review[m.id]}</Badge>}</div>
              </div>
              <ul className="mt-3 grid gap-1 text-sm text-slate-600 sm:grid-cols-2">{m.factors.map((f) => <li key={f.label}>{f.label}: <span className="font-medium text-slate-800">{f.value}</span></li>)}</ul>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button size="sm" variant="accent" onClick={() => setReview({ ...review, [m.id]: "valid" })}>Mark valid</Button>
                <Button size="sm" variant="outline" onClick={() => setReview({ ...review, [m.id]: "invalid" })}>Mark invalid</Button>
                <Button size="sm" variant="ghost" disabled>Retry matching (Phase 2)</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

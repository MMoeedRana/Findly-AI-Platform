"use client";

import Link from "next/link";
import { use, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Lock, MapPin, Pencil, RefreshCw, Sparkles } from "lucide-react";
import { Badge, Button, Card, ConfirmDialog, Skeleton } from "@/components/ui";
import { ErrorState, ItemThumb, MatchLevelBadge, Notice, PageHeader, StatusBadge } from "@/components/shared";
import { imageSrc, matchService, reportService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ReportKind } from "@/lib/types";

export default function ReportDetailsPage({ params }: { params: Promise<{ kind: ReportKind; id: string }> }) {
  const { kind, id } = use(params);
  const qc = useQueryClient();
  const [active, setActive] = useState(0);
  const report = useQuery({ queryKey: ["reports", kind, id], queryFn: () => reportService.get(kind, id), refetchInterval: (q) => (["pending", "processing"].includes(q.state.data?.processingStatus ?? "") ? 3000 : false) });
  const matches = useQuery({ queryKey: ["matches", "report", id], queryFn: () => matchService.list({ reportId: id, pageSize: 5 }), enabled: !!report.data?.isOwner });
  const retry = useMutation({ mutationFn: () => matchService.reprocess(kind, id), onSuccess: () => setTimeout(() => qc.invalidateQueries({ queryKey: ["reports", kind, id] }), 1500) });
  const close = useMutation({ mutationFn: (resolution: "resolved" | "closed") => reportService.close(kind, id, resolution), onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }) });

  if (report.isLoading) return <Skeleton className="h-96 w-full" />;
  if (report.isError) return <ErrorState error={report.error} onRetry={() => report.refetch()} />;
  const r = report.data!;
  const attrs = [["Category", r.category], ["Color", r.color], ["Brand", r.brand ?? "Not provided"], ["Distinguishing features", r.features || "Not provided"]];
  const editable = r.isOwner && ["active", "matched", "pending_review"].includes(r.status);
  const failed = r.processingStatus === "failed" || r.processingStatus === "partial";

  return (
    <>
      <PageHeader title={r.title} description={`${r.kind === "lost" ? "Lost" : "Found"} item report`} actions={
        <>
          <StatusBadge status={r.status} />
          {editable && <Button asChild variant="outline" size="sm"><Link href={`/reports/${kind}/${id}/edit`}><Pencil className="h-4 w-4" />Edit</Link></Button>}
          {editable && <ConfirmDialog trigger={<Button variant="outline" size="sm">{kind === "lost" ? "Mark as resolved" : "Mark as returned"}</Button>} title={kind === "lost" ? "Mark as resolved?" : "Mark as returned?"} description="The report will be closed and no longer matched." confirmLabel="Confirm" onConfirm={() => close.mutate("resolved")} />}
        </>
      } />
      {r.isOwner && r.processingStatus && r.processingStatus !== "done" && (
        <div className="mb-5">
          <Notice tone={failed ? "warn" : "info"}>
            <p className="font-semibold">AI processing: {({ pending: "Queued", processing: "Processing", partial: "Partially completed", failed: "Failed" } as Record<string, string>)[r.processingStatus] ?? r.processingStatus}</p>
            {r.processingStatus === "partial" && <p className="mt-1">Matching ran, but some similarity signals (for example image similarity) are unavailable and are shown as such.</p>}
            {r.processingError && <p className="mt-1">{r.processingError}</p>}
            {failed && <Button size="sm" variant="outline" className="mt-2" disabled={retry.isPending} onClick={() => retry.mutate()}><RefreshCw className="h-4 w-4" />Retry processing</Button>}
          </Notice>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden">
            <ItemThumb category={r.category} kind={r.kind} image={r.images[active]?.url} className="h-64 w-full sm:h-80" />
            {r.images.length > 1 && (
              <ul className="flex gap-2 overflow-x-auto p-3">
                {r.images.map((img, i) => (
                  <li key={img.id}>
                    <button onClick={() => setActive(i)} className={`h-16 w-16 cursor-pointer overflow-hidden rounded-lg border-2 ${i === active ? "border-indigo-brand" : "border-transparent"}`} aria-label={`Show image ${i + 1}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageSrc(img.url)} alt="" className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="p-5">
              <Badge tone={r.kind === "lost" ? "indigo" : "teal"}>{r.kind === "lost" ? "Lost" : "Found"}</Badge>
              <p className="mt-3 whitespace-pre-line text-slate-700">{r.description}</p>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                {attrs.map(([k, v]) => <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 text-sm text-slate-900">{v}</dd></div>)}
              </dl>
              <div className="mt-5 flex flex-wrap gap-4 border-t border-border pt-4 text-sm text-slate-600">
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{r.location} (approximate)</span>
                <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{formatDate(r.date)}</span>
              </div>
              {r.isOwner && r.privateDetails && (
                <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Private details (only you can see this)</span>{r.privateDetails}</p>
              )}
            </div>
          </Card>
          {r.isOwner && (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><Sparkles className="h-5 w-5 text-indigo-brand" />Possible matches</h2>
              {matches.isLoading ? <Skeleton className="mt-3 h-16 w-full" /> : (matches.data?.items.length ?? 0) === 0 ? (
                <p className="mt-2 text-sm text-muted">No suggestions yet. They appear when a compatible report exists.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {matches.data!.items.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0"><p className="truncate font-medium">{(kind === "lost" ? m.found : m.lost).title}</p><p className="text-xs text-muted">Similarity {m.score === null ? "n/a" : `${Math.round(m.score * 100)}%`}</p></div>
                      <MatchLevelBadge level={m.level} />
                    </li>
                  ))}
                </ul>
              )}
              <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/matches">Open matches page</Link></Button>
            </Card>
          )}
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-foreground">Claims and contact</h2>
            <p className="mt-2 text-sm text-muted">Contact details stay private. Claims are submitted from a suggested match, then reviewed before anything is handed over.</p>
            <Button asChild className="mt-4 w-full" variant="outline"><Link href="/claims">View claims</Link></Button>
          </Card>
          <Notice><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Privacy</span>Exact location and private verification details are hidden from other users.</Notice>
        </div>
      </div>
    </>
  );
}

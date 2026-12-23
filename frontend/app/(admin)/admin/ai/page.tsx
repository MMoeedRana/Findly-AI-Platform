"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { Badge, Button, Card, Pagination, Tabs } from "@/components/ui";
import { ErrorState, Notice, PageHeader, StatCard } from "@/components/shared";
import { adminService } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { Activity, AlertTriangle, CheckCircle2, Clock } from "lucide-react";

const tone = { queued: "amber", running: "blue", done: "green", failed: "red" } as const;

export default function AdminAi() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "queued" | "running" | "done" | "failed">("all");
  const [page, setPage] = useState(1);
  const status = useQuery({ queryKey: ["admin", "ai", "status"], queryFn: adminService.aiStatus, refetchInterval: 15_000 });
  const jobs = useQuery({ queryKey: ["admin", "ai", "jobs", filter, page], queryFn: () => adminService.aiJobs(filter === "all" ? undefined : filter, page), refetchInterval: 15_000 });
  const retry = useMutation({ mutationFn: adminService.retryJob, onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "ai"] }) });
  if (status.isError) return <ErrorState error={status.error} onRetry={() => status.refetch()} />;
  const s = status.data;
  return (
    <>
      <PageHeader title="AI processing" description="Models, matching settings and the background job queue." />
      <div className="mb-5"><Notice>Scores are similarity measures, not probabilities of ownership. The weights below are initial heuristic settings that have not been validated on real lost-and-found data.</Notice></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Queued" value={s?.jobs.queued ?? "…"} icon={Clock} tone="amber" />
        <StatCard label="Running" value={s?.jobs.running ?? "…"} icon={Activity} tone="blue" />
        <StatCard label="Completed" value={s?.jobs.done ?? "…"} icon={CheckCircle2} tone="teal" />
        <StatCard label="Failed" value={s?.jobs.failed ?? "…"} icon={AlertTriangle} tone="amber" />
      </div>
      {s && (
        <Card className="mt-6 grid gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><p className="text-xs font-bold uppercase text-muted">AI enabled</p><p className="mt-1 font-semibold">{s.ai_enabled ? "Yes" : "No (models unavailable, fallbacks labelled)"}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Image model</p><p className="mt-1 break-all font-semibold">{s.image_model}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Text model</p><p className="mt-1 break-all font-semibold">{s.text_model}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Job runner</p><p className="mt-1 font-semibold">{s.worker_mode === "inline" ? "API process (inline)" : "Separate worker"}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Weights</p><p className="mt-1">{Object.entries(s.weights).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(" · ")}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Thresholds</p><p className="mt-1">{Object.entries(s.thresholds).map(([k, v]) => `${k} ${v}`).join(" · ")}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Candidates per report</p><p className="mt-1 font-semibold">{s.max_candidates}</p></div>
          <div><p className="text-xs font-bold uppercase text-muted">Date window</p><p className="mt-1 font-semibold">{s.max_date_gap_days} days</p></div>
        </Card>
      )}
      <div className="mb-4 mt-6"><Tabs value={filter} onChange={(v) => { setFilter(v); setPage(1); }} options={[{ value: "all", label: "All jobs" }, { value: "queued", label: "Queued" }, { value: "running", label: "Running" }, { value: "failed", label: "Failed" }, { value: "done", label: "Done" }]} /></div>
      <Card className="divide-y divide-border">
        {jobs.isLoading ? <p className="p-5 text-sm text-muted">Loading…</p> : jobs.data!.items.length === 0 ? <p className="p-5 text-sm text-muted">No jobs yet.</p> : jobs.data!.items.map((j) => (
          <div key={j.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="font-semibold capitalize text-foreground">{j.kind} report <span className="font-mono text-xs font-normal text-muted">{j.report_id.slice(0, 8)}</span></p>
              <p className="text-xs text-muted">{timeAgo(j.created_at)} · attempt {j.attempts}/{j.max_attempts}{j.last_error ? ` · ${j.last_error}` : ""}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={tone[j.status as keyof typeof tone] ?? "slate"}>{j.status}</Badge>
              {(j.status === "failed" || j.status === "done") && <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => retry.mutate(j.id)}><RefreshCw className="h-4 w-4" />Retry</Button>}
            </div>
          </div>
        ))}
      </Card>
      {jobs.data && <Pagination page={jobs.data.page} pages={jobs.data.pages} onChange={setPage} />}
    </>
  );
}

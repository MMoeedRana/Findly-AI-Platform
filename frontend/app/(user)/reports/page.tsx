"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Pencil, Trash2, XCircle } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, Pagination, Tabs } from "@/components/ui";
import { DataTable, ErrorState, FilterBar, FilterSelect, ItemThumb, ListSkeleton, PageHeader, SearchBar, StatusBadge } from "@/components/shared";
import { reportService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { Report, ReportKind } from "@/lib/types";

export default function MyReportsPage() {
  const qc = useQueryClient();
  const [kind, setKind] = useState<ReportKind>("lost");
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const categories = useQuery({ queryKey: ["categories"], queryFn: reportService.categories });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", "mine", kind, q, categoryId, status, page],
    queryFn: () => reportService.mine({ kind, q, categoryId, status, page, pageSize: 8 }),
  });
  const act = useMutation({
    mutationFn: async ({ r, action }: { r: Report; action: "close" | "delete" }) => {
      if (action === "delete") await reportService.remove(r.kind, r.id);
      else await reportService.close(r.kind, r.id, "closed");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }),
  });
  const go = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
  const open = (r: Report) => r.status === "active" || r.status === "matched" || r.status === "pending_review";

  const actions = (r: Report) => (
    <div className="flex justify-end gap-1">
      <Button asChild variant="ghost" size="icon" aria-label="View"><Link href={`/reports/${r.kind}/${r.id}`}><Eye className="h-4 w-4" /></Link></Button>
      {open(r) && <Button asChild variant="ghost" size="icon" aria-label="Edit"><Link href={`/reports/${r.kind}/${r.id}/edit`}><Pencil className="h-4 w-4" /></Link></Button>}
      {open(r) && <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label="Close report"><XCircle className="h-4 w-4" /></Button>} title={r.kind === "lost" ? "Close this report?" : "Mark as no longer available?"} description="Closed reports are no longer matched." confirmLabel="Close report" danger onConfirm={() => act.mutate({ r, action: "close" })} />}
      <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label="Delete report"><Trash2 className="h-4 w-4" /></Button>} title="Delete this report?" description="This cannot be undone. Reports that have claims cannot be deleted." confirmLabel="Delete" danger onConfirm={() => act.mutate({ r, action: "delete" })} />
    </div>
  );

  return (
    <>
      <PageHeader title="My reports" description="Manage the items you have reported." actions={<Button asChild><Link href={`/report/${kind}`}>New {kind} report</Link></Button>} />
      <div className="mb-4"><Tabs value={kind} onChange={go(setKind)} options={[{ value: "lost", label: "Lost" }, { value: "found", label: "Found" }]} /></div>
      <FilterBar>
        <SearchBar value={q} onChange={go(setQ)} placeholder="Search reports" />
        <FilterSelect value={categoryId} onChange={go(setCategoryId)} label="All categories" options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={status} onChange={go(setStatus)} label="All statuses" options={["active", "matched", "claimed", "resolved", "closed", "hidden"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />
      </FilterBar>
      {act.isError && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{(act.error as Error).message}</p>}
      {isLoading ? <ListSkeleton count={3} className="grid gap-3" /> : isError ? <ErrorState error={error} onRetry={() => refetch()} /> : data!.items.length === 0 ? (
        <EmptyState title="No reports found" text="Try changing the search or filters, or create a new report." action={<Button asChild><Link href={`/report/${kind}`}>Create report</Link></Button>} />
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              rows={data!.items}
              columns={[
                { header: "Item", cell: (r) => <div className="flex items-center gap-3"><ItemThumb category={r.category} kind={r.kind} image={r.images[0]?.url} className="h-10 w-10 shrink-0 rounded-lg [&_svg]:h-5 [&_svg]:w-5" /><div className="min-w-0"><p className="truncate font-semibold text-slate-900">{r.title}</p><p className="text-xs text-muted">{r.category} · {r.color}</p></div></div> },
                { header: "Location", cell: (r) => r.location },
                { header: "Date", cell: (r) => formatDate(r.date) },
                { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
                { header: "Actions", className: "text-right", cell: actions },
              ]}
            />
          </div>
          <div className="grid gap-3 md:hidden">
            {data!.items.map((r) => (
              <div key={r.id} className="rounded-2xl border border-border bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2"><p className="font-semibold text-slate-900">{r.title}</p><StatusBadge status={r.status} /></div>
                <p className="mt-1 text-xs text-muted">{r.category} · {r.location} · {formatDate(r.date)}</p>
                <div className="mt-2">{actions(r)}</div>
              </div>
            ))}
          </div>
          <Pagination page={data!.page} pages={data!.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}

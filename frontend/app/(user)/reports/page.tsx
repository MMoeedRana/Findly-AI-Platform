"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Eye, Pencil, XCircle } from "lucide-react";
import { Button, ConfirmDialog, EmptyState, Pagination, Tabs } from "@/components/ui";
import { DataTable, FilterBar, FilterSelect, ItemThumb, ListSkeleton, PageHeader, PreviewBadge, SearchBar, StatusBadge } from "@/components/shared";
import { reportService } from "@/lib/api";
import { categories } from "@/lib/data";
import { formatDate } from "@/lib/utils";
import type { ReportKind, ReportStatus } from "@/lib/types";

const PAGE_SIZE = 5;

function Reports() {
  const params = useSearchParams();
  const [kind, setKind] = useState<ReportKind>("lost");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [closed, setClosed] = useState<string[]>([]);
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["reports"], queryFn: reportService.list });

  const rows = useMemo(
    () =>
      (data ?? [])
        .map((r) => (closed.includes(r.id) ? { ...r, status: "closed" as ReportStatus } : r))
        .filter((r) => r.kind === kind)
        .filter((r) => !category || r.category === category)
        .filter((r) => !status || r.status === status)
        .filter((r) => !q || `${r.title} ${r.location} ${r.color}`.toLowerCase().includes(q.toLowerCase())),
    [data, kind, q, category, status, closed],
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <>
      <PageHeader title="My reports" description="Manage the items you have reported." actions={<Button asChild><Link href="/report/lost">New report</Link></Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={kind} onChange={reset(setKind)} options={[{ value: "lost", label: "Lost" }, { value: "found", label: "Found" }]} />
        <PreviewBadge />
      </div>
      <FilterBar>
        <SearchBar value={q} onChange={reset(setQ)} placeholder="Search reports" />
        <FilterSelect value={category} onChange={reset(setCategory)} label="All categories" options={categories.map((c) => ({ value: c, label: c }))} />
        <FilterSelect value={status} onChange={reset(setStatus)} label="All statuses" options={["active", "matched", "claimed", "resolved", "closed"].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />
      </FilterBar>

      {isLoading ? <ListSkeleton count={3} className="grid gap-3" /> : isError ? (
        <EmptyState title="Could not load reports" text="Something went wrong. Please try again." action={<Button onClick={() => refetch()}>Retry</Button>} />
      ) : rows.length === 0 ? (
        <EmptyState title="No reports found" text="Try changing the search or filters, or create a new report." action={<Button asChild><Link href={`/report/${kind}`}>Create report</Link></Button>} />
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              rows={visible}
              columns={[
                { header: "Item", cell: (r) => <div className="flex items-center gap-3"><ItemThumb category={r.category} kind={r.kind} className="h-10 w-10 shrink-0 rounded-lg [&_svg]:h-5 [&_svg]:w-5" /><div className="min-w-0"><p className="truncate font-semibold text-slate-900">{r.title}</p><p className="text-xs text-muted">{r.category} · {r.color}</p></div></div> },
                { header: "Location", cell: (r) => r.location },
                { header: "Date", cell: (r) => formatDate(r.date) },
                { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
                { header: "Actions", className: "text-right", cell: (r) => (
                  <div className="flex justify-end gap-1">
                    <Button asChild variant="ghost" size="icon" aria-label="View"><Link href={`/reports/${r.id}`}><Eye className="h-4 w-4" /></Link></Button>
                    <Button variant="ghost" size="icon" aria-label="Edit (available in Phase 2)" title="Editing is enabled in Phase 2" disabled><Pencil className="h-4 w-4" /></Button>
                    <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label="Close report" disabled={r.status === "closed" || r.status === "resolved"}><XCircle className="h-4 w-4" /></Button>} title="Close this report?" description="Closed reports are no longer matched. This preview action only changes the list on this page." confirmLabel="Close report" danger onConfirm={() => setClosed((c) => [...c, r.id])} />
                  </div>
                ) },
              ]}
            />
          </div>
          <div className="grid gap-3 md:hidden">
            {visible.map((r) => (
              <div key={r.id} className="rounded-2xl border border-border bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2"><p className="font-semibold text-slate-900">{r.title}</p><StatusBadge status={r.status} /></div>
                <p className="mt-1 text-xs text-muted">{r.category} · {r.location} · {formatDate(r.date)}</p>
                <div className="mt-3 flex gap-2">
                  <Button asChild variant="outline" size="sm"><Link href={`/reports/${r.id}`}>View</Link></Button>
                  <ConfirmDialog trigger={<Button variant="ghost" size="sm" disabled={r.status === "closed" || r.status === "resolved"}>Close</Button>} title="Close this report?" description="Closed reports are no longer matched. This preview action only changes the list on this page." confirmLabel="Close report" danger onConfirm={() => setClosed((c) => [...c, r.id])} />
                </div>
              </div>
            ))}
          </div>
          <Pagination page={page} pages={pages} onChange={setPage} />
        </>
      )}
    </>
  );
}

export default function Page() {
  return <Suspense><Reports /></Suspense>;
}

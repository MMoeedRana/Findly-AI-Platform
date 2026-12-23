"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { Bell, BellOff, BookmarkPlus, X } from "lucide-react";
import { useMe } from "@/components/auth";
import { Button, EmptyState, Input, Pagination, Tabs } from "@/components/ui";
import { ErrorState, FilterBar, FilterSelect, ItemCard, ListSkeleton, PageHeader, SearchBar } from "@/components/shared";
import { reportService, savedSearchService } from "@/lib/api";
import { COLORS } from "@/lib/schemas";
import type { ReportKind } from "@/lib/types";

function Search() {
  const [kind, setKind] = useState<ReportKind>("found");
  const [q, setQ] = useState(useSearchParams().get("q") ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [excludeId, setExcludeId] = useState("");
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState("");
  const [location, setLocation] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const invalidRange = !!dateFrom && !!dateTo && dateFrom > dateTo;
  const categories = useQuery({ queryKey: ["categories"], queryFn: reportService.categories });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["reports", "search", kind, q, categoryId, excludeId, brand, color, location, dateFrom, dateTo, status, sort, page],
    queryFn: () => reportService.search({ kind, q, categoryId, excludeCategoryId: excludeId, brand, color, location, dateFrom, dateTo, status, sort, page, pageSize: 9 }),
    enabled: !invalidRange,
  });
  const { data: me } = useMe();
  const qc = useQueryClient();
  const saved = useQuery({ queryKey: ["saved-searches"], queryFn: savedSearchService.list, enabled: !!me });
  const [saveName, setSaveName] = useState("");
  const [saving, setSaving] = useState(false);
  const hasFilter = !!(q || categoryId || excludeId || brand || color || location);
  const refresh = () => qc.invalidateQueries({ queryKey: ["saved-searches"] });
  const create = useMutation({ mutationFn: () => savedSearchService.create({ name: saveName.trim(), kind, q: q || undefined, category_id: categoryId || undefined, exclude_category_id: excludeId || undefined, color: color || undefined, location: location || undefined, notify: true }), onSuccess: () => { setSaving(false); setSaveName(""); refresh(); } });
  const toggle = useMutation({ mutationFn: (s: { id: string; notify: boolean }) => savedSearchService.setNotify(s.id, s.notify), onSuccess: refresh });
  const remove = useMutation({ mutationFn: savedSearchService.remove, onSuccess: refresh });
  const apply = (s: NonNullable<typeof saved.data>[number]) => { setKind(s.kind); setQ(s.q ?? ""); setCategoryId(s.category_id ?? ""); setExcludeId(s.exclude_category_id ?? ""); setColor(s.color ?? ""); setLocation(s.location ?? ""); setBrand(""); setPage(1); };
  const go = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6">
      <PageHeader title="Search reports" description="Browse lost and found reports. Only approximate locations are shown. Log in to view full details." />
      <div className="mb-4"><Tabs value={kind} onChange={go(setKind)} options={[{ value: "found", label: "Found items" }, { value: "lost", label: "Lost items" }]} /></div>
      <FilterBar>
        <SearchBar value={q} onChange={go(setQ)} placeholder="Search by keyword" />
        <FilterSelect value={categoryId} onChange={go(setCategoryId)} label="All categories" options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={color} onChange={go(setColor)} label="Any color" options={COLORS.map((c) => ({ value: c, label: c }))} />
        <FilterSelect value={status} onChange={go(setStatus)} label="Any status" options={[{ value: "active", label: "Active" }, { value: "matched", label: "Possible match" }, { value: "claimed", label: "Claim in progress" }, { value: "resolved", label: "Resolved" }]} />
        <FilterSelect value={sort} onChange={go(setSort)} label="Sort" options={[{ value: "oldest", label: "Oldest" }, { value: "date", label: "Item date" }, { value: "title", label: "Title" }]} />
      </FilterBar>
      <FilterBar>
        <FilterSelect value={excludeId} onChange={go(setExcludeId)} label="Exclude category" options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <Input value={brand} onChange={(e) => go(setBrand)(e.target.value)} placeholder="Brand" aria-label="Brand" className="sm:w-40" />
      </FilterBar>
      <FilterBar>
        <Input value={location} onChange={(e) => go(setLocation)(e.target.value)} placeholder="Approximate location" aria-label="Approximate location" className="sm:w-60" />
        <Input type="date" value={dateFrom} onChange={(e) => go(setDateFrom)(e.target.value)} aria-label="From date" className="sm:w-44" />
        <Input type="date" value={dateTo} onChange={(e) => go(setDateTo)(e.target.value)} aria-label="To date" className="sm:w-44" />
      </FilterBar>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {me ? (
          saving ? (
            <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (saveName.trim()) create.mutate(); }}>
              <Input autoFocus value={saveName} onChange={(e) => setSaveName(e.target.value)} placeholder="Name this search" aria-label="Saved search name" className="h-9 w-48" maxLength={60} />
              <Button type="submit" size="sm" disabled={!saveName.trim() || create.isPending}>Save</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setSaving(false)}>Cancel</Button>
            </form>
          ) : <Button size="sm" variant="outline" disabled={!hasFilter} onClick={() => setSaving(true)} title={hasFilter ? undefined : "Enter a keyword or filter first"}><BookmarkPlus className="h-4 w-4" />Save this search</Button>
        ) : <Button asChild size="sm" variant="outline"><Link href="/login"><BookmarkPlus className="h-4 w-4" />Log in to save searches and get alerts</Link></Button>}
        {create.isError && <span role="alert" className="text-xs font-medium text-red-600">{(create.error as Error).message}</span>}
        {(saved.data ?? []).map((s) => (
          <span key={s.id} className="inline-flex items-center gap-1 rounded-full border border-border bg-white py-1 pl-3 pr-1 text-xs font-semibold text-foreground shadow-sm">
            <button type="button" className="cursor-pointer hover:text-indigo-brand" onClick={() => apply(s)}>{s.name}</button>
            <button type="button" aria-label={s.notify ? `Turn off alerts for ${s.name}` : `Turn on alerts for ${s.name}`} className="cursor-pointer rounded-full p-1 text-muted hover:bg-slate-100" onClick={() => toggle.mutate({ id: s.id, notify: !s.notify })}>{s.notify ? <Bell className="h-3.5 w-3.5 text-teal-brand" /> : <BellOff className="h-3.5 w-3.5" />}</button>
            <button type="button" aria-label={`Delete ${s.name}`} className="cursor-pointer rounded-full p-1 text-muted hover:bg-slate-100" onClick={() => remove.mutate(s.id)}><X className="h-3.5 w-3.5" /></button>
          </span>
        ))}
      </div>
      {invalidRange && <p role="alert" className="mb-4 text-sm font-medium text-red-600">The start date must not be after the end date.</p>}
      {isLoading ? <ListSkeleton count={6} /> : isError ? <ErrorState error={error} onRetry={() => refetch()} /> : !data || data.items.length === 0 ? (
        <EmptyState title="No reports found" text="Try different keywords or remove some filters." />
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">{data.total} result{data.total === 1 ? "" : "s"}</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.items.map((r) => <ItemCard key={r.id} report={r} />)}</div>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return <Suspense><Search /></Suspense>;
}

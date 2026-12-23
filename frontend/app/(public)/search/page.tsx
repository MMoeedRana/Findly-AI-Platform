"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, Input, Pagination, Tabs } from "@/components/ui";
import { ErrorState, FilterBar, FilterSelect, ItemCard, ListSkeleton, PageHeader, SearchBar } from "@/components/shared";
import { reportService } from "@/lib/api";
import { COLORS } from "@/lib/schemas";
import type { ReportKind } from "@/lib/types";

function Search() {
  const [kind, setKind] = useState<ReportKind>("found");
  const [q, setQ] = useState(useSearchParams().get("q") ?? "");
  const [categoryId, setCategoryId] = useState("");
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
    queryKey: ["reports", "search", kind, q, categoryId, color, location, dateFrom, dateTo, status, sort, page],
    queryFn: () => reportService.search({ kind, q, categoryId, color, location, dateFrom, dateTo, status, sort, page, pageSize: 9 }),
    enabled: !invalidRange,
  });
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
        <Input value={location} onChange={(e) => go(setLocation)(e.target.value)} placeholder="Approximate location" aria-label="Approximate location" className="sm:w-60" />
        <Input type="date" value={dateFrom} onChange={(e) => go(setDateFrom)(e.target.value)} aria-label="From date" className="sm:w-44" />
        <Input type="date" value={dateTo} onChange={(e) => go(setDateTo)(e.target.value)} aria-label="To date" className="sm:w-44" />
      </FilterBar>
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

"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, Pagination } from "@/components/ui";
import { ErrorState, FilterBar, FilterSelect, ListSkeleton, MATCH_DISCLAIMER, MatchCard, Notice, PageHeader, SearchBar } from "@/components/shared";
import { matchService, reportService } from "@/lib/api";

export default function MatchesPage() {
  const [q, setQ] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState("score");
  const [page, setPage] = useState(1);
  const categories = useQuery({ queryKey: ["categories"], queryFn: reportService.categories });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["matches", q, categoryId, level, sort, page],
    queryFn: () => matchService.list({ q, categoryId, level, sort, page, pageSize: 5 }),
  });
  const go = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <>
      <PageHeader title="Possible matches" description="Suggested matches between lost and found reports." />
      <div className="mb-5"><Notice tone="warn">{MATCH_DISCLAIMER}</Notice></div>
      <FilterBar>
        <SearchBar value={q} onChange={go(setQ)} placeholder="Search matches" />
        <FilterSelect value={categoryId} onChange={go(setCategoryId)} label="All categories" options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={level} onChange={go(setLevel)} label="All match levels" options={[{ value: "strong", label: "Strong possible match" }, { value: "potential", label: "Potential match" }, { value: "low", label: "Low similarity" }]} />
        <FilterSelect value={sort} onChange={go(setSort)} label="Sort" options={[{ value: "score", label: "Highest similarity" }, { value: "newest", label: "Newest" }]} />
      </FilterBar>
      {isLoading ? <ListSkeleton count={2} className="grid gap-4" /> : isError ? <ErrorState error={error} onRetry={() => refetch()} /> : data!.items.length === 0 ? (
        <EmptyState title="No matches yet" text="When a compatible lost or found report is submitted, suggestions for your reports will appear here." />
      ) : (
        <>
          <div className="grid gap-5">{data!.items.map((m) => <MatchCard key={m.id} match={m} />)}</div>
          <Pagination page={data!.page} pages={data!.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}

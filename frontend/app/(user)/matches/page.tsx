"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, Pagination } from "@/components/ui";
import { FilterBar, FilterSelect, ListSkeleton, MATCH_DISCLAIMER, MatchCard, Notice, PageHeader, PreviewBadge, SearchBar } from "@/components/shared";
import { matchService } from "@/lib/api";
import { categories } from "@/lib/data";

const PAGE_SIZE = 4;

export default function MatchesPage() {
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ["matches"], queryFn: matchService.list });
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [level, setLevel] = useState("");
  const [sort, setSort] = useState("score");
  const [page, setPage] = useState(1);

  const rows = useMemo(
    () =>
      (data ?? [])
        .filter((m) => !category || m.lost.category === category)
        .filter((m) => !level || m.level === level)
        .filter((m) => !q || `${m.lost.title} ${m.found.title}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => (sort === "score" ? (b.score ?? 0) - (a.score ?? 0) : b.found.date.localeCompare(a.found.date))),
    [data, q, category, level, sort],
  );
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const go = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };

  return (
    <>
      <PageHeader title="Possible matches" description="Suggested matches between lost and found reports." actions={<PreviewBadge text="Preview layout" />} />
      <div className="mb-5"><Notice tone="warn">{MATCH_DISCLAIMER} Scores are not calculated in Phase 1.</Notice></div>
      <FilterBar>
        <SearchBar value={q} onChange={go(setQ)} placeholder="Search matches" />
        <FilterSelect value={category} onChange={go(setCategory)} label="All categories" options={categories.map((c) => ({ value: c, label: c }))} />
        <FilterSelect value={level} onChange={go(setLevel)} label="All match levels" options={[{ value: "strong", label: "Strong possible match" }, { value: "potential", label: "Potential match" }, { value: "low", label: "Low similarity" }]} />
        <FilterSelect value={sort} onChange={setSort} label="Sort" options={[{ value: "score", label: "Highest similarity" }, { value: "date", label: "Newest found" }]} />
      </FilterBar>
      {isLoading ? <ListSkeleton count={2} className="grid gap-4" /> : isError ? (
        <EmptyState title="Could not load matches" text="Please try again." action={<Button onClick={() => refetch()}>Retry</Button>} />
      ) : rows.length === 0 ? (
        <EmptyState title="No matches yet" text="When AI matching is enabled, suggestions for your reports will appear here." />
      ) : (
        <>
          <div className="grid gap-5">{rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((m) => <MatchCard key={m.id} match={m} />)}</div>
          <Pagination page={page} pages={pages} onChange={setPage} />
        </>
      )}
    </>
  );
}

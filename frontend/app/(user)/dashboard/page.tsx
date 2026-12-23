"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { authService } from "@/lib/api";
import { Bell, FileSearch, PackageCheck, PackageSearch, Sparkles } from "lucide-react";
import { Button, Card, Skeleton } from "@/components/ui";
import { ErrorState, ItemCard, ListSkeleton, MatchLevelBadge, PageHeader, StatCard } from "@/components/shared";
import { useMe } from "@/components/auth";
import { claimService, matchService, notificationService, reportService } from "@/lib/api";
import { timeAgo } from "@/lib/utils";

function Welcome() {
  const qc = useQueryClient();
  const [hidden, setHidden] = useState(false);
  const dismiss = useMutation({ mutationFn: () => authService.updateProfile({ preferences: { onboarded: true } }), onSuccess: (u) => qc.setQueryData(["me"], u) });
  if (hidden) return null;
  const steps = [["Report", "Lost something? Report it. Found something? Report that. Photos help the AI a lot.", "/report/lost"], ["Review matches", "Suggestions appear on the Matches page with a score and the reasons.", "/matches"], ["Claim safely", "Send private proof. The finder checks it and you both confirm the handover.", "/claims"]] as const;
  return (
    <Card className="relative mb-6 overflow-hidden bg-navy-900 p-6 text-white">
      <button type="button" aria-label="Dismiss welcome" className="absolute right-3 top-3 cursor-pointer rounded-lg p-1.5 text-slate-300 hover:bg-white/10" onClick={() => { setHidden(true); dismiss.mutate(); }}><X className="h-4 w-4" /></button>
      <h2 className="text-lg font-bold">Welcome! Here is how it works</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {steps.map(([t, d, href], i) => (
          <Link key={t} href={href} className="rounded-xl bg-white/10 p-4 transition-colors hover:bg-white/15"><p className="text-xs font-bold text-teal-300">STEP {i + 1}</p><p className="mt-1 font-semibold">{t}</p><p className="mt-1 text-sm text-slate-300">{d}</p></Link>
        ))}
      </div>
      <p className="mt-4 text-xs text-slate-400">Scores are similarity suggestions, never proof of ownership. You can change alerts in Settings.</p>
    </Card>
  );
}

export default function DashboardPage() {
  const { data: me } = useMe();
  const lost = useQuery({ queryKey: ["reports", "mine", "lost"], queryFn: () => reportService.mine({ kind: "lost", pageSize: 3 }) });
  const found = useQuery({ queryKey: ["reports", "mine", "found"], queryFn: () => reportService.mine({ kind: "found", pageSize: 3 }) });
  const matches = useQuery({ queryKey: ["matches", "recent"], queryFn: () => matchService.list({ pageSize: 4 }) });
  const claims = useQuery({ queryKey: ["claims", "mine"], queryFn: () => claimService.mine() });
  const received = useQuery({ queryKey: ["claims", "received"], queryFn: () => claimService.received() });
  const notes = useQuery({ queryKey: ["notifications", 1], queryFn: () => notificationService.list(1) });

  const pending = [...(claims.data?.items ?? []), ...(received.data?.items ?? [])].filter((c) => c.status === "pending" || c.status === "under_review" || c.status === "more_info").length;
  const recent = [...(lost.data?.items ?? []), ...(found.data?.items ?? [])].slice(0, 3);
  const num = (q: { isLoading: boolean }, v?: number) => (q.isLoading ? "…" : (v ?? 0));

  return (
    <>
      <PageHeader
        title={`Welcome back${me ? `, ${me.name.split(" ")[0]}` : ""}`}
        description="Here is an overview of your reports and activity."
        actions={<><Button asChild variant="outline"><Link href="/report/found">Report found</Link></Button><Button asChild><Link href="/report/lost">Report lost</Link></Button></>}
      />
      {me && !me.preferences?.onboarded && <Welcome />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Lost reports" value={num(lost, lost.data?.total)} icon={PackageSearch} />
        <StatCard label="Found reports" value={num(found, found.data?.total)} icon={PackageCheck} tone="teal" />
        <StatCard label="Possible matches" value={num(matches, matches.data?.total)} icon={Sparkles} tone="blue" />
        <StatCard label="Open claims" value={num(claims, pending)} icon={FileSearch} tone="amber" hint="Yours and received" />
      </div>

      <h2 className="mb-3 mt-8 text-lg font-bold text-foreground">Recent reports</h2>
      {lost.isLoading || found.isLoading ? <ListSkeleton count={3} /> : lost.isError ? <ErrorState error={lost.error} onRetry={() => lost.refetch()} /> : recent.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted">You have no reports yet. Create your first report to start matching.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{recent.map((r) => <ItemCard key={r.id} report={r} />)}</div>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0 p-5">
          <h2 className="mb-3 text-lg font-bold text-foreground">Recent match suggestions</h2>
          {matches.isLoading ? <Skeleton className="h-20 w-full" /> : (matches.data?.items.length ?? 0) === 0 ? (
            <p className="text-sm text-muted">No suggestions yet. They appear after a compatible report is found.</p>
          ) : (
            <ul className="divide-y divide-border">
              {matches.data!.items.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0"><p className="truncate font-medium text-slate-900">{m.lost.title}</p><p className="text-xs text-muted">Similarity {m.score === null ? "n/a" : `${Math.round(m.score * 100)}%`}</p></div>
                  <MatchLevelBadge level={m.level} />
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="ghost" size="sm" className="mt-2"><Link href="/matches">View all matches</Link></Button>
        </Card>
        <Card className="min-w-0 p-5">
          <h2 className="mb-3 text-lg font-bold text-foreground">Recent notifications</h2>
          {notes.isLoading ? <Skeleton className="h-20 w-full" /> : (notes.data?.items.length ?? 0) === 0 ? <p className="text-sm text-muted">You have no notifications.</p> : (
            <ul className="divide-y divide-border">
              {notes.data!.items.slice(0, 4).map((n) => (
                <li key={n.id} className="flex items-start gap-3 py-3">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-indigo-brand" />
                  <div className="min-w-0"><p className={n.read ? "text-sm text-slate-700" : "text-sm font-semibold text-slate-900"}>{n.title}</p><p className="text-xs text-muted">{timeAgo(n.time)}</p></div>
                </li>
              ))}
            </ul>
          )}
          <Button asChild variant="ghost" size="sm" className="mt-2"><Link href="/notifications">View all</Link></Button>
        </Card>
      </div>
    </>
  );
}

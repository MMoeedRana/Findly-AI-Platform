"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Camera, FileSearch, Lock, MapPin, PackageCheck, PackageSearch, Search, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { ItemCard, ListSkeleton } from "@/components/shared";
import { reportService } from "@/lib/api";

const steps = [
  { icon: Camera, title: "Report", text: "Describe the item and add photos of what you lost or found." },
  { icon: Sparkles, title: "Get suggestions", text: "The platform compares reports and suggests possible matches." },
  { icon: UserCheck, title: "Verify and claim", text: "Submit private details so the real owner can be confirmed." },
  { icon: PackageCheck, title: "Recover", text: "Collect the item safely and close the report." },
];

const features = [
  { icon: Camera, title: "Image and text comparison", text: "Designed around pretrained open-source models, with no paid AI services." },
  { icon: Lock, title: "Private verification", text: "Hidden details of found items stay private until a claim is reviewed." },
  { icon: MapPin, title: "Approximate locations", text: "Only general areas are shown publicly to protect people and belongings." },
  { icon: ShieldCheck, title: "Moderated reports", text: "Admins can review, hide or close reports and claims." },
];

export default function LandingPage() {
  const lost = useQuery({ queryKey: ["reports", "search", "lost", "recent"], queryFn: () => reportService.search({ kind: "lost", pageSize: 3 }), retry: 0 });
  const found = useQuery({ queryKey: ["reports", "search", "found", "recent"], queryFn: () => reportService.search({ kind: "found", pageSize: 3 }), retry: 0 });
  const loading = lost.isLoading || found.isLoading;
  const a = lost.data?.items ?? [];
  const b = found.data?.items ?? [];
  const recentItems = Array.from({ length: 3 }, (_, i) => [a[i], b[i]]).flat().filter((r) => !!r).slice(0, 3);
  return (
    <>
      <section className="bg-gradient-to-b from-navy-900 to-navy-800 text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:py-24">
          <div className="grid items-center gap-10 lg:grid-cols-2">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-teal-300">
              <Sparkles className="h-3.5 w-3.5" /> Smart lost and found for universities
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-5xl">Lost something on campus? Let us help you find it.</h1>
            <p className="mt-4 text-base text-slate-300 sm:text-lg">
              Report a lost or found item in minutes. This platform is built to suggest possible matches from photos and descriptions, while keeping ownership checks safe and private.
            </p>
            <form action="/search" className="mt-7 flex flex-col gap-2 sm:flex-row" role="search">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input name="q" aria-label="Search items" placeholder="Search wallet, keys, laptop…" className="h-12 w-full rounded-xl bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400" />
              </div>
              <Button type="submit" variant="accent" size="lg">Search</Button>
            </form>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="bg-white text-foreground hover:bg-slate-100"><Link href="/report/lost"><PackageSearch className="h-5 w-5" />Report lost item</Link></Button>
              <Button asChild size="lg" variant="indigo"><Link href="/report/found"><PackageCheck className="h-5 w-5" />Report found item</Link></Button>
            </div>
          </div>
          <div className="hidden rounded-2xl border border-white/10 bg-white/5 p-6 lg:block" aria-hidden="true">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wide text-teal-300">How suggestions are built</p>
            <ul className="space-y-3 text-sm text-slate-200">
              {["Image similarity (CLIP embeddings)", "Description similarity (Sentence Transformers)", "Category, color and brand", "Approximate location and date"].map((t) => (
                <li key={t} className="flex items-center gap-3 rounded-xl bg-white/10 px-4 py-3"><Sparkles className="h-4 w-4 text-teal-300" />{t}</li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-slate-300">Scores are similarity suggestions. A person always verifies ownership.</p>
          </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h2 className="text-2xl font-bold text-foreground sm:text-3xl">How it works</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <Card key={s.title} className="p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-brand"><s.icon className="h-5 w-5" /></span>
                <span className="text-sm font-bold text-muted">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 font-semibold text-slate-900">{s.title}</h3>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-foreground sm:text-3xl">Built for trust</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-border p-5">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-brand"><f.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-1 text-sm text-muted">{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3"><h2 className="text-2xl font-bold text-foreground sm:text-3xl">Recently reported</h2></div>
          <Button asChild variant="outline" size="sm"><Link href="/search">Search all</Link></Button>
        </div>
        {loading ? <div className="mt-6"><ListSkeleton count={3} /></div> : recentItems.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-border bg-white p-8 text-center text-sm text-muted">No reports have been published yet, or the server is not reachable.</p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{recentItems.map((r) => <ItemCard key={r.id} report={r} />)}</div>
        )}
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <Card className="flex flex-col gap-4 bg-navy-900 p-6 text-white sm:flex-row sm:items-center sm:p-8">
          <FileSearch className="h-10 w-10 shrink-0 text-teal-300" />
          <div>
            <h2 className="text-xl font-bold">Safety and privacy first</h2>
            <p className="mt-1 text-sm text-slate-300">
              Suggested matches never prove ownership. Public pages show approximate locations only, and private verification details are visible only to authorized reviewers. Meet in public campus places when handing over items.
            </p>
          </div>
        </Card>
      </section>
    </>
  );
}

"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BellRing, Camera, CheckCircle2, ChevronDown, FileSearch, Lock, MapPin, PackageCheck, PackageSearch, Search, ShieldCheck, Sparkles, TextSearch, UserCheck, Wand2 } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { ItemCard, ListSkeleton } from "@/components/shared";
import { CountUp, Reveal, Stagger, StaggerItem, motion } from "@/components/motion";
import { reportService, statsService } from "@/lib/api";
import { useBrand } from "@/components/brand";

const steps = [
  { icon: PackageSearch, title: "Report", text: "Describe what you lost or found and add up to five photos." },
  { icon: Camera, title: "Compare", text: "Photos and descriptions are turned into numbers by open-source models and compared." },
  { icon: Sparkles, title: "Suggest", text: "Possible matches are listed with a score and the reasons behind it." },
  { icon: UserCheck, title: "Verify", text: "The owner submits private proof. The finder reviews it." },
  { icon: PackageCheck, title: "Return", text: "Both sides confirm the handover and the reports are closed." },
];
const features = [
  { icon: Camera, title: "Image matching", text: "OpenCLIP compares the look of items, not just their words.", span: "lg:col-span-2" },
  { icon: TextSearch, title: "Semantic text matching", text: "MiniLM understands that “billfold” and “wallet” are close.", span: "" },
  { icon: Wand2, title: "Explained suggestions", text: "Every match shows image, text, attribute and place scores separately.", span: "" },
  { icon: Lock, title: "Private verification", text: "Hidden details stay hidden until a claim is reviewed.", span: "" },
  { icon: BellRing, title: "Notifications", text: "Get told when a possible match or claim update arrives.", span: "" },
  { icon: ShieldCheck, title: "Moderated by admins", text: "Reports, claims and matches can be reviewed, hidden or closed.", span: "lg:col-span-2" },
];
const faqs = [
  { q: "Does a high score prove the item is mine?", a: "No. The score only measures how similar two reports are. Ownership is decided by a person after you submit private proof." },
  { q: "Is my exact location shown to others?", a: "No. Public pages show only the approximate area. Coordinates and private verification details are never public." },
  { q: "What happens if the AI model is unavailable?", a: "The report is still saved and marked as failed with a retry option. Text matching may fall back to keywords, and it is labelled as non-AI." },
  { q: "Does it cost anything to use the AI?", a: "No paid AI service is used. The models are open source and run on the platform's own server." },
];

function MatchVisual() {
  return (
    <div className="relative mx-auto h-[360px] w-full max-w-md" aria-hidden="true">
      <motion.div className="absolute left-0 top-4 w-56 rounded-2xl border border-white/15 bg-white/10 p-3 shadow-2xl backdrop-blur" animate={{ y: [0, -8, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/wallet-lost.jpg" alt="" className="h-32 w-full rounded-xl object-cover" />
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-indigo-300">Lost</p>
        <p className="text-sm font-semibold text-white">Black leather wallet</p>
        <p className="text-xs text-slate-300">Main Library</p>
      </motion.div>
      <motion.div className="absolute bottom-2 right-0 w-56 rounded-2xl border border-white/15 bg-white/10 p-3 shadow-2xl backdrop-blur" animate={{ y: [0, 8, 0] }} transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/wallet-found.jpg" alt="" className="h-32 w-full rounded-xl object-cover" />
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-teal-300">Found</p>
        <p className="text-sm font-semibold text-white">Black leather wallet</p>
        <p className="text-xs text-slate-300">Library entrance</p>
      </motion.div>
      <motion.div className="absolute left-1/2 top-1/2 flex h-24 w-24 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-white shadow-lift" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5, type: "spring", stiffness: 200, damping: 14 }}>
        <Sparkles className="h-4 w-4 text-indigo-brand" />
        <span className="text-xl font-bold text-foreground">Match</span>
        <span className="text-[10px] font-medium text-muted">similarity</span>
      </motion.div>
    </div>
  );
}

export default function LandingPage() {
  const brand = useBrand();
  const lost = useQuery({ queryKey: ["reports", "search", "lost", "recent"], queryFn: () => reportService.search({ kind: "lost", pageSize: 3 }), retry: 0 });
  const found = useQuery({ queryKey: ["reports", "search", "found", "recent"], queryFn: () => reportService.search({ kind: "found", pageSize: 3 }), retry: 0 });
  const stats = useQuery({ queryKey: ["stats", "public"], queryFn: statsService.publicStats, retry: 0 });
  const loading = lost.isLoading || found.isLoading;
  const a = lost.data?.items ?? [];
  const b = found.data?.items ?? [];
  const recentItems = Array.from({ length: 3 }, (_, i) => [a[i], b[i]]).flat().filter((r) => !!r).slice(0, 6);
  const s = stats.data;
  const hasStats = !!s && s.lost_reports + s.found_reports > 0;
  return (
    <>
      <section className="relative overflow-hidden bg-navy-900 text-white">
        <div className="bg-grid absolute inset-0" aria-hidden="true" />
        <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-brand/40 blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-40 right-0 h-96 w-96 rounded-full bg-teal-brand/30 blur-3xl" aria-hidden="true" />
        <div className="relative mx-auto max-w-[1440px] px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
            <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-teal-300 backdrop-blur">
                <Sparkles className="h-3.5 w-3.5" /> AI-assisted lost and found for campuses
              </span>
              <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl">
                Lost it on campus?<br /><span className="bg-gradient-to-r from-indigo-300 to-teal-300 bg-clip-text text-transparent">Let {brand.name} find it.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base text-slate-300 sm:text-lg">
                Report in minutes. Photos and descriptions are compared by open-source AI models, and every suggestion shows why it appeared. A person always verifies ownership.
              </p>
              <form action="/search" className="mt-8 flex max-w-xl flex-col gap-2 rounded-2xl border border-white/15 bg-white/10 p-2 backdrop-blur sm:flex-row" role="search">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
                  <input name="q" aria-label="Search items" placeholder="Search wallet, keys, laptop…" className="h-12 w-full rounded-xl bg-transparent pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-400" />
                </div>
                <Button type="submit" variant="accent" size="lg">Search <ArrowRight className="h-4 w-4" /></Button>
              </form>
              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="bg-white text-foreground shadow-lg hover:bg-slate-100"><Link href="/report/lost"><PackageSearch className="h-5 w-5" />Report lost item</Link></Button>
                <Button asChild size="lg" variant="indigo" className="shadow-lg shadow-indigo-brand/40"><Link href="/report/found"><PackageCheck className="h-5 w-5" />Report found item</Link></Button>
              </div>
            </motion.div>
            <motion.div className="hidden lg:block" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, delay: 0.15 }}>
              <MatchVisual />
            </motion.div>
          </div>
        </div>
      </section>

      {hasStats && (
        <section className="relative z-10 mx-auto -mt-10 max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <Reveal>
            <Card className="grid grid-cols-2 divide-border p-2 shadow-lift sm:grid-cols-4 sm:divide-x">
              {[["Lost reports", s!.lost_reports], ["Found reports", s!.found_reports], ["Suggested matches", s!.suggested_matches], ["Items returned", s!.returned]].map(([l, v]) => (
                <div key={l as string} className="px-4 py-4 text-center">
                  <p className="text-3xl font-extrabold text-foreground"><CountUp value={v as number} /></p>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted">{l}</p>
                </div>
              ))}
            </Card>
          </Reveal>
        </section>
      )}

      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-8">
        <Reveal><p className="text-sm font-semibold uppercase tracking-wide text-indigo-brand">How it works</p><h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">From “I lost it” to “I have it back” in five steps</h2></Reveal>
        <Stagger className="relative mt-12 grid gap-5 md:grid-cols-5">
          <div className="absolute left-[10%] right-[10%] top-7 hidden h-px bg-gradient-to-r from-indigo-brand/0 via-indigo-brand/40 to-indigo-brand/0 md:block" aria-hidden="true" />
          {steps.map((st, i) => (
            <StaggerItem key={st.title} className="relative text-center md:text-left">
              <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-brand to-teal-brand text-white shadow-lg shadow-indigo-brand/30 md:mx-0"><st.icon className="h-6 w-6" /></span>
              <p className="mt-4 text-xs font-bold text-muted">STEP {i + 1}</p>
              <h3 className="mt-1 text-lg font-bold text-foreground">{st.title}</h3>
              <p className="mt-1 text-sm text-muted">{st.text}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
          <Reveal><p className="text-sm font-semibold uppercase tracking-wide text-teal-brand">Platform</p><h2 className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Built for trust, not just for matching</h2></Reveal>
          <Stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((f) => (
              <StaggerItem key={f.title} className={f.span}>
                <motion.div whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} className="group h-full rounded-3xl border border-border bg-gradient-to-b from-white to-slate-50 p-6 shadow-soft transition-shadow hover:shadow-lift">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-brand/10 text-indigo-brand transition-colors group-hover:bg-indigo-brand group-hover:text-white"><f.icon className="h-6 w-6" /></span>
                  <h3 className="mt-5 text-lg font-bold text-foreground">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{f.text}</p>
                </motion.div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-4 py-20 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <Reveal><p className="text-sm font-semibold uppercase tracking-wide text-indigo-brand">Live from the platform</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Recently reported</h2></Reveal>
          <Button asChild variant="outline"><Link href="/search">Search all <ArrowRight className="h-4 w-4" /></Link></Button>
        </div>
        {loading ? <div className="mt-8"><ListSkeleton count={3} /></div> : recentItems.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-dashed border-border bg-white p-10 text-center text-sm text-muted">No reports have been published yet, or the server is not reachable.</p>
        ) : (
          <Stagger className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{recentItems.map((r) => <StaggerItem key={r.id}><ItemCard report={r} /></StaggerItem>)}</Stagger>
        )}
      </section>

      <section className="mx-auto max-w-[1440px] px-4 pb-20 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-wide text-teal-brand">FAQ</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Questions people ask first</h2>
            <p className="mt-3 text-muted">Something else? <Link href="/help" className="font-semibold text-indigo-brand hover:underline">Contact support</Link>.</p>
          </Reveal>
          <Stagger className="space-y-3" step={0.06}>
            {faqs.map((f) => (
              <StaggerItem key={f.q}>
                <Card className="p-0 shadow-soft"><details className="group p-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-foreground">{f.q}<ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" /></summary><p className="mt-3 text-sm leading-relaxed text-muted">{f.a}</p></details></Card>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </section>

      <section className="mx-auto max-w-[1440px] px-4 pb-20 sm:px-6 lg:px-8">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-navy-900 p-8 text-white shadow-lift sm:p-12">
            <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-teal-brand/30 blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-col gap-6 md:flex-row md:items-center">
              <FileSearch className="h-12 w-12 shrink-0 text-teal-300" />
              <div className="flex-1">
                <h2 className="text-2xl font-extrabold">Safety and privacy first</h2>
                <p className="mt-2 max-w-2xl text-sm text-slate-300">Suggested matches never prove ownership. Public pages show approximate locations only, and private verification details are visible only to authorized reviewers. Meet in public campus places when handing over items.</p>
                <p className="mt-3 flex items-center gap-2 text-xs text-slate-400"><MapPin className="h-3.5 w-3.5" /><CheckCircle2 className="h-3.5 w-3.5" /> Approximate locations · private proof · admin oversight</p>
              </div>
              <Button asChild size="lg" variant="accent"><Link href="/register">Create free account</Link></Button>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}

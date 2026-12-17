import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Lock, MapPin, Sparkles } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { ItemThumb, Notice, PageHeader, PreviewBadge, StatusBadge } from "@/components/shared";
import { reports } from "@/lib/data";
import { formatDate } from "@/lib/utils";

export default async function ReportDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = reports.find((x) => x.id === id);
  if (!r) notFound();
  const attrs = [["Category", r.category], ["Color", r.color], ["Brand", r.brand ?? "Not provided"], ["Distinguishing features", r.features]];

  return (
    <>
      <PageHeader title={r.title} description={`${r.kind === "lost" ? "Lost" : "Found"} item report`} actions={<><PreviewBadge /><StatusBadge status={r.status} /></>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="overflow-hidden">
            <ItemThumb category={r.category} kind={r.kind} className="h-56 sm:h-72" />
            <div className="p-5">
              <Badge tone={r.kind === "lost" ? "indigo" : "teal"}>{r.kind === "lost" ? "Lost" : "Found"}</Badge>
              <p className="mt-3 text-slate-700">{r.description}</p>
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                {attrs.map(([k, v]) => <div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 text-sm text-slate-900">{v}</dd></div>)}
              </dl>
              <div className="mt-5 flex flex-wrap gap-4 border-t border-border pt-4 text-sm text-slate-600">
                <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{r.location} (approximate)</span>
                <span className="flex items-center gap-1.5"><CalendarDays className="h-4 w-4" />{formatDate(r.date)}</span>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-navy-900"><Sparkles className="h-5 w-5 text-indigo-brand" />Possible matches</h2>
            <p className="mt-2 text-sm text-muted">Match suggestions for this report will appear here once AI matching is enabled in Phase 2.</p>
            <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/matches">View sample matches page</Link></Button>
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-navy-900">Claim or contact</h2>
            <p className="mt-2 text-sm text-muted">Contact details stay private. Use a claim to prove ownership safely.</p>
            <Button className="mt-4 w-full" disabled>Submit claim (Phase 2)</Button>
          </Card>
          <Notice><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Privacy</span>Exact location and private verification details are hidden from public view.</Notice>
        </div>
      </div>
    </>
  );
}

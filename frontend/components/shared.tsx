"use client";

import Link from "next/link";
import * as React from "react";
import {
  Bell, Briefcase, CalendarDays, FileText, Gem, ImagePlus, Info, Key, Laptop, MapPin, PackageSearch, Search, Shirt, Wallet, X, type LucideIcon,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, Dialog, DialogTrigger, Input, Select, Skeleton, Textarea } from "@/components/ui";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { claimService, imageSrc, thumbSrc } from "@/lib/api";
import { cn, formatDate, timeAgo } from "@/lib/utils";
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGES } from "@/lib/schemas";
import type { AppNotification, ClaimStatus, MatchLevel, MatchSuggestion, Report, ReportStatus } from "@/lib/types";

/* ---------- Headers & notices ---------- */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function PreviewBadge({ text = "Preview data" }: { text?: string }) {
  return <Badge tone="amber">{text}</Badge>;
}

export function Notice({ children, tone = "info" }: { children: React.ReactNode; tone?: "info" | "warn" }) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-xl border p-4 text-sm",
        tone === "warn" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-indigo-100 bg-indigo-50 text-indigo-900",
      )}
    >
      <Info className="mt-0.5 h-5 w-5 shrink-0" />
      <div>{children}</div>
    </div>
  );
}

export const MATCH_DISCLAIMER =
  "AI-generated matches are suggestions based on similarities in images, descriptions and report attributes. They do not verify ownership. Please complete the claim verification process before collecting an item.";

/* ---------- Stats ---------- */
export function StatCard({ label, value, icon: Icon, hint, tone = "indigo" }: { label: string; value: string | number; icon: LucideIcon; hint?: string; tone?: "indigo" | "teal" | "amber" | "blue" }) {
  const tones = { indigo: "bg-indigo-50 text-indigo-brand", teal: "bg-teal-50 text-teal-brand", amber: "bg-amber-50 text-amber-600", blue: "bg-blue-50 text-blue-600" };
  return (
    <Card className="p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted">{label}</p>
          <p className="mt-1 text-3xl font-bold text-foreground">{value}</p>
        </div>
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", tones[tone])}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

/* ---------- Status badges ---------- */
const reportTone: Record<ReportStatus, { label: string; tone: React.ComponentProps<typeof Badge>["tone"] }> = {
  active: { label: "Active", tone: "green" },
  matched: { label: "Possible match", tone: "indigo" },
  claimed: { label: "Claim in progress", tone: "blue" },
  resolved: { label: "Resolved", tone: "teal" },
  closed: { label: "Closed", tone: "slate" },
  pending_review: { label: "Pending review", tone: "amber" },
  hidden: { label: "Hidden", tone: "red" },
};
export function StatusBadge({ status }: { status: ReportStatus }) {
  return <Badge tone={reportTone[status].tone}>{reportTone[status].label}</Badge>;
}

const claimTone: Record<ClaimStatus, { label: string; tone: React.ComponentProps<typeof Badge>["tone"] }> = {
  pending: { label: "Pending", tone: "amber" },
  under_review: { label: "Under review", tone: "blue" },
  more_info: { label: "More information required", tone: "indigo" },
  approved: { label: "Approved", tone: "green" },
  handover_pending: { label: "Handover pending", tone: "amber" },
  rejected: { label: "Rejected", tone: "red" },
  completed: { label: "Completed", tone: "teal" },
};
export function ClaimBadge({ status }: { status: ClaimStatus }) {
  return <Badge tone={claimTone[status].tone}>{claimTone[status].label}</Badge>;
}

const levelTone: Record<MatchLevel, { label: string; tone: React.ComponentProps<typeof Badge>["tone"] }> = {
  strong: { label: "Strong possible match", tone: "green" },
  potential: { label: "Potential match", tone: "indigo" },
  low: { label: "Low similarity", tone: "slate" },
};
export function MatchLevelBadge({ level }: { level: MatchLevel }) {
  return <Badge tone={levelTone[level].tone}>{levelTone[level].label}</Badge>;
}

/* ---------- Item card ---------- */
const categoryIcons: Record<string, LucideIcon> = {
  Electronics: Laptop, Wallets: Wallet, Bags: Briefcase, Documents: FileText, Keys: Key, Clothing: Shirt, Accessories: Gem,
};

export function ItemThumb({ category, kind, className, image, thumb }: { category: string; kind: Report["kind"]; className?: string; image?: string; thumb?: boolean }) {
  const Icon = categoryIcons[category] ?? PackageSearch;
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={thumb ? thumbSrc(image) : imageSrc(image)} alt={`${category} item`} className={cn("object-cover", className)} />;
  }
  return (
    <div
      className={cn(
        "flex items-center justify-center bg-gradient-to-br",
        kind === "lost" ? "from-indigo-100 to-indigo-50 text-indigo-brand" : "from-teal-100 to-teal-50 text-teal-brand",
        className,
      )}
      role="img"
      aria-label={`${category}, no photo`}
    >
      <Icon className="h-10 w-10" />
    </div>
  );
}

export function ItemCard({ report, href }: { report: Report; href?: string }) {
  return (
    <Card className="group overflow-hidden rounded-3xl shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="overflow-hidden"><ItemThumb category={report.category} kind={report.kind} image={report.images[0]?.url} thumb className="h-44 w-full transition-transform duration-500 group-hover:scale-105" /></div>
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <Badge tone={report.kind === "lost" ? "indigo" : "teal"}>{report.kind === "lost" ? "Lost" : "Found"}</Badge>
          <StatusBadge status={report.status} />
        </div>
        <h3 className="truncate font-semibold text-slate-900">
          <Link href={href ?? `/reports/${report.kind}/${report.id}`} className="hover:text-indigo-brand">{report.title}</Link>
        </h3>
        <p className="flex items-center gap-1.5 text-xs text-muted"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{report.location}</span></p>
        <p className="flex items-center gap-1.5 text-xs text-muted"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{formatDate(report.date)}</p>
      </div>
    </Card>
  );
}

/* ---------- Search & filters ---------- */
export function SearchBar({ value, onChange, placeholder = "Search…" }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-10" aria-label={placeholder} />
    </div>
  );
}

export function FilterSelect({ value, onChange, label, options }: { value: string; onChange: (v: string) => void; label: string; options: { value: string; label: string }[] }) {
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="sm:w-44">
      <option value="">{label}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </Select>
  );
}

export function FilterBar({ children }: { children: React.ReactNode }) {
  return <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{children}</div>;
}

/* ---------- Data table ---------- */
export interface Column<T> {
  header: string;
  cell: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTable<T extends { id: string }>({ columns, rows, loading }: { columns: Column<T>[]; rows: T[]; loading?: boolean }) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-muted">
            <tr>{columns.map((c) => <th key={c.header} className={cn("px-4 py-3 font-semibold", c.className)}>{c.header}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>{columns.map((c) => <td key={c.header} className="px-4 py-4"><Skeleton className="h-4 w-full" /></td>)}</tr>
                ))
              : rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/60">
                    {columns.map((c) => <td key={c.header} className={cn("px-4 py-3.5 align-middle", c.className)}>{c.cell(row)}</td>)}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function ListSkeleton({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={className ?? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
      {Array.from({ length: count }).map((_, i) => <Skeleton key={i} className="h-60 w-full rounded-2xl" />)}
    </div>
  );
}

/* ---------- Form field wrapper ---------- */
export function FormField({ label, error, hint, children, optional }: { label: string; error?: string; hint?: string; children: React.ReactElement<{ id?: string }>; optional?: boolean }) {
  const id = React.useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        {label}
        {optional && <span className="text-xs font-normal text-muted">(optional)</span>}
      </label>
      {React.cloneElement(children, { id })}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

/* ---------- Image upload with preview ---------- */
export function ImageUpload({ files, onChange, error }: { files: File[]; onChange: (f: File[]) => void; error?: string }) {
  const [localError, setLocalError] = React.useState("");
  const [over, setOver] = React.useState(false);
  const previews = React.useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  React.useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    let problem = "";
    for (const f of Array.from(list)) {
      if (!ACCEPTED_IMAGE_TYPES.includes(f.type)) problem = "Only JPEG, PNG or WebP images are allowed.";
      else if (f.size > MAX_IMAGE_BYTES) problem = "Each image must be 5 MB or smaller.";
      else if (next.length >= MAX_IMAGES) problem = `You can upload up to ${MAX_IMAGES} images.`;
      else next.push(f);
    }
    setLocalError(problem);
    onChange(next);
  }

  return (
    <div>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}
        className={cn("flex cursor-pointer flex-col items-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors hover:border-indigo-brand hover:bg-indigo-50/40", over ? "border-indigo-brand bg-indigo-50" : "border-slate-300 bg-slate-50")}>
        <ImagePlus className="h-8 w-8 text-indigo-brand" />
        <span className="mt-2 text-sm font-semibold text-slate-800">Drag photos here or click to upload</span>
        <span className="mt-1 text-xs text-muted">JPEG, PNG or WebP, up to 5 MB each, maximum {MAX_IMAGES} images</span>
        <input
          type="file"
          accept={ACCEPTED_IMAGE_TYPES.join(",")}
          multiple
          className="sr-only"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {(localError || error) && <p role="alert" className="mt-2 text-xs font-medium text-red-600">{localError || error}</p>}
      {previews.length > 0 && (
        <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5">
          {previews.map((src, i) => (
            <li key={src} className="relative aspect-square overflow-hidden rounded-xl border border-border bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`Selected upload ${i + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                onClick={() => onChange(files.filter((_, idx) => idx !== i))}
                className="absolute right-1 top-1 cursor-pointer rounded-full bg-navy-900/80 p-1 text-white hover:bg-navy-900"
                aria-label={`Remove image ${i + 1}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Notifications ---------- */
export function NotificationList({ items, onRead }: { items: AppNotification[]; onRead: (id: string) => void }) {
  return (
    <Card className="divide-y divide-border overflow-hidden">
      {items.map((n) => (
        <div key={n.id} className={cn("flex items-start gap-3 p-4", !n.read && "bg-indigo-50/50")}>
          <span className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full", n.type === "match" ? "bg-indigo-100 text-indigo-brand" : n.type === "claim" ? "bg-teal-100 text-teal-brand" : "bg-slate-100 text-slate-600")}>
            <Bell className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-slate-900">{n.title}</p>
              {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-brand" aria-label="Unread" />}
            </div>
            <p className="text-sm text-slate-600">{n.message}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-muted">{timeAgo(n.time)}</span>
              <Link href={n.href} className="font-semibold text-indigo-brand hover:underline">View</Link>
              {!n.read && <button className="cursor-pointer font-semibold text-slate-600 hover:underline" onClick={() => onRead(n.id)}>Mark as read</button>}
            </div>
          </div>
        </div>
      ))}
    </Card>
  );
}

/* ---------- Claim dialog and match comparison card ---------- */
export function ClaimDialog({ matchId, title }: { matchId: string; title: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [details, setDetails] = React.useState("");
  const m = useMutation({
    mutationFn: () => claimService.create(matchId, message, details),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["matches"] });
      qc.invalidateQueries({ queryKey: ["claims"] });
      setOpen(false);
    },
  });
  const tooShort = message.trim().length < 10;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm">Submit claim</Button></DialogTrigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/50" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
          <DialogPrimitive.Title className="text-lg font-bold text-slate-900">Claim: {title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1 text-sm text-slate-600">
            A suggested match is not proof of ownership. Explain why this item is yours. Private details are shown only to the finder and administrators.
          </DialogPrimitive.Description>
          <div className="mt-4 space-y-4">
            <FormField label="Message" hint="At least 10 characters"><Textarea value={message} onChange={(e) => setMessage(e.target.value)} /></FormField>
            <FormField label="Private identifying details" optional hint="For example contents or marks only the owner knows."><Textarea value={details} onChange={(e) => setDetails(e.target.value)} /></FormField>
            {m.isError && <p role="alert" className="text-sm font-medium text-red-600">{(m.error as Error).message}</p>}
          </div>
          <div className="mt-5 flex justify-end gap-3">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={tooShort || m.isPending} onClick={() => m.mutate()}>{m.isPending ? "Sending…" : "Send claim"}</Button>
          </div>
          <DialogPrimitive.Close className="absolute right-4 top-4 cursor-pointer text-slate-400 hover:text-slate-700" aria-label="Close"><X className="h-5 w-5" /></DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </Dialog>
  );
}

const pct = (v: number | null) => (v === null ? "Not available" : `${Math.round(v * 100)}%`);

export function MatchCard({ match, readOnly }: { match: MatchSuggestion; readOnly?: boolean }) {
  const other = match.role === "found_owner" ? match.lost : match.found;
  const canClaim = match.role === "lost_owner" && !match.claimStatus && !readOnly;
  return (
    <Card className="overflow-hidden">
      <div className="grid gap-px bg-border sm:grid-cols-2">
        {[match.lost, match.found].map((r) => (
          <div key={r.id} className="bg-white">
            <ItemThumb category={r.category} kind={r.kind} image={r.images[0]?.url} className="h-40 w-full sm:h-48" />
            <div className="space-y-1 p-4">
              <Badge tone={r.kind === "lost" ? "indigo" : "teal"}>{r.kind === "lost" ? "Lost item" : "Found item"}</Badge>
              <p className="font-semibold text-slate-900">{r.title}</p>
              <p className="text-xs text-muted">{r.location} · {formatDate(r.date)} · <StatusBadge status={r.status} /></p>
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <MatchLevelBadge level={match.level} />
          <div className="text-right">
            <p className="text-xs text-muted">Similarity score (not a probability of ownership)</p>
            <p className="text-2xl font-bold text-foreground">{pct(match.score)}</p>
          </div>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p className="mb-2 font-semibold text-slate-800">Matching factors</p>
          <ul className="grid gap-x-10 gap-y-1.5 sm:grid-cols-2">
            {[["Image similarity", match.imageSimilarity], ["Description similarity", match.textSimilarity], ["Attributes (category, color, brand)", match.attributeSimilarity], ["Location overlap", match.locationSimilarity]].map(([label, v]) => (
              <li key={label as string} className="flex justify-between gap-3 text-slate-600"><span>{label}</span><span className="text-right font-medium text-slate-800">{pct(v as number | null)}</span></li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">{match.explanation}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm"><Link href={`/reports/${other.kind}/${other.id}`}>View report</Link></Button>
          {canClaim && <ClaimDialog matchId={match.id} title={match.found.title} />}
          {match.claimStatus && <ClaimBadge status={match.claimStatus} />}
          {match.role === "found_owner" && <Button asChild size="sm"><Link href="/claims">Review claims</Link></Button>}
        </div>
      </div>
    </Card>
  );
}

/* ---------- Simple CSS charts (preview only) ---------- */
export function BarChart({ data }: { data: { label: string; lost: number; found: number }[] }) {
  const max = Math.max(...data.flatMap((d) => [d.lost, d.found]));
  return (
    <div>
      <div className="flex h-52 items-end gap-3 sm:gap-5">
        {data.map((d) => (
          <div key={d.label} className="flex h-full flex-1 flex-col justify-end">
            <div className="flex flex-1 items-end justify-center gap-1">
              <div className="w-full max-w-5 rounded-t bg-indigo-brand" style={{ height: `${(d.lost / max) * 100}%` }} title={`Lost: ${d.lost}`} />
              <div className="w-full max-w-5 rounded-t bg-teal-brand" style={{ height: `${(d.found / max) * 100}%` }} title={`Found: ${d.found}`} />
            </div>
            <p className="mt-2 text-center text-xs text-muted">{d.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-indigo-brand" />Lost</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal-brand" />Found</span>
      </div>
    </div>
  );
}

export function ShareBars({ data }: { data: { label: string; value: number }[] }) {
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label}>
          <div className="mb-1 flex justify-between text-sm"><span className="text-slate-700">{d.label}</span><span className="font-semibold text-slate-900">{d.value}%</span></div>
          <div className="h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-brand" style={{ width: `${d.value}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center">
      <p className="font-semibold text-red-800">Could not load this data</p>
      <p className="mt-1 text-sm text-red-700">{(error as Error)?.message}</p>
      <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>Retry</Button>
    </div>
  );
}

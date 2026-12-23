"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, CheckCircle2, Circle, Flag, Lock, MessageSquare, PackageCheck, Send, ShieldCheck } from "lucide-react";
import { Button, Card, ConfirmDialog, EmptyState, Tabs, Textarea } from "@/components/ui";
import { ClaimBadge, ErrorState, ListSkeleton, Notice, PageHeader } from "@/components/shared";
import { Stagger, StaggerItem } from "@/components/motion";
import { claimService } from "@/lib/api";
import { cn, formatDate } from "@/lib/utils";
import type { Claim } from "@/lib/types";

const REVIEW = [
  { status: "under_review", label: "Start review" }, { status: "more_info", label: "Request info" },
  { status: "approved", label: "Approve" }, { status: "rejected", label: "Reject" },
];
const NEXT: Record<string, string[]> = {
  pending: ["under_review", "more_info", "approved", "rejected"], under_review: ["more_info", "approved", "rejected"], more_info: ["under_review", "rejected"], approved: ["rejected"],
};
const ROLE = { claimant: "Claimant", finder: "Finder", admin: "Admin", system: "System" } as Record<string, string>;

function Timeline({ claim }: { claim: Claim }) {
  const pending = claim.status === "approved" ? "Handover pending" : claim.status === "handover_pending" ? "Receipt confirmation" : null;
  return (
    <ol className="space-y-3" aria-label="Claim timeline">
      {claim.timeline.map((e, i) => (
        <li key={i} className="flex gap-3">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-brand" />
          <div className="text-sm"><p className="font-medium text-foreground">{e.event}</p><p className="text-xs text-muted">{ROLE[e.actor] ?? e.actor} · {formatDate(e.at)}</p></div>
        </li>
      ))}
      {pending && <li className="flex gap-3"><Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" /><p className="text-sm text-muted">Next: {pending}</p></li>}
    </ol>
  );
}

function Messages({ claim }: { claim: Claim }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const q = useQuery({ queryKey: ["claim-messages", claim.id], queryFn: () => claimService.messages(claim.id), refetchInterval: 20_000 });
  const send = useMutation({ mutationFn: () => claimService.send(claim.id, text), onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: ["claim-messages", claim.id] }); } });
  const flag = useMutation({ mutationFn: (v: { id: string; note: string }) => claimService.reportMessage(claim.id, v.id, v.note) });
  const block = useMutation({ mutationFn: () => claimService.blockMessages(claim.id), onSuccess: () => qc.invalidateQueries({ queryKey: ["claims"] }) });
  const closed = claim.status === "rejected" || claim.status === "completed" || (claim.messagesBlocked && claim.role !== "admin");
  return (
    <div className="space-y-3">
      {flag.isSuccess && <p role="status" className="rounded-lg bg-teal-50 p-2 text-xs font-medium text-teal-800">Reported. An administrator will review the message.</p>}
      {(flag.isError || block.isError) && <p role="alert" className="text-xs font-medium text-red-600">{((flag.error ?? block.error) as Error).message}</p>}
      {claim.messagesBlocked && <p className="rounded-lg bg-amber-50 p-2 text-xs font-medium text-amber-900">Messaging was stopped on this claim.</p>}
      <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3" role="log" aria-label="Claim messages">
        {q.isLoading ? <p className="text-sm text-muted">Loading…</p> : q.data?.length ? q.data.map((m) => (
          <div key={m.id} className={cn("max-w-[85%] rounded-2xl px-3.5 py-2 text-sm", m.mine ? "ml-auto bg-navy-900 text-white" : "bg-white text-foreground shadow-sm")}>
            <p className={cn("text-[11px] font-semibold", m.mine ? "text-teal-300" : "text-indigo-brand")}>{m.mine ? "You" : m.sender}</p>
            <p className="whitespace-pre-line">{m.body}</p>
            <p className={cn("mt-1 flex items-center gap-2 text-[10px]", m.mine ? "text-slate-300" : "text-muted")}>{formatDate(m.at)}{m.mine && m.read ? " · read" : ""}
              {!m.mine && m.role !== "admin" && <button type="button" className="inline-flex cursor-pointer items-center gap-0.5 font-semibold text-red-600 hover:underline" onClick={() => { const note = window.prompt("Why are you reporting this message?"); if (note && note.trim().length >= 5) flag.mutate({ id: m.id, note: note.trim() }); }}><Flag className="h-3 w-3" />Report</button>}</p>
          </div>
        )) : <p className="text-sm text-muted">No messages yet. Use this to arrange a safe handover. Do not share phone numbers or addresses here.</p>}
      </div>
      {!closed && claim.role !== "admin" && (
        <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-slate-600 hover:text-red-600" onClick={() => { if (window.confirm("Stop all further messages on this claim? You can still complete the handover.")) block.mutate(); }}><Ban className="h-3.5 w-3.5" />Stop messages</button>
      )}
      {!closed && (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(); }}>
          <Textarea className="min-h-11 flex-1" rows={1} maxLength={1000} placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
          <Button type="submit" size="icon" disabled={!text.trim() || send.isPending} aria-label="Send message"><Send className="h-4 w-4" /></Button>
        </form>
      )}
      {send.isError && <p role="alert" className="text-sm font-medium text-red-600">{(send.error as Error).message}</p>}
    </div>
  );
}

function ClaimCard({ claim, reviewer }: { claim: Claim; reviewer: boolean }) {
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [chat, setChat] = useState(false);
  const [issue, setIssue] = useState("");
  const done = () => { setNote(""); setIssue(""); qc.invalidateQueries({ queryKey: ["claims"] }); qc.invalidateQueries({ queryKey: ["reports"] }); qc.invalidateQueries({ queryKey: ["unread"] }); };
  const review = useMutation({ mutationFn: (status: string) => claimService.review(claim.id, status, note), onSuccess: done });
  const respond = useMutation({ mutationFn: () => claimService.respond(claim.id, note), onSuccess: done });
  const handover = useMutation({ mutationFn: () => claimService.handover(claim.id), onSuccess: done });
  const receipt = useMutation({ mutationFn: () => claimService.confirmReceipt(claim.id), onSuccess: done });
  const dispute = useMutation({ mutationFn: () => claimService.dispute(claim.id, issue), onSuccess: done });
  const err = (review.error ?? respond.error ?? handover.error ?? receipt.error ?? dispute.error) as Error | null;
  const closed = claim.status === "rejected" || claim.status === "completed";
  return (
    <Card className="p-5 shadow-soft sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold text-foreground">{claim.itemTitle}</h2><p className="text-xs text-muted">Submitted {formatDate(claim.created)}{claim.claimant ? ` by ${claim.claimant}` : ""}</p></div>
        <ClaimBadge status={claim.status} />
      </div>
      <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_16rem]">
        <div>
          <p className="text-sm text-slate-700">{claim.message}</p>
          {claim.details && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><span className="flex items-center gap-1.5 font-semibold"><Lock className="h-4 w-4" />Private verification details</span><span className="whitespace-pre-line">{claim.details}</span></p>}
          {claim.note && <p className="mt-3 flex items-start gap-2 text-sm font-medium text-slate-800"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-brand" />Reviewer note: {claim.note}</p>}
          {claim.disputed && <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Dispute raised: {claim.disputeNote}. An administrator will review it.</p>}
        </div>
        <div className="rounded-xl border border-border p-4"><p className="mb-3 text-xs font-bold uppercase tracking-wide text-muted">Timeline</p><Timeline claim={claim} /></div>
      </div>

      {reviewer && claim.canReview && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <Textarea className="min-h-16" placeholder="Optional note to the claimant" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Reviewer note" />
          <div className="flex flex-wrap gap-2">
            {REVIEW.filter((a) => NEXT[claim.status]?.includes(a.status)).map((a) => (
              <Button key={a.status} size="sm" variant={a.status === "rejected" ? "danger" : a.status === "approved" ? "accent" : "outline"} disabled={review.isPending} onClick={() => review.mutate(a.status)}>{a.label}</Button>
            ))}
          </div>
        </div>
      )}
      {claim.canMarkHandover && (
        <div className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">
          <p className="font-semibold">Approved. Arrange a handover.</p>
          <p className="mt-1">Meet in a public campus place such as the library or security office. After you give the item back, mark it as handed over. The claimant must then confirm receipt.</p>
          <ConfirmDialog trigger={<Button size="sm" variant="accent" className="mt-3"><PackageCheck className="h-4 w-4" />Mark as handed over</Button>} title="Mark as handed over?" description="Only do this after the item is in the claimant's hands. The claimant will be asked to confirm." confirmLabel="Yes, handed over" onConfirm={() => handover.mutate()} />
        </div>
      )}
      {claim.canConfirmReceipt && (
        <div className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-900">
          <p className="font-semibold">The finder says the item was handed over.</p>
          <p className="mt-1">Confirm only if you really have it. This closes both reports.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ConfirmDialog trigger={<Button size="sm" variant="accent"><CheckCircle2 className="h-4 w-4" />I received my item</Button>} title="Confirm receipt?" description="This completes the claim and resolves both reports. It cannot be undone." confirmLabel="Confirm" onConfirm={() => receipt.mutate()} />
          </div>
        </div>
      )}
      {claim.canDispute && (
        <div className="mt-3 space-y-2">
          <Textarea className="min-h-14" placeholder="Something wrong with the handover? Describe it for an administrator" value={issue} onChange={(e) => setIssue(e.target.value)} aria-label="Dispute reason" />
          <Button size="sm" variant="outline" disabled={issue.trim().length < 5 || dispute.isPending} onClick={() => dispute.mutate()}><AlertTriangle className="h-4 w-4" />Report a problem</Button>
        </div>
      )}
      {!reviewer && claim.status === "more_info" && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <Textarea className="min-h-16" placeholder="Add the requested details" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Your reply" />
          <Button size="sm" disabled={note.trim().length < 3 || respond.isPending} onClick={() => respond.mutate()}>Send details</Button>
        </div>
      )}
      <div className="mt-4 border-t border-border pt-3">
        <button type="button" className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-indigo-brand" onClick={() => setChat(!chat)} aria-expanded={chat}>
          <MessageSquare className="h-4 w-4" />{chat ? "Hide messages" : closed ? "View messages" : "Messages"}{claim.unreadMessages > 0 && <span className="rounded-full bg-red-600 px-1.5 text-xs text-white">{claim.unreadMessages}</span>}
        </button>
        {chat && <div className="mt-3"><Messages claim={claim} /></div>}
      </div>
      {err && <p role="alert" className="mt-3 text-sm font-medium text-red-600">{err.message}</p>}
    </Card>
  );
}

export default function ClaimsPage() {
  const [tab, setTab] = useState<"mine" | "received">("mine");
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["claims", tab], queryFn: () => (tab === "mine" ? claimService.mine() : claimService.received()) });
  return (
    <>
      <PageHeader title="Claims" description="Track your claims, review claims on items you found and complete the handover." />
      <div className="mb-5"><Notice>Private verification details are visible only to the claimant, the finder and administrators. An AI match never proves ownership. A claim completes only after the finder hands the item over and the claimant confirms receipt.</Notice></div>
      <div className="mb-4"><Tabs value={tab} onChange={setTab} options={[{ value: "mine", label: "My claims" }, { value: "received", label: "Claims on my found items" }]} /></div>
      {isLoading ? <ListSkeleton count={2} className="grid gap-4" /> : isError ? <ErrorState error={error} onRetry={() => refetch()} /> : data!.items.length === 0 ? (
        <EmptyState title="No claims" text={tab === "mine" ? "Open a suggested match and submit a claim if an item is yours." : "Claims on your found items will appear here."} />
      ) : (
        <Stagger className="grid gap-4">{data!.items.map((c) => <StaggerItem key={c.id}><ClaimCard claim={c} reviewer={tab === "received"} /></StaggerItem>)}</Stagger>
      )}
    </>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from "lucide-react";
import { applyColors, contrast, DEFAULT_BRAND } from "@/components/brand";
import { ErrorState, FormField, Notice, PageHeader } from "@/components/shared";
import { Badge, Button, Card, ConfirmDialog, Input, Select, Switch, Tabs, Textarea } from "@/components/ui";
import { brandingService } from "@/lib/api";
import { BRAND_COLOR_KEYS, BRAND_ICONS, type BrandColorKey, type BrandLink, type Branding } from "@/lib/types";

type Group = keyof Branding["links"];
const GROUPS: { value: Group; label: string; hint: string }[] = [
  { value: "public", label: "Top navigation", hint: "Links in the navigation bar of public pages." },
  { value: "user", label: "User sidebar", hint: "Links in the sidebar of the user workspace." },
  { value: "admin", label: "Admin sidebar", hint: "Links in the sidebar of the admin panel. Overview and Branding are always kept so you cannot lock yourself out." },
];
const COLOR_LABELS: Record<BrandColorKey, [string, string]> = {
  primary: ["Primary", "Buttons, links, focus ring"], accent: ["Accent", "Badges, highlights, switches"], sidebar: ["Sidebar and dark buttons", "Sidebar, hero and primary button background"], footer: ["Footer", "Footer background"],
  background: ["Page background", "Behind all pages"], text: ["Text", "Headings and body text"], card: ["Cards", "Cards, forms and dialogs"], border: ["Borders", "Lines and outlines"], muted: ["Muted text", "Descriptions and hints"],
};
const PRESETS: { name: string; colors: Branding["colors"] }[] = [
  { name: "Default", colors: DEFAULT_BRAND.colors },
  { name: "Ocean", colors: { ...DEFAULT_BRAND.colors, primary: "#0369a1", accent: "#0891b2", sidebar: "#0c2d48", footer: "#07192b" } },
  { name: "Forest", colors: { ...DEFAULT_BRAND.colors, primary: "#15803d", accent: "#b45309", sidebar: "#10301f", footer: "#0a2014" } },
  { name: "Crimson", colors: { ...DEFAULT_BRAND.colors, primary: "#b91c1c", accent: "#be185d", sidebar: "#3b0d12", footer: "#27080b" } },
  { name: "Graphite", colors: { ...DEFAULT_BRAND.colors, primary: "#334155", accent: "#0f766e", sidebar: "#1e293b", footer: "#0f172a" } },
];
const HEX = /^#[0-9a-fA-F]{6}$/;
const validHref = (v: string) => ((v.startsWith("/") && !v.startsWith("//")) || v.startsWith("https://")) && !/\s/.test(v);
const REQUIRED = ["/admin", "/admin/branding"];

function validate(b: Branding): string[] {
  const e: string[] = [];
  if (b.name.trim().length < 2 || b.name.trim().length > 40) e.push("Platform name must be 2 to 40 characters.");
  BRAND_COLOR_KEYS.forEach((k) => { if (!HEX.test(b.colors[k])) e.push(`${COLOR_LABELS[k][0]} must be a color like #4f46e5.`); });
  (Object.keys(b.links) as Group[]).forEach((g) => b.links[g].forEach((l, i) => {
    if (!l.label.trim() || l.label.length > 30) e.push(`${GROUPS.find((x) => x.value === g)!.label}, link ${i + 1}: label must be 1 to 30 characters.`);
    if (!validHref(l.href.trim())) e.push(`${GROUPS.find((x) => x.value === g)!.label}, link ${i + 1}: address must start with / or https://.`);
  }));
  return e;
}

function ColorRow({ k, value, onChange, bg }: { k: BrandColorKey; value: string; onChange: (v: string) => void; bg?: string }) {
  const ok = HEX.test(value);
  const ratio = ok && bg && HEX.test(bg) ? contrast(value, bg) : null;
  return (
    <div className="flex items-center gap-3">
      <input type="color" aria-label={`${COLOR_LABELS[k][0]} picker`} value={ok ? value : "#000000"} onChange={(e) => onChange(e.target.value)} className="h-10 w-12 shrink-0 cursor-pointer rounded-lg border border-border bg-card p-1" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{COLOR_LABELS[k][0]}</p>
        <p className="truncate text-xs text-muted">{COLOR_LABELS[k][1]}</p>
      </div>
      {ratio !== null && ratio < 4.5 && <Badge tone="amber">Low contrast {ratio.toFixed(1)}:1</Badge>}
      <Input value={value} onChange={(e) => onChange(e.target.value.trim())} aria-label={`${COLOR_LABELS[k][0]} hex value`} aria-invalid={!ok} className="w-28 font-mono" maxLength={7} />
    </div>
  );
}

function ImageSlot({ field, label, hint, value, onDone }: { field: "logo" | "favicon"; label: string; hint: string; value?: string | null; onDone: (b: Branding) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const up = useMutation({ mutationFn: (f: File) => brandingService.upload(field, f), onSuccess: (b) => { onDone(b); } });
  const rm = useMutation({ mutationFn: () => brandingService.remove(field), onSuccess: (b) => { onDone(b); } });
  return (
    <div className="flex items-center gap-4 rounded-xl border border-border p-4">
      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-border">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {value ? <img src={value} alt={`${label} preview`} className="max-h-14 max-w-14 object-contain" /> : <span className="text-xs text-muted">Default</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-foreground">{label}</p>
        <p className="text-xs text-muted">{hint}</p>
        {(up.isError || rm.isError) && <p role="alert" className="mt-1 text-xs text-red-600">{((up.error ?? rm.error) as Error).message}</p>}
        <div className="mt-2 flex gap-2">
          <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp,image/x-icon" className="sr-only" aria-label={`Upload ${label}`} onChange={(e) => { const f = e.target.files?.[0]; if (f) up.mutate(f); e.target.value = ""; }} />
          <Button size="sm" variant="outline" type="button" disabled={up.isPending} onClick={() => ref.current?.click()}>{up.isPending ? "Uploading..." : value ? "Replace" : "Upload"}</Button>
          {value && <Button size="sm" variant="ghost" type="button" disabled={rm.isPending} onClick={() => rm.mutate()}>Remove</Button>}
        </div>
      </div>
    </div>
  );
}

export default function AdminBranding() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["branding"], queryFn: brandingService.get });
  const [edit, setDraft] = useState<Branding | null>(null);
  const draft = edit ?? q.data ?? null;
  const [group, setGroup] = useState<Group>("public");
  const [saved, setSaved] = useState(false);
  // Live preview: the whole interface follows the draft colors while editing. The saved colors return when leaving the page.
  useEffect(() => { if (draft && BRAND_COLOR_KEYS.every((k) => HEX.test(draft.colors[k]))) applyColors(draft.colors); }, [draft]);
  useEffect(() => () => { const s = qc.getQueryData<Branding>(["branding"]); if (s) applyColors(s.colors); }, [qc]);
  const errors = useMemo(() => (draft ? validate(draft) : []), [draft]);
  const dirty = !!edit && !!q.data && JSON.stringify(edit) !== JSON.stringify(q.data);
  const done = (b: Branding) => { qc.setQueryData(["branding"], b); setDraft(null); setSaved(true); };
  const save = useMutation({ mutationFn: () => brandingService.save({ ...draft!, name: draft!.name.trim(), links: { public: clean(draft!.links.public), user: clean(draft!.links.user), admin: clean(draft!.links.admin) } }), onSuccess: done });
  const reset = useMutation({ mutationFn: brandingService.reset, onSuccess: done });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!draft) return <p className="text-sm text-muted">Loading branding...</p>;
  const set = (patch: Partial<Branding>) => { setSaved(false); setDraft({ ...draft, ...patch }); };
  const setColor = (k: BrandColorKey, v: string) => set({ colors: { ...draft.colors, [k]: v } });
  const links = draft.links[group];
  const setLinks = (next: BrandLink[]) => set({ links: { ...draft.links, [group]: next } });
  const patchLink = (i: number, p: Partial<BrandLink>) => setLinks(links.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const move = (i: number, d: number) => { const n = [...links]; [n[i], n[i + d]] = [n[i + d], n[i]]; setLinks(n); };
  const locked = (l: BrandLink) => group === "admin" && REQUIRED.includes(l.href);
  const max = group === "public" ? 10 : 14;

  return (
    <>
      <PageHeader title="Branding" description="Change the platform name, every color and the navigation links. Colors preview live; nothing changes for other users until you save."
        actions={<ConfirmDialog trigger={<Button variant="outline"><RotateCcw className="h-4 w-4" /> Reset to defaults</Button>} title="Reset branding?" description="The name, colors and links go back to the original Findly AI defaults for everyone." confirmLabel="Reset" onConfirm={() => reset.mutate()} />} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-foreground">Logo and favicon</h2>
          <p className="text-sm text-muted">Images are checked, stripped of metadata and resized on the server. They apply immediately for everyone and are separate from the Save button below.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <ImageSlot field="logo" label="Logo" hint="PNG, JPEG or WebP, shown at 36 px. Max 2 MB." value={q.data?.logo} onDone={(b) => qc.setQueryData(["branding"], b)} />
            <ImageSlot field="favicon" label="Favicon" hint="Square image for the browser tab. Max 2 MB." value={q.data?.favicon} onDone={(b) => qc.setQueryData(["branding"], b)} />
          </div>
        </Card>
        <Card className="space-y-4 p-6">
          <h2 className="text-lg font-bold text-foreground">Platform name and text</h2>
          <FormField label="Platform name" error={draft.name.trim().length < 2 ? "At least 2 characters" : undefined}>
            <Input value={draft.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} />
          </FormField>
          <FormField label="Footer description"><Textarea rows={3} maxLength={200} value={draft.tagline} onChange={(e) => set({ tagline: e.target.value })} /></FormField>
          <FormField label="Footer bottom line"><Input maxLength={160} value={draft.footer_text} onChange={(e) => set({ footer_text: e.target.value })} /></FormField>
          <div className="flex items-center gap-3 rounded-xl border border-border p-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-brand to-teal-brand text-sm font-bold text-white">{draft.name.trim().slice(0, 1).toUpperCase() || "?"}</span>
            <div><p className="font-bold text-foreground">{draft.name || "Name"}</p><p className="text-xs text-muted">Preview of the logo text</p></div>
            <Button size="sm" className="ml-auto" type="button">Button</Button>
          </div>
        </Card>
        <Card className="space-y-3 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-foreground">Colors</h2>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => <button key={p.name} type="button" onClick={() => { setSaved(false); setDraft({ ...draft, colors: { ...p.colors } }); }} className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-slate-50"><span className="h-3 w-3 rounded-full" style={{ background: p.colors.primary }} />{p.name}</button>)}
            </div>
          </div>
          {BRAND_COLOR_KEYS.map((k) => <ColorRow key={k} k={k} value={draft.colors[k]} onChange={(v) => setColor(k, v)} bg={k === "primary" || k === "accent" ? draft.colors.card : k === "text" || k === "muted" ? draft.colors.background : undefined} />)}
          {contrast("#ffffff", HEX.test(draft.colors.sidebar) ? draft.colors.sidebar : "#000000") < 4.5 && <Notice tone="warn">White text on the sidebar color is hard to read. Choose a darker sidebar color.</Notice>}
        </Card>
      </div>
      <Card className="mt-6 space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold text-foreground">Navigation links</h2><p className="text-sm text-muted">{GROUPS.find((g) => g.value === group)!.hint}</p></div>
          <Tabs value={group} onChange={setGroup} options={GROUPS.map((g) => ({ value: g.value, label: g.label }))} />
        </div>
        <ul className="space-y-3">
          {links.map((l, i) => (
            <li key={i} className="grid gap-2 rounded-xl border border-border p-3 md:grid-cols-[1fr_1.4fr_9rem_auto]">
              <Input value={l.label} maxLength={30} aria-label={`Link ${i + 1} label`} placeholder="Label" onChange={(e) => patchLink(i, { label: e.target.value })} />
              <Input value={l.href} aria-label={`Link ${i + 1} address`} placeholder="/page or https://..." disabled={locked(l)} onChange={(e) => patchLink(i, { href: e.target.value })} />
              <Select value={l.icon} aria-label={`Link ${i + 1} icon`} onChange={(e) => patchLink(i, { icon: e.target.value as BrandLink["icon"] })} className={group === "public" ? "hidden md:block md:opacity-40" : ""} disabled={group === "public"}>
                {BRAND_ICONS.map((ic) => <option key={ic} value={ic}>{ic}</option>)}
              </Select>
              <div className="flex items-center gap-1">
                <Switch checked={l.visible} onChange={(v) => patchLink(i, { visible: v })} label={`Show link ${i + 1}`} />
                <Button type="button" variant="ghost" size="sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="sm" aria-label="Move down" disabled={i === links.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" variant="ghost" size="sm" aria-label="Delete link" disabled={locked(l)} onClick={() => setLinks(links.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
              </div>
              {locked(l) && <p className="text-xs text-muted md:col-span-4">This link is required and cannot be hidden, removed or changed.</p>}
            </li>
          ))}
        </ul>
        <Button type="button" variant="outline" disabled={links.length >= max} onClick={() => setLinks([...links, { label: "New link", href: "/", icon: "link", visible: true }])}><Plus className="h-4 w-4" /> Add link</Button>
        <p className="text-xs text-muted">Use a page on this site (for example /help) or a secure https:// address, which opens in a new tab. Up to {max} links.</p>
      </Card>
      <div className="sticky bottom-0 z-20 mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur">
        <Button type="button" disabled={!dirty || errors.length > 0 || save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Saving..." : "Save branding"}</Button>
        <Button type="button" variant="outline" disabled={!dirty} onClick={() => { setDraft(null); setSaved(false); }}>Discard changes</Button>
        <div role="status" className="text-sm">
          {saved && !dirty && <span className="font-semibold text-teal-brand">Saved. The change is live for all users.</span>}
          {dirty && errors.length === 0 && <span className="text-muted">You have unsaved changes (previewed on this page only).</span>}
          {errors.length > 0 && <span role="alert" className="text-red-600">{errors[0]}{errors.length > 1 ? ` (+${errors.length - 1} more)` : ""}</span>}
          {(save.isError || reset.isError) && <span role="alert" className="text-red-600">{((save.error ?? reset.error) as Error).message}</span>}
        </div>
      </div>
    </>
  );
}

function clean(list: BrandLink[]): BrandLink[] { return list.map((l) => ({ ...l, label: l.label.trim(), href: l.href.trim() })); }

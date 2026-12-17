"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, ConfirmDialog, Input } from "@/components/ui";
import { ErrorState, Notice, PageHeader } from "@/components/shared";
import { adminService } from "@/lib/api";

export default function AdminSettings() {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const cats = useQuery({ queryKey: ["admin", "categories"], queryFn: adminService.categories });
  const cfg = useQuery({ queryKey: ["admin", "settings"], queryFn: adminService.settings });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["admin", "categories"] }); qc.invalidateQueries({ queryKey: ["categories"] }); };
  const add = useMutation({ mutationFn: () => adminService.addCategory(name.trim()), onSuccess: () => { setName(""); refresh(); } });
  const toggle = useMutation({ mutationFn: adminService.toggleCategory, onSuccess: refresh });
  if (cats.isError) return <ErrorState error={cats.error} onRetry={() => cats.refetch()} />;
  const c = cfg.data;
  const rows: [string, string][] = c ? [
    ["Review new reports before publishing", c.require_report_review ? "On" : "Off"], ["AI matching", c.ai_enabled ? "Enabled" : "Disabled"], ["Image model", c.clip_model], ["Text model", c.text_model],
    ["Weights (image / text / attributes / context)", `${c.weights.image} / ${c.weights.text} / ${c.weights.attributes} / ${c.weights.context}`],
    ["Thresholds (strong / potential / store)", `${c.thresholds.strong} / ${c.thresholds.potential} / ${c.thresholds.store}`], ["Image storage", c.storage_provider],
    ["Email provider", c.email_configured ? "Configured" : "Not configured"], ["Upload limits", `${c.max_images_per_report} images, ${c.max_image_mb} MB each`],
  ] : [];
  return (
    <>
      <PageHeader title="Platform settings" description="Report categories and the active configuration." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-foreground">Report categories</h2>
          <ul className="mb-4 flex flex-wrap gap-2">
            {(cats.data ?? []).map((cat) => (
              <li key={cat.id}>
                <ConfirmDialog trigger={<button className="cursor-pointer"><Badge tone={cat.is_active ? "indigo" : "slate"} className="py-1">{cat.name}{cat.is_active ? "" : " (hidden)"}</Badge></button>} title={cat.is_active ? `Hide "${cat.name}"?` : `Show "${cat.name}"?`} description="Hidden categories cannot be chosen for new reports. Existing reports are not changed." confirmLabel={cat.is_active ? "Hide" : "Show"} onConfirm={() => toggle.mutate(cat.id)} />
              </li>
            ))}
          </ul>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) add.mutate(); }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category" />
            <Button type="submit" disabled={add.isPending || name.trim().length < 2}>Add</Button>
          </form>
          {add.isError && <p role="alert" className="mt-2 text-sm text-red-600">{(add.error as Error).message}</p>}
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-foreground">Active configuration (read only)</h2>
          <dl className="space-y-2 text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-muted">{k}</dt><dd className="text-right font-medium text-slate-900">{v}</dd></div>)}</dl>
          <div className="mt-4"><Notice>These values come from server environment variables. Change them in the backend .env file and restart.</Notice></div>
        </Card>
      </div>
    </>
  );
}

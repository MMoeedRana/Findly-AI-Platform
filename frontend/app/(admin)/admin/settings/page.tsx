"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Badge, Button, Card, Input, Switch } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { categories } from "@/lib/data";

export default function AdminSettings() {
  const [cats, setCats] = useState(categories);
  const [name, setName] = useState("");
  const [moderate, setModerate] = useState(true);
  const [hideLocation, setHideLocation] = useState(true);
  return (
    <>
      <PageHeader title="Platform settings" description="Categories and moderation configuration." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-navy-900">Report categories</h2>
          <div className="mb-4 flex flex-wrap gap-2">{cats.map((c) => <Badge key={c} tone="indigo" className="gap-1.5 py-1">{c}<button aria-label={`Remove ${c}`} className="cursor-pointer" onClick={() => setCats(cats.filter((x) => x !== c))}><X className="h-3 w-3" /></button></Badge>)}</div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const v = name.trim(); if (v && !cats.includes(v)) setCats([...cats, v]); setName(""); }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" aria-label="New category" />
            <Button type="submit">Add</Button>
          </form>
          <p className="mt-3 text-xs text-muted">Changes apply on this page only until Phase 2.</p>
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-navy-900">Moderation</h2>
          <ul className="divide-y divide-border">
            <li className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-semibold">Review new reports before publishing</p><p className="text-xs text-muted">New reports start as pending review.</p></div><Switch label="Review new reports" checked={moderate} onChange={setModerate} /></li>
            <li className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-semibold">Hide exact coordinates publicly</p><p className="text-xs text-muted">Show approximate locations only.</p></div><Switch label="Hide exact coordinates" checked={hideLocation} onChange={setHideLocation} /></li>
          </ul>
        </Card>
      </div>
    </>
  );
}

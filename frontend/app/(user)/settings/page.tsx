"use client";

import { useState } from "react";
import { Button, Card, ConfirmDialog, Switch } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { PasswordForm } from "@/components/forms";

const prefs = [
  { key: "match", label: "Possible match alerts", text: "Notify me when a similar report is found." },
  { key: "claim", label: "Claim updates", text: "Notify me when a claim status changes." },
  { key: "email", label: "Email notifications", text: "Requires an email provider (configured in Phase 2)." },
  { key: "hideName", label: "Hide my name on public reports", text: "Show only a generic reporter label." },
  { key: "contact", label: "Allow admins to contact me", text: "Used only for claim verification." },
];

export default function SettingsPage() {
  const [state, setState] = useState<Record<string, boolean>>({ match: true, claim: true, email: false, hideName: true, contact: true });
  return (
    <>
      <PageHeader title="Settings" description="Password, notification and privacy preferences." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6"><h2 className="mb-4 text-lg font-bold text-navy-900">Change password</h2><PasswordForm /></Card>
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-navy-900">Notification and privacy preferences</h2>
          <ul className="divide-y divide-border">
            {prefs.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-4 py-3">
                <div><p className="text-sm font-semibold text-slate-900">{p.label}</p><p className="text-xs text-muted">{p.text}</p></div>
                <Switch label={p.label} checked={state[p.key]} onChange={(v) => setState({ ...state, [p.key]: v })} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Preferences are stored on this page only until Phase 2.</p>
        </Card>
        <Card className="p-6 lg:col-span-2">
          <h2 className="text-lg font-bold text-navy-900">Account settings</h2>
          <p className="mt-1 text-sm text-muted">Deleting your account removes your profile. Historical claim records are kept for audit purposes.</p>
          <ConfirmDialog trigger={<Button variant="danger" className="mt-4">Delete account</Button>} title="Delete account?" description="Account deletion is not available in Phase 1. This dialog shows the planned confirmation step." confirmLabel="Understood" danger onConfirm={() => undefined} />
        </Card>
      </div>
    </>
  );
}

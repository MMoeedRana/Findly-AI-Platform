"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, Skeleton, Switch } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { PasswordForm } from "@/components/forms";
import { useMe } from "@/components/auth";
import { authService } from "@/lib/api";

const prefs = [
  { key: "match", label: "Possible match alerts", text: "In-app notification when a similar report is found." },
  { key: "saved", label: "Saved search alerts", text: "In-app notification when a new report matches one of your saved searches." },
  { key: "claim", label: "Claim updates", text: "In-app notification when a claim status changes." },
  { key: "email", label: "Email notifications", text: "Saved, but email is sent only when the server has an email provider configured." },
  { key: "hideName", label: "Hide my name on public reports", text: "Preference saved for future public views." },
];

export default function SettingsPage() {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const save = useMutation({ mutationFn: (p: Record<string, boolean>) => authService.updateProfile({ preferences: p }), onSuccess: (u) => qc.setQueryData(["me"], u) });
  if (!me) return <Skeleton className="h-64 w-full" />;
  return (
    <>
      <PageHeader title="Settings" description="Password, notification and privacy preferences." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6"><h2 className="mb-4 text-lg font-bold text-foreground">Change password</h2><PasswordForm /></Card>
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-foreground">Preferences</h2>
          <ul className="divide-y divide-border">
            {prefs.map((p) => (
              <li key={p.key} className="flex items-center justify-between gap-4 py-3">
                <div><p className="text-sm font-semibold text-slate-900">{p.label}</p><p className="text-xs text-muted">{p.text}</p></div>
                <Switch label={p.label} checked={me.preferences[p.key] ?? p.key !== "email"} onChange={(v) => save.mutate({ [p.key]: v })} />
              </li>
            ))}
          </ul>
          {save.isError && <p role="alert" className="mt-3 text-sm text-red-600">{(save.error as Error).message}</p>}
        </Card>
      </div>
    </>
  );
}

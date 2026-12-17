"use client";

import { Badge, Card, Skeleton } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { ProfileForm } from "@/components/forms";
import { useMe } from "@/components/auth";
import { formatDate } from "@/lib/utils";

export default function ProfilePage() {
  const { data: me } = useMe();
  if (!me) return <Skeleton className="h-64 w-full" />;
  const initials = me.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <>
      <PageHeader title="Profile" description="Manage your personal information." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="flex flex-col items-center p-6 text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-indigo-100 text-3xl font-bold text-indigo-brand">{initials}</div>
          <p className="mt-3 font-semibold text-slate-900">{me.name}</p>
          <p className="text-sm text-muted">{me.email}</p>
          <p className="mt-3 text-xs text-muted">Profile photos are not supported yet.</p>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6"><h2 className="mb-4 text-lg font-bold text-foreground">Personal information</h2><ProfileForm me={me} /></Card>
          <Card className="p-6">
            <h2 className="mb-3 text-lg font-bold text-foreground">Account information</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-muted">Role</dt><dd className="font-medium capitalize">{me.role}</dd></div>
              <div><dt className="text-muted">Status</dt><dd><Badge tone="green">Active</Badge></dd></div>
              <div><dt className="text-muted">Member since</dt><dd className="font-medium">{formatDate(me.joined)}</dd></div>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}

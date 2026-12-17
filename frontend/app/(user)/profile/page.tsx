import type { Metadata } from "next";
import { Camera } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { ProfileForm } from "@/components/forms";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="Profile" description="Manage your personal information and contact preferences." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="flex flex-col items-center p-6 text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-indigo-100 text-3xl font-bold text-indigo-brand">SU</div>
          <p className="mt-3 font-semibold text-slate-900">Sample User</p>
          <p className="text-sm text-muted">user1@example.com</p>
          <Button variant="outline" size="sm" className="mt-4" disabled><Camera className="h-4 w-4" />Change photo (Phase 2)</Button>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-6"><h2 className="mb-4 text-lg font-bold text-navy-900">Personal information</h2><ProfileForm /></Card>
          <Card className="p-6">
            <h2 className="mb-3 text-lg font-bold text-navy-900">Account information</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-muted">Role</dt><dd className="font-medium">User</dd></div>
              <div><dt className="text-muted">Status</dt><dd><Badge tone="green">Active</Badge></dd></div>
              <div><dt className="text-muted">Member since</dt><dd className="font-medium">Sep 2026</dd></div>
            </dl>
          </Card>
        </div>
      </div>
    </>
  );
}

"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, ConfirmDialog, EmptyState } from "@/components/ui";
import { DataTable, FilterBar, FilterSelect, PageHeader, PreviewBadge, SearchBar } from "@/components/shared";
import { userService } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { UserStatus } from "@/lib/types";

export default function AdminUsers() {
  const { data, isLoading } = useQuery({ queryKey: ["users"], queryFn: userService.list });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [override, setOverride] = useState<Record<string, UserStatus>>({});
  const rows = (data ?? [])
    .map((u) => ({ ...u, status: override[u.id] ?? u.status }))
    .filter((u) => !status || u.status === status)
    .filter((u) => !q || `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title="Manage users" description="Search users and control account status." actions={<PreviewBadge />} />
      <FilterBar>
        <SearchBar value={q} onChange={setQ} placeholder="Search name or email" />
        <FilterSelect value={status} onChange={setStatus} label="All statuses" options={[{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]} />
      </FilterBar>
      {!isLoading && rows.length === 0 ? <EmptyState title="No users found" text="Try a different search." /> : (
        <DataTable
          loading={isLoading}
          rows={rows}
          columns={[
            { header: "User", cell: (u) => <div><p className="font-semibold text-slate-900">{u.name}</p><p className="text-xs text-muted">{u.email}</p></div> },
            { header: "Role", cell: (u) => <Badge tone={u.role === "admin" ? "indigo" : "slate"}>{u.role === "admin" ? "Admin" : "User"}</Badge> },
            { header: "Reports", cell: (u) => u.reports },
            { header: "Joined", cell: (u) => formatDate(u.joined) },
            { header: "Status", cell: (u) => <Badge tone={u.status === "active" ? "green" : "red"}>{u.status === "active" ? "Active" : "Suspended"}</Badge> },
            { header: "Actions", className: "text-right", cell: (u) => u.role === "admin" ? <span className="text-xs text-muted">Protected</span> : (
              <ConfirmDialog
                trigger={<Button variant="outline" size="sm">{u.status === "active" ? "Suspend" : "Reactivate"}</Button>}
                title={u.status === "active" ? "Suspend this user?" : "Reactivate this user?"}
                description="Preview action: the status changes on this page only. The backend enforces it in Phase 2."
                confirmLabel={u.status === "active" ? "Suspend" : "Reactivate"}
                danger={u.status === "active"}
                onConfirm={() => setOverride({ ...override, [u.id]: u.status === "active" ? "suspended" : "active" })}
              />
            ) },
          ]}
        />
      )}
    </>
  );
}

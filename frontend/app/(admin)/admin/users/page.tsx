"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, ConfirmDialog, EmptyState, Pagination } from "@/components/ui";
import { DataTable, ErrorState, FilterBar, FilterSelect, PageHeader, SearchBar } from "@/components/shared";
import { adminService } from "@/lib/api";
import { formatDate } from "@/lib/utils";

export default function AdminUsers() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["admin", "users", q, status, page], queryFn: () => adminService.users({ q, status, page }) });
  const toggle = useMutation({ mutationFn: ({ id, action }: { id: string; action: "suspend" | "reactivate" }) => adminService.setUserStatus(id, action), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin", "users"] }) });
  const go = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setPage(1); };
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  return (
    <>
      <PageHeader title="Manage users" description="Search users and control account status." />
      <FilterBar>
        <SearchBar value={q} onChange={go(setQ)} placeholder="Search name or email" />
        <FilterSelect value={status} onChange={go(setStatus)} label="All statuses" options={[{ value: "active", label: "Active" }, { value: "suspended", label: "Suspended" }]} />
      </FilterBar>
      {toggle.isError && <p role="alert" className="mb-3 text-sm font-medium text-red-600">{(toggle.error as Error).message}</p>}
      {!isLoading && data!.items.length === 0 ? <EmptyState title="No users found" text="Try a different search." /> : (
        <>
          <DataTable
            loading={isLoading}
            rows={data?.items ?? []}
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
                  description={u.status === "active" ? "The user will be signed out of every action and cannot log in." : "The user will be able to log in again."}
                  confirmLabel={u.status === "active" ? "Suspend" : "Reactivate"}
                  danger={u.status === "active"}
                  onConfirm={() => toggle.mutate({ id: u.id, action: u.status === "active" ? "suspend" : "reactivate" })}
                />
              ) },
            ]}
          />
          {data && <Pagination page={data.page} pages={data.pages} onChange={setPage} />}
        </>
      )}
    </>
  );
}

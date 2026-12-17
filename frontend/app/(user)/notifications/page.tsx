"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, EmptyState, Pagination, Tabs } from "@/components/ui";
import { ErrorState, ListSkeleton, NotificationList, PageHeader } from "@/components/shared";
import { notificationService } from "@/lib/api";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["notifications", page, filter], queryFn: () => notificationService.list(page, filter === "unread") });
  const refresh = () => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["unread"] }); };
  const readOne = useMutation({ mutationFn: notificationService.read, onSuccess: refresh });
  const readAll = useMutation({ mutationFn: notificationService.readAll, onSuccess: refresh });
  return (
    <>
      <PageHeader title="Notifications" description="Match alerts, claim updates and report status changes (shown in the app only)." actions={<Button variant="outline" disabled={readAll.isPending} onClick={() => readAll.mutate()}>Mark all as read</Button>} />
      <div className="mb-4"><Tabs value={filter} onChange={(v) => { setFilter(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }]} /></div>
      {isLoading ? <ListSkeleton count={3} className="grid gap-3" /> : isError ? <ErrorState error={error} onRetry={() => refetch()} /> : data!.items.length === 0 ? (
        <EmptyState title="You are all caught up" text="New notifications will appear here." />
      ) : (
        <>
          <NotificationList items={data!.items} onRead={(id) => readOne.mutate(id)} />
          <Pagination page={data!.page} pages={data!.pages} onChange={setPage} />
        </>
      )}
    </>
  );
}

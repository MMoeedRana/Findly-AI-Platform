"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, Tabs } from "@/components/ui";
import { ListSkeleton, NotificationList, PageHeader, PreviewBadge } from "@/components/shared";
import { notificationService } from "@/lib/api";
import type { AppNotification } from "@/lib/types";

export default function NotificationsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["notifications"], queryFn: notificationService.list });
  const [readIds, setReadIds] = useState<string[]>([]);
  const [allRead, setAllRead] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const items: AppNotification[] = (data ?? []).map((n) => ({ ...n, read: n.read || allRead || readIds.includes(n.id) }));

  const shown = filter === "unread" ? items.filter((n) => !n.read) : items;
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Match alerts, claim updates and report status changes."
        actions={<><PreviewBadge /><Button variant="outline" onClick={() => setAllRead(true)}>Mark all as read</Button></>}
      />
      <div className="mb-4"><Tabs value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "unread", label: `Unread (${items.filter((n) => !n.read).length})` }]} /></div>
      {isLoading ? <ListSkeleton count={3} className="grid gap-3" /> : shown.length === 0 ? (
        <EmptyState title="You are all caught up" text="New notifications will appear here." />
      ) : (
        <NotificationList items={shown} onRead={(id) => setReadIds([...readIds, id])} />
      )}
    </>
  );
}

"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui";
import { ApiError, authService } from "@/lib/api";

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: authService.me, retry: false, staleTime: 60_000 });
}

/** Redirects anonymous visitors to the login page and non-admins away from /admin. The backend enforces the same rules. */
export function AuthGuard({ admin, children }: { admin?: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data, error, isLoading } = useMe();
  const unauthenticated = error instanceof ApiError && error.status === 401;
  const forbidden = !!data && admin && data.role !== "admin";

  useEffect(() => {
    if (unauthenticated) router.replace(`/login?next=${encodeURIComponent(path)}`);
    else if (forbidden) router.replace("/dashboard");
  }, [unauthenticated, forbidden, router, path]);

  if (isLoading || unauthenticated || forbidden) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (error) {
    return <p className="p-8 text-center text-sm text-muted">{(error as Error).message}</p>;
  }
  return <>{children}</>;
}

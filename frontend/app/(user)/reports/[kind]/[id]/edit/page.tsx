"use client";

import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui";
import { ErrorState, PageHeader } from "@/components/shared";
import { ReportForm } from "@/components/report-form";
import { reportService } from "@/lib/api";
import type { ReportKind } from "@/lib/types";

export default function EditReportPage({ params }: { params: Promise<{ kind: ReportKind; id: string }> }) {
  const { kind, id } = use(params);
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ["reports", kind, id], queryFn: () => reportService.get(kind, id) });
  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;
  return (
    <>
      <PageHeader title="Edit report" description="Changing the details or photos re-runs matching." />
      <ReportForm kind={kind} report={data!} />
    </>
  );
}

import type { Metadata } from "next";
import { PageHeader } from "@/components/shared";
import { ReportForm } from "@/components/report-form";

export const metadata: Metadata = { title: "Report found item" };

export default function Page() {
  return (
    <>
      <PageHeader title="Report a found item" description="Thank you for helping. Share only what is safe to show publicly." />
      <ReportForm kind="found" />
    </>
  );
}

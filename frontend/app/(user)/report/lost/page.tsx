import type { Metadata } from "next";
import { PageHeader } from "@/components/shared";
import { ReportForm } from "@/components/report-form";

export const metadata: Metadata = { title: "Report lost item" };

export default function Page() {
  return (
    <>
      <PageHeader title="Report a lost item" description="The more detail you give, the easier it is to find a match." />
      <ReportForm kind="lost" />
    </>
  );
}

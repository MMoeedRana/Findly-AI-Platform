import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ResetForm } from "@/components/forms";

export const metadata: Metadata = { title: "Reset password" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-bold text-foreground">Reset password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Choose a new password for your account.</p>
      <Suspense><ResetForm /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">Done? <Link href="/login" className="font-semibold text-indigo-brand hover:underline">Back to log in</Link></p>
    </>
  );
}

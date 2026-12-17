import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RegisterForm } from "@/components/forms";

export const metadata: Metadata = { title: "Create account" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-bold text-foreground">Create account</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Join to report and recover items on campus.</p>
      <Suspense><RegisterForm /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">Already registered? <Link href="/login" className="font-semibold text-indigo-brand hover:underline">Log in</Link></p>
    </>
  );
}

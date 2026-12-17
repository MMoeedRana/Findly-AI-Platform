import type { Metadata } from "next";
import { BrandName } from "@/components/brand";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/forms";

export const metadata: Metadata = { title: "Log in" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-bold text-foreground">Log in</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Welcome back. Enter your details to continue.</p>
      <Suspense><LoginForm /></Suspense>
      <p className="mt-6 text-center text-sm text-muted">New to <BrandName />? <Link href="/register" className="font-semibold text-indigo-brand hover:underline">Create an account</Link></p>
    </>
  );
}

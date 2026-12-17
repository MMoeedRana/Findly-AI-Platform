import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/components/forms";

export const metadata: Metadata = { title: "Forgot password" };

export default function Page() {
  return (
    <>
      <h1 className="text-2xl font-bold text-foreground">Forgot password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Enter your email and we will send a reset link.</p>
      <ForgotForm />
      <p className="mt-6 text-center text-sm text-muted">Remembered it? <Link href="/login" className="font-semibold text-indigo-brand hover:underline">Back to log in</Link></p>
    </>
  );
}

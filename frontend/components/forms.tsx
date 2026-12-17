"use client";

import Link from "next/link";
import { useState } from "react";
import { useForm, type FieldValues, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Button, Input } from "@/components/ui";
import { FormField, Notice } from "@/components/shared";
import { changePasswordSchema, contactSchema, forgotSchema, loginSchema, profileSchema, registerSchema, resetSchema } from "@/lib/schemas";

const PHASE1 = "Phase 1 preview: the form is validated here, but sign-in and storage are connected in Phase 2.";

function useDemoForm(schema: z.ZodType, defaults?: FieldValues) {
  const [done, setDone] = useState(false);
  const form = useForm<FieldValues>({ resolver: zodResolver(schema as never) as unknown as Resolver<FieldValues>, defaultValues: defaults });
  const submit = form.handleSubmit(async () => {
    await new Promise((r) => setTimeout(r, 400));
    setDone(true);
  });
  const errors = form.formState.errors as Record<string, { message?: string } | undefined>;
  return { form, submit, done, errors, busy: form.formState.isSubmitting };
}

function Done({ text }: { text: string }) {
  return <Notice>{text}</Notice>;
}

export function LoginForm() {
  const { form, submit, done, errors, busy } = useDemoForm(loginSchema);
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" placeholder="you@university.edu" {...r("email")} /></FormField>
      <FormField label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...r("password")} /></FormField>
      <div className="text-right text-sm"><Link href="/forgot-password" className="font-semibold text-indigo-brand hover:underline">Forgot password?</Link></div>
      <Button type="submit" className="w-full" size="lg" disabled={busy}>Log in</Button>
      {done && <Done text={PHASE1} />}
    </form>
  );
}

export function RegisterForm() {
  const { form, submit, done, errors, busy } = useDemoForm(registerSchema);
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...r("fullName")} /></FormField>
      <FormField label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...r("email")} /></FormField>
      <FormField label="Password" error={errors.password?.message} hint="At least 8 characters with a letter and a number."><Input type="password" autoComplete="new-password" {...r("password")} /></FormField>
      <FormField label="Confirm password" error={errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" {...r("confirmPassword")} /></FormField>
      <Button type="submit" className="w-full" size="lg" disabled={busy}>Create account</Button>
      {done && <Done text={PHASE1} />}
    </form>
  );
}

export function ForgotForm() {
  const { form, submit, done, errors, busy } = useDemoForm(forgotSchema);
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...r("email")} /></FormField>
      <Button type="submit" className="w-full" size="lg" disabled={busy}>Send reset link</Button>
      {done && <Done text="Phase 1 preview: no email is sent yet. Reset emails need an SMTP provider, configured in Phase 2." />}
    </form>
  );
}

export function ResetForm() {
  const { form, submit, done, errors, busy } = useDemoForm(resetSchema);
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="New password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...r("password")} /></FormField>
      <FormField label="Confirm new password" error={errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" {...r("confirmPassword")} /></FormField>
      <Button type="submit" className="w-full" size="lg" disabled={busy}>Reset password</Button>
      {done && <Done text={PHASE1} />}
    </form>
  );
}

export function ContactForm() {
  const { form, submit, done, errors, busy } = useDemoForm(contactSchema);
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Name" error={errors.name?.message}><Input {...r("name")} /></FormField>
      <FormField label="Email" error={errors.email?.message}><Input type="email" {...r("email")} /></FormField>
      <FormField label="Message" error={errors.message?.message}>
        <textarea className="min-h-28 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm focus:border-indigo-brand focus:outline-none focus:ring-2 focus:ring-indigo-brand/20" {...r("message")} />
      </FormField>
      <Button type="submit" disabled={busy}>Send message</Button>
      {done && <Done text="Phase 1 preview: messages are not delivered yet." />}
    </form>
  );
}

export function ProfileForm() {
  const { form, submit, done, errors, busy } = useDemoForm(profileSchema, { fullName: "Sample User", email: "user1@example.com", phone: "" });
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Full name" error={errors.fullName?.message}><Input {...r("fullName")} /></FormField>
      <FormField label="Email" error={errors.email?.message}><Input type="email" {...r("email")} /></FormField>
      <FormField label="Phone" optional error={errors.phone?.message} hint="Never shown publicly."><Input type="tel" {...r("phone")} /></FormField>
      <Button type="submit" disabled={busy}>Save changes</Button>
      {done && <Done text="Phase 1 preview: changes are validated but not saved." />}
    </form>
  );
}

export function PasswordForm() {
  const { form, submit, done, errors, busy } = useDemoForm(changePasswordSchema);
  const r = form.register;
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Current password" error={errors.current?.message}><Input type="password" autoComplete="current-password" {...r("current")} /></FormField>
      <FormField label="New password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...r("password")} /></FormField>
      <FormField label="Confirm new password" error={errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" {...r("confirmPassword")} /></FormField>
      <Button type="submit" disabled={busy}>Update password</Button>
      {done && <Done text="Phase 1 preview: password is not changed yet." />}
    </form>
  );
}

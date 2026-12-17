"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm, type FieldValues, type Resolver, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { Button, Input } from "@/components/ui";
import { FormField, Notice } from "@/components/shared";
import { authService, type Me } from "@/lib/api";
import { changePasswordSchema, contactSchema, forgotSchema, loginSchema, profileSchema, registerSchema, resetSchema } from "@/lib/schemas";

/** Shared form behavior: Zod validation, a submit action and a visible server error or success message. */
function useApiForm(schema: z.ZodType, action: (v: FieldValues, form: UseFormReturn<FieldValues>) => Promise<string | void>, defaults?: FieldValues) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const form = useForm<FieldValues>({ resolver: zodResolver(schema as never) as unknown as Resolver<FieldValues>, defaultValues: defaults });
  const submit = form.handleSubmit(async (values) => {
    setError("");
    setMessage("");
    try {
      const done = await action(values, form);
      if (done) setMessage(done);
    } catch (e) {
      setError((e as Error).message);
    }
  });
  const errors = form.formState.errors as Record<string, { message?: string } | undefined>;
  return { form, submit, message, error, errors, busy: form.formState.isSubmitting };
}

function Feedback({ message, error }: { message: string; error: string }) {
  return (
    <>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
      {message && <Notice>{message}</Notice>}
    </>
  );
}

function useAfterLogin() {
  const router = useRouter();
  const qc = useQueryClient();
  const next = useSearchParams().get("next");
  return (me: Me) => {
    qc.setQueryData(["me"], me);
    qc.invalidateQueries({ queryKey: ["unread"] });
    router.push(next && next.startsWith("/") && !next.startsWith("//") ? next : me.role === "admin" ? "/admin" : "/dashboard");
  };
}

export function LoginForm() {
  const after = useAfterLogin();
  const { form, submit, message, error, errors, busy } = useApiForm(loginSchema, async (v) => after(await authService.login(v.email, v.password)));
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" placeholder="you@university.edu" {...form.register("email")} /></FormField>
      <FormField label="Password" error={errors.password?.message}><Input type="password" autoComplete="current-password" {...form.register("password")} /></FormField>
      <div className="text-right text-sm"><Link href="/forgot-password" className="font-semibold text-indigo-brand hover:underline">Forgot password?</Link></div>
      <Feedback message={message} error={error} />
      <Button type="submit" className="w-full" size="lg" disabled={busy}>{busy ? "Signing in…" : "Log in"}</Button>
    </form>
  );
}

export function RegisterForm() {
  const after = useAfterLogin();
  const { form, submit, message, error, errors, busy } = useApiForm(registerSchema, async (v) => after(await authService.register(v.fullName, v.email, v.password)));
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...form.register("fullName")} /></FormField>
      <FormField label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...form.register("email")} /></FormField>
      <FormField label="Password" error={errors.password?.message} hint="At least 8 characters with a letter and a number."><Input type="password" autoComplete="new-password" {...form.register("password")} /></FormField>
      <FormField label="Confirm password" error={errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" {...form.register("confirmPassword")} /></FormField>
      <Feedback message={message} error={error} />
      <Button type="submit" className="w-full" size="lg" disabled={busy}>{busy ? "Creating account…" : "Create account"}</Button>
    </form>
  );
}

export function ForgotForm() {
  const { form, submit, message, error, errors, busy } = useApiForm(forgotSchema, async (v) => {
    const r = await authService.forgot(v.email);
    return r.email_configured ? r.message : `${r.message} Note: this server has no email provider configured yet, so no email can be sent.`;
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" {...form.register("email")} /></FormField>
      <Feedback message={message} error={error} />
      <Button type="submit" className="w-full" size="lg" disabled={busy}>Send reset link</Button>
    </form>
  );
}

export function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const { form, submit, message, error, errors, busy } = useApiForm(resetSchema, async (v) => (await authService.reset(token, v.password)).message);
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {!token && <Notice tone="warn">This page needs the link from your reset email.</Notice>}
      <FormField label="New password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...form.register("password")} /></FormField>
      <FormField label="Confirm new password" error={errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" {...form.register("confirmPassword")} /></FormField>
      <Feedback message={message} error={error} />
      <Button type="submit" className="w-full" size="lg" disabled={busy || !token}>Reset password</Button>
    </form>
  );
}

export function ContactForm() {
  const { form, submit, message, errors, busy } = useApiForm(contactSchema, async () => {
    await new Promise((r) => setTimeout(r, 300));
    return "Your message is valid, but this project has no support inbox or email provider configured, so it was not delivered.";
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Name" error={errors.name?.message}><Input {...form.register("name")} /></FormField>
      <FormField label="Email" error={errors.email?.message}><Input type="email" {...form.register("email")} /></FormField>
      <FormField label="Message" error={errors.message?.message}>
        <textarea className="min-h-28 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm focus:border-indigo-brand focus:outline-none focus:ring-2 focus:ring-indigo-brand/20" {...form.register("message")} />
      </FormField>
      <Feedback message={message} error="" />
      <Button type="submit" disabled={busy}>Send message</Button>
    </form>
  );
}

export function ProfileForm({ me }: { me: Me }) {
  const qc = useQueryClient();
  const { form, submit, message, error, errors, busy } = useApiForm(
    profileSchema,
    async (v) => {
      qc.setQueryData(["me"], await authService.updateProfile({ full_name: v.fullName, phone: v.phone ?? "" }));
      return "Profile saved.";
    },
    { fullName: me.name, email: me.email, phone: me.phone ?? "" },
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Full name" error={errors.fullName?.message}><Input {...form.register("fullName")} /></FormField>
      <FormField label="Email" hint="Email cannot be changed here."><Input type="email" readOnly {...form.register("email")} /></FormField>
      <FormField label="Phone" optional error={errors.phone?.message} hint="Never shown publicly."><Input type="tel" {...form.register("phone")} /></FormField>
      <Feedback message={message} error={error} />
      <Button type="submit" disabled={busy}>Save changes</Button>
    </form>
  );
}

export function PasswordForm() {
  const { form, submit, message, error, errors, busy } = useApiForm(changePasswordSchema, async (v, f) => {
    await authService.changePassword(v.current, v.password);
    f.reset();
    return "Password updated.";
  });
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <FormField label="Current password" error={errors.current?.message}><Input type="password" autoComplete="current-password" {...form.register("current")} /></FormField>
      <FormField label="New password" error={errors.password?.message}><Input type="password" autoComplete="new-password" {...form.register("password")} /></FormField>
      <FormField label="Confirm new password" error={errors.confirmPassword?.message}><Input type="password" autoComplete="new-password" {...form.register("confirmPassword")} /></FormField>
      <Feedback message={message} error={error} />
      <Button type="submit" disabled={busy}>Update password</Button>
    </form>
  );
}

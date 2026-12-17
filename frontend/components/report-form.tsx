"use client";

import Link from "next/link";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2 } from "lucide-react";
import { Button, Card, Input, Select, Textarea } from "@/components/ui";
import { FormField, ImageUpload, Notice } from "@/components/shared";
import { categories, colors } from "@/lib/data";
import { foundReportSchema, lostReportSchema, type ReportFormValues } from "@/lib/schemas";
import type { ReportKind } from "@/lib/types";

export function ReportForm({ kind }: { kind: ReportKind }) {
  const lost = kind === "lost";
  const [submitted, setSubmitted] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(lost ? lostReportSchema : foundReportSchema),
    defaultValues: { title: "", category: "", description: "", brand: "", color: "", features: "", date: "", location: "", extra: "", images: [] },
  });

  // Phase 1: validation only. Phase 2 posts the form to POST /api/v1/reports/{kind}.
  async function onSubmit() {
    await new Promise((r) => setTimeout(r, 400));
    setSubmitted(true);
    reset();
  }

  if (submitted) {
    return (
      <Card className="mx-auto flex max-w-lg flex-col items-center p-8 text-center">
        <CheckCircle2 className="h-12 w-12 text-teal-brand" />
        <h2 className="mt-3 text-xl font-bold text-navy-900">Form validated</h2>
        <p className="mt-2 text-sm text-muted">
          Your report passed validation. Saving reports to the database is part of Phase 2, so nothing has been stored yet.
        </p>
        <div className="mt-5 flex gap-3">
          <Button variant="outline" onClick={() => setSubmitted(false)}>Add another</Button>
          <Button asChild><Link href="/reports">My reports</Link></Button>
        </div>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6 lg:grid-cols-3">
      <Card className="space-y-5 p-5 sm:p-6 lg:col-span-2">
        <h2 className="text-lg font-bold text-navy-900">Item details</h2>
        <FormField label="Item title" error={errors.title?.message}>
          <Input placeholder="e.g. Black leather wallet" {...register("title")} />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Category" error={errors.category?.message}>
            <Select {...register("category")}>
              <option value="">Select category</option>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </FormField>
          <FormField label="Color" error={errors.color?.message}>
            <Select {...register("color")}>
              <option value="">Select color</option>
              {colors.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </FormField>
        </div>
        <FormField label="Description" error={errors.description?.message} hint={lost ? "Describe the item as clearly as you can." : "Describe only what is safe to show publicly."}>
          <Textarea placeholder="Size, material, condition…" {...register("description")} />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Brand" optional error={errors.brand?.message} hint={lost ? undefined : "Only if known"}>
            <Input placeholder="e.g. Dell" {...register("brand")} />
          </FormField>
          <FormField label={lost ? "Lost date" : "Found date"} error={errors.date?.message}>
            <Input type="date" {...register("date")} />
          </FormField>
        </div>
        <FormField label="Distinguishing features" optional error={errors.features?.message} hint={lost ? "Scratches, stickers, engravings…" : "Keep unique hidden details private for ownership checks."}>
          <Textarea className="min-h-20" placeholder="Anything that makes the item unique" {...register("features")} />
        </FormField>
        <FormField label={lost ? "Approximate lost location" : "Approximate found location"} error={errors.location?.message} hint="Use a general area such as a building. Do not enter a home address.">
          <Input placeholder="e.g. Main Library, Block A" {...register("location")} />
        </FormField>
        <FormField label={lost ? "Additional details" : "Private verification details"} optional error={errors.extra?.message} hint={lost ? undefined : "Stored privately and never shown in public views. Used to verify the real owner."}>
          <Textarea className="min-h-20" placeholder={lost ? "Anything else that could help" : "e.g. content or marks only the owner would know"} {...register("extra")} />
        </FormField>
      </Card>
      <div className="space-y-6">
        <Card className="space-y-4 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-navy-900">Images</h2>
          <Controller name="images" control={control} render={({ field }) => <ImageUpload files={field.value} onChange={field.onChange} error={errors.images?.message} />} />
        </Card>
        <Notice>
          Photos help the matching engine in Phase 2. Never include faces, ID numbers or card numbers in a photo.
        </Notice>
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Validating…" : lost ? "Submit lost report" : "Submit found report"}
        </Button>
      </div>
    </form>
  );
}

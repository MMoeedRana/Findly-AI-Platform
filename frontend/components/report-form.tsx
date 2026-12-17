"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Button, Card, Input, Select, Textarea } from "@/components/ui";
import { FormField, ImageUpload, Notice } from "@/components/shared";
import { imageSrc, reportService } from "@/lib/api";
import { COLORS, foundReportSchema, lostReportSchema, type ReportFormValues } from "@/lib/schemas";
import type { Report, ReportKind } from "@/lib/types";

export function ReportForm({ kind, report }: { kind: ReportKind; report?: Report }) {
  const lost = kind === "lost";
  const editing = !!report;
  const router = useRouter();
  const qc = useQueryClient();
  const [serverError, setServerError] = useState("");
  const [removed, setRemoved] = useState<string[]>([]);
  const categories = useQuery({ queryKey: ["categories"], queryFn: reportService.categories, staleTime: 5 * 60_000 });
  const {
    register, control, handleSubmit, formState: { errors, isSubmitting },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(lost || editing ? lostReportSchema : foundReportSchema),
    defaultValues: {
      title: report?.title ?? "", category: report?.categoryId ?? "", description: report?.description ?? "", brand: report?.brand ?? "", color: report?.color ?? "",
      features: report?.features ?? "", date: report?.date ?? "", location: report?.location ?? "", extra: report?.privateDetails ?? "", images: [],
    },
  });
  const keptImages = (report?.images ?? []).filter((i) => !removed.includes(i.id));

  async function onSubmit(values: ReportFormValues) {
    setServerError("");
    try {
      const { images, ...input } = values;
      let saved: Report;
      if (report) {
        saved = await reportService.update(kind, report.id, input);
        await Promise.all(removed.map((id) => reportService.removeImage(id)));
        if (images.length) await reportService.addImages(kind, report.id, images);
      } else {
        saved = await reportService.create(kind, input, images);
      }
      await qc.invalidateQueries({ queryKey: ["reports"] });
      router.push(`/reports/${kind}/${saved.id}`);
    } catch (e) {
      setServerError((e as Error).message);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-6 lg:grid-cols-3">
      <Card className="space-y-5 p-5 sm:p-6 lg:col-span-2">
        <h2 className="text-lg font-bold text-foreground">Item details</h2>
        <FormField label="Item title" error={errors.title?.message}>
          <Input placeholder="e.g. Black leather wallet" {...register("title")} />
        </FormField>
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Category" error={errors.category?.message}>
            <Select {...register("category")}>
              <option value="">Select category</option>
              {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
          <FormField label="Color" error={errors.color?.message}>
            <Select {...register("color")}>
              <option value="">Select color</option>
              {COLORS.map((c) => <option key={c}>{c}</option>)}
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
            <Input type="date" max={new Date().toISOString().slice(0, 10)} {...register("date")} />
          </FormField>
        </div>
        <FormField label="Distinguishing features" optional error={errors.features?.message} hint={lost ? "Scratches, stickers, engravings…" : "Keep unique hidden details private for ownership checks."}>
          <Textarea className="min-h-20" placeholder="Anything that makes the item unique" {...register("features")} />
        </FormField>
        <FormField label={lost ? "Approximate lost location" : "Approximate found location"} error={errors.location?.message} hint="Use a general area such as a building. Do not enter a home address.">
          <Input placeholder="e.g. Main Library, Block A" {...register("location")} />
        </FormField>
        <FormField label={lost ? "Additional details" : "Private verification details"} optional error={errors.extra?.message} hint={lost ? "Visible only to you." : "Stored privately and never shown publicly. Used to verify the real owner."}>
          <Textarea className="min-h-20" placeholder={lost ? "Anything else that could help" : "e.g. content or marks only the owner would know"} {...register("extra")} />
        </FormField>
      </Card>
      <div className="space-y-6">
        <Card className="space-y-4 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-foreground">Images</h2>
          {keptImages.length > 0 && (
            <ul className="grid grid-cols-3 gap-3">
              {keptImages.map((img) => (
                <li key={img.id} className="relative aspect-square overflow-hidden rounded-xl border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageSrc(img.url)} alt="Saved upload" className="h-full w-full object-cover" />
                  <button type="button" onClick={() => setRemoved([...removed, img.id])} className="absolute right-1 top-1 cursor-pointer rounded-full bg-navy-900/80 p-1 text-white" aria-label="Remove saved image">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Controller name="images" control={control} render={({ field }) => <ImageUpload files={field.value} onChange={field.onChange} error={errors.images?.message} />} />
        </Card>
        <Notice>Photos are compared by the matching engine. Never include faces, ID numbers or card numbers in a photo.</Notice>
        {serverError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{serverError}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Saving…" : editing ? "Save changes" : lost ? "Submit lost report" : "Submit found report"}
        </Button>
      </div>
    </form>
  );
}

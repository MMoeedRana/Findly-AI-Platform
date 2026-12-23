"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { Button, Card, Input, Select, Textarea } from "@/components/ui";
import { FormField, ImageUpload, Notice } from "@/components/shared";
import { MapPicker } from "@/components/map-picker";
import { imageSrc, reportService } from "@/lib/api";
import { COLORS, foundReportSchema, lostReportSchema, type ReportFormValues } from "@/lib/schemas";
import type { Report, ReportKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const STEPS = [
  { title: "Item", fields: ["title", "category", "brand"] },
  { title: "Details", fields: ["color", "description", "features", "extra"] },
  { title: "Photos", fields: ["images"] },
  { title: "When and where", fields: ["date", "location"] },
  { title: "Review", fields: [] },
] as const;

export function ReportForm({ kind, report }: { kind: ReportKind; report?: Report }) {
  const lost = kind === "lost";
  const editing = !!report;
  const router = useRouter();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [serverError, setServerError] = useState("");
  const [removed, setRemoved] = useState<string[]>([]);
  const [progress, setProgress] = useState<number | null>(null);
  const [draftRestored, setDraftRestored] = useState(false);
  const submitted = useRef(false);
  const draftKey = `findly-draft-${kind}`;
  const categories = useQuery({ queryKey: ["categories"], queryFn: reportService.categories, staleTime: 5 * 60_000 });
  const { register, control, handleSubmit, trigger, watch, reset, setValue, getValues, formState: { errors, isSubmitting, isDirty } } = useForm<ReportFormValues>({
    resolver: zodResolver(lost || editing ? lostReportSchema : foundReportSchema),
    defaultValues: {
      title: report?.title ?? "", category: report?.categoryId ?? "", description: report?.description ?? "", brand: report?.brand ?? "", color: report?.color ?? "",
      features: report?.features ?? "", date: report?.date ?? "", location: report?.location ?? "", extra: report?.privateDetails ?? "", images: [],
      latitude: report?.latitude, longitude: report?.longitude,
    },
  });
  const keptImages = (report?.images ?? []).filter((i) => !removed.includes(i.id));

  // Draft: text fields are saved in this browser while typing (photos cannot be stored, so they are chosen again).
  useEffect(() => {
    if (editing) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) { reset({ ...getValues(), ...JSON.parse(raw), images: [] }); setDraftRestored(true); }
    } catch { /* ignore a damaged draft */ }
  }, [editing, draftKey, reset, getValues]);
  useEffect(() => {
    if (editing) return;
    // eslint-disable-next-line react-hooks/incompatible-library
    const sub = watch((v) => { const { images: _i, ...rest } = v; void _i; try { localStorage.setItem(draftKey, JSON.stringify(rest)); } catch { /* storage full or disabled */ } });
    return () => sub.unsubscribe();
  }, [watch, editing, draftKey]);
  // Unsaved changes warning
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (isDirty && !submitted.current) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  async function next() {
    const ok = await trigger([...STEPS[step].fields] as (keyof ReportFormValues)[]);
    if (ok) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  async function onSubmit(values: ReportFormValues) {
    setServerError("");
    setProgress(0);
    try {
      const { images, ...input } = values;
      let saved: Report;
      if (report) {
        saved = await reportService.update(kind, report.id, input);
        await Promise.all(removed.map((id) => reportService.removeImage(id)));
        if (images.length) await reportService.addImages(kind, report.id, images);
      } else {
        saved = await reportService.createWithProgress(kind, input, images, setProgress);
        try { localStorage.removeItem(draftKey); } catch { /* ignore */ }
      }
      submitted.current = true;
      await qc.invalidateQueries({ queryKey: ["reports"] });
      router.push(`/reports/${kind}/${saved.id}`);
    } catch (e) {
      setServerError((e as Error).message);
      setProgress(null);
    }
  }

  const v = watch();
  const catName = categories.data?.find((c) => c.id === v.category)?.name ?? "";
  const point = v.latitude !== undefined && v.longitude !== undefined ? { lat: v.latitude, lng: v.longitude } : undefined;
  const last = step === STEPS.length - 1;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate onKeyDown={(e) => { if (e.key === "Enter" && !last && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); void next(); } }} className="mx-auto max-w-3xl space-y-6">
      <ol className="flex items-center gap-2" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex flex-1 items-center gap-2" aria-current={i === step ? "step" : undefined}>
            <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors", i < step ? "bg-teal-brand text-white" : i === step ? "bg-navy-900 text-white" : "bg-slate-200 text-muted")}>{i < step ? <Check className="h-4 w-4" /> : i + 1}</span>
            <span className={cn("hidden text-xs font-semibold sm:block", i === step ? "text-foreground" : "text-muted")}>{s.title}</span>
            {i < STEPS.length - 1 && <span className={cn("h-0.5 flex-1 rounded", i < step ? "bg-teal-brand" : "bg-slate-200")} />}
          </li>
        ))}
      </ol>
      {draftRestored && <Notice>Your unfinished draft was restored. Photos must be chosen again. <button type="button" className="ml-1 cursor-pointer font-semibold underline" onClick={() => { try { localStorage.removeItem(draftKey); } catch { /* ignore */ } reset({ title: "", category: "", description: "", brand: "", color: "", features: "", date: "", location: "", extra: "", images: [], latitude: undefined, longitude: undefined }); setDraftRestored(false); setStep(0); }}>Discard draft</button></Notice>}

      <Card className="overflow-hidden p-5 sm:p-7">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }} className="space-y-5">
            {step === 0 && (
              <>
                <h2 className="text-xl font-bold text-foreground">What did you {lost ? "lose" : "find"}?</h2>
                <FormField label="Item title" error={errors.title?.message}><Input placeholder="e.g. Black leather wallet" {...register("title")} /></FormField>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Category" error={errors.category?.message}>
                    <Select {...register("category")}><option value="">Select category</option>{categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
                  </FormField>
                  <FormField label="Brand" optional error={errors.brand?.message} hint={lost ? undefined : "Only if known"}><Input placeholder="e.g. Dell" {...register("brand")} /></FormField>
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <h2 className="text-xl font-bold text-foreground">Describe it</h2>
                <FormField label="Color" error={errors.color?.message}><Select {...register("color")}><option value="">Select color</option>{COLORS.map((c) => <option key={c}>{c}</option>)}</Select></FormField>
                <FormField label="Description" error={errors.description?.message} hint={lost ? "Describe the item as clearly as you can." : "Describe only what is safe to show publicly."}><Textarea placeholder="Size, material, condition…" {...register("description")} /></FormField>
                <FormField label="Distinguishing features" optional error={errors.features?.message} hint={lost ? "Scratches, stickers, engravings…" : "Keep unique hidden details private for ownership checks."}><Textarea className="min-h-20" placeholder="Anything that makes the item unique" {...register("features")} /></FormField>
                <FormField label={lost ? "Additional details" : "Private verification details"} optional error={errors.extra?.message} hint={lost ? "Visible only to you." : "Stored privately and never shown publicly. Used to verify the real owner."}><Textarea className="min-h-20" placeholder={lost ? "Anything else that could help" : "e.g. content or marks only the owner would know"} {...register("extra")} /></FormField>
              </>
            )}
            {step === 2 && (
              <>
                <h2 className="text-xl font-bold text-foreground">Add photos {lost ? <span className="text-sm font-normal text-muted">(optional)</span> : null}</h2>
                {keptImages.length > 0 && (
                  <ul className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                    {keptImages.map((img) => (
                      <li key={img.id} className="relative aspect-square overflow-hidden rounded-xl border border-border">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imageSrc(img.url)} alt="Saved upload" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => setRemoved([...removed, img.id])} className="absolute right-1 top-1 cursor-pointer rounded-full bg-navy-900/80 p-1 text-white" aria-label="Remove saved image"><X className="h-3.5 w-3.5" /></button>
                      </li>
                    ))}
                  </ul>
                )}
                <Controller name="images" control={control} render={({ field }) => <ImageUpload files={field.value} onChange={field.onChange} error={errors.images?.message ?? (errors.images as { root?: { message?: string } } | undefined)?.root?.message} />} />
                <Notice>Photos are compared by the matching engine. Never include faces, ID numbers or card numbers in a photo. The same photo cannot be added twice.</Notice>
              </>
            )}
            {step === 3 && (
              <>
                <h2 className="text-xl font-bold text-foreground">When and where</h2>
                <FormField label={lost ? "Lost date" : "Found date"} error={errors.date?.message}><Input type="date" max={new Date().toISOString().slice(0, 10)} {...register("date")} /></FormField>
                <FormField label={lost ? "Approximate lost location" : "Approximate found location"} error={errors.location?.message} hint="Use a general area such as a building. Do not enter a home address. This text is public.">
                  <Input placeholder="e.g. Main Library, Block A" {...register("location")} />
                </FormField>
                <div><p className="mb-1.5 text-sm font-semibold text-slate-800">Exact point on the map <span className="font-normal text-muted">(optional, private)</span></p>
                  <MapPicker value={point} onChange={(p) => { setValue("latitude", p?.lat, { shouldDirty: true }); setValue("longitude", p?.lng, { shouldDirty: true }); }} /></div>
              </>
            )}
            {step === 4 && (
              <>
                <h2 className="text-xl font-bold text-foreground">Review and submit</h2>
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  {[["Title", v.title], ["Category", catName], ["Brand", v.brand || "Not provided"], ["Color", v.color], [lost ? "Lost date" : "Found date", v.date], ["Approximate location", v.location], ["Exact point", point ? "Marked (private)" : "Not marked"], ["Photos", `${(v.images?.length ?? 0) + keptImages.length}`]].map(([k, val]) => (
                    <div key={k}><dt className="text-xs font-bold uppercase tracking-wide text-muted">{k}</dt><dd className="mt-0.5 font-medium text-foreground">{val || "-"}</dd></div>
                  ))}
                  <div className="sm:col-span-2"><dt className="text-xs font-bold uppercase tracking-wide text-muted">Description</dt><dd className="mt-0.5 whitespace-pre-line text-foreground">{v.description}</dd></div>
                </dl>
                <Notice>After you submit, the AI engine compares this report in the background. Suggestions are similarity scores, never proof of ownership.</Notice>
                {progress !== null && <div role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-teal-brand transition-all" style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
                {serverError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{serverError}</p>}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" disabled={step === 0 || isSubmitting} onClick={() => setStep((s) => s - 1)}><ArrowLeft className="h-4 w-4" />Back</Button>
        {last ? (
          <Button key="submit" type="submit" size="lg" disabled={isSubmitting}>{isSubmitting ? (progress !== null && progress < 1 ? `Uploading ${Math.round(progress * 100)}%` : "Saving…") : editing ? "Save changes" : lost ? "Submit lost report" : "Submit found report"}</Button>
        ) : (
          <Button key="next" type="button" size="lg" onClick={() => void next()}>Next<ArrowRight className="h-4 w-4" /></Button>
        )}
      </div>
    </form>
  );
}

import type { Metadata } from "next";
import { Eye, HeartHandshake, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "About" };

const flow = [
  "Users submit lost and found reports with photos and descriptions.",
  "Pretrained CLIP and Sentence Transformers models turn images and text into embeddings.",
  "Similarity scores combine image, text, attributes, location and date, using configurable weights.",
  "Suggested matches are shown with their factors. A person always verifies the claim.",
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
      <PageHeader title="About this platform" description="A university lost and found platform designed to reunite people with their belongings." />
      <Card className="space-y-3 p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><HeartHandshake className="h-5 w-5 text-teal-brand" />Project purpose</h2>
        <p className="text-slate-600">
          Lost property offices rely on manual searching through notice boards and messages. This platform gives students and staff one place to report items and, in the next phase, receive suggested matches automatically.
        </p>
      </Card>
      <Card className="mt-5 space-y-3 p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><Eye className="h-5 w-5 text-indigo-brand" />How AI-assisted matching works</h2>
        <ol className="list-decimal space-y-2 pl-5 text-slate-600">{flow.map((f) => <li key={f}>{f}</li>)}</ol>
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Scores are heuristic similarity values with configurable weights. They are suggestions, never a probability of ownership.</p>
      </Card>
      <Card className="mt-5 space-y-3 p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold text-foreground"><ShieldCheck className="h-5 w-5 text-teal-brand" />User safety guidance</h2>
        <ul className="list-disc space-y-2 pl-5 text-slate-600">
          <li>Keep unique details of found items private and share them only during verification.</li>
          <li>Never share home addresses, card numbers or passwords.</li>
          <li>Meet in public campus locations or use the administration office for handover.</li>
          <li>A suggested match does not prove ownership.</li>
        </ul>
      </Card>
    </div>
  );
}

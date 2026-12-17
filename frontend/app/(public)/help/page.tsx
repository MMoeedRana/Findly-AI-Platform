import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { PageHeader } from "@/components/shared";
import { ContactForm } from "@/components/forms";

export const metadata: Metadata = { title: "Help and contact" };

const faqs = [
  { q: "How do I report a lost item?", a: "Create an account, open Report Lost, fill in the details and add photos if you have them." },
  { q: "What should I keep private when I find an item?", a: "Do not publish unique marks or contents. Use the private verification field instead." },
  { q: "Does a suggested match prove the item is mine?", a: "No. Suggestions are based on similarity only. You must complete the claim verification process." },
  { q: "Who can see my location and contact details?", a: "Only approximate locations are public. Contact details are never shown without authorization." },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <PageHeader title="Help and contact" description="Find quick answers or send a message to the support team." />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-foreground">Frequently asked questions</h2>
          {faqs.map((f) => (
            <Card key={f.q} className="p-0">
              <details className="group p-4">
                <summary className="cursor-pointer list-none font-semibold text-slate-900">{f.q}</summary>
                <p className="mt-2 text-sm text-muted">{f.a}</p>
              </details>
            </Card>
          ))}
        </div>
        <Card className="p-6">
          <h2 className="mb-4 text-lg font-bold text-foreground">Contact us</h2>
          <ContactForm />
        </Card>
      </div>
    </div>
  );
}

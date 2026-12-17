import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Findly AI | Smart Lost & Found", template: "%s | Findly AI" },
  description: "Report lost and found items and get AI-assisted match suggestions at your university.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* Apply the last known brand colors before first paint, so the page does not flash the default colors. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var c=JSON.parse(localStorage.getItem("findly-brand-colors")||"{}");for(var k in c)document.documentElement.style.setProperty(k,c[k])}catch(e){}` }} />
      </head>
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

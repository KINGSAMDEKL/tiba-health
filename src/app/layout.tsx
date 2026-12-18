import type { Metadata } from "next";
import { CLINIC } from "@/lib/constants";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${CLINIC.name} — ${CLINIC.tagline}`,
    template: `%s · ${CLINIC.name}`,
  },
  description: CLINIC.description,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sw" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Tiba Health — Book a doctor, skip the queue",
    template: "%s · Tiba Health",
  },
  description:
    "Tiba Health is an outpatient clinic in Dar es Salaam. Book appointments online, get an instant reference and follow your live queue position.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Tiba Health — Weka miadi, epuka foleni",
    template: "%s · Tiba Health",
  },
  description:
    "Tiba Health ni kliniki ya wagonjwa wa nje jijini Dar es Salaam. Weka miadi mtandaoni, pata kumbukumbu ya papo hapo na ufuatilie nafasi yako kwenye foleni.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sw" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

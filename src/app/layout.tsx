/**
 * Layer: Route (root layout)
 * Purpose: Root layout for the entire app — declares default metadata from CLINIC and renders
 *          the shared <html>/<body> shell around every route, importing the global stylesheet.
 * Rules: Server component; no data fetching, no auth, no business logic. Metadata values come
 *        from lib/constants so clinic branding stays in one place.
 * Used by: Every route in the App Router.
 */
import type { Metadata } from "next";
import { CLINIC } from "@/lib/constants";
import "./globals.css";

/**
 * Default document metadata: base title (with a `%s · clinic` template for child pages) and
 * description, sourced from the CLINIC profile.
 */
export const metadata: Metadata = {
  title: {
    default: `${CLINIC.name} — ${CLINIC.tagline}`,
    template: `%s · ${CLINIC.name}`,
  },
  description: CLINIC.description,
};

/**
 * Renders the HTML document shell for every route; `lang="sw"` matches the Swahili UI.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="sw" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}

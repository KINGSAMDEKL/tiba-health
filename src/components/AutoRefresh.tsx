"use client";

/**
 * Layer: UI component (client)
 * Purpose: Invisible helper that periodically refreshes the current route's server components so
 * appointment statuses and queue positions update without a manual reload.
 * Rules: client component: no SQL/server-only imports; only calls router.refresh() from
 * next/navigation and polls only while the tab is visible.
 * Used by: appointment tracking page (while the appointment is today) and the admin queue board.
 */

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Registers an interval that refreshes the server render of the current route.
 * @param intervalMs Refresh interval in milliseconds (default 15000 = 15 s).
 */
export function AutoRefresh({ intervalMs = 15000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      // Skip refreshes while the tab is hidden so background tabs do not poll the server.
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    // Clear the interval when the component unmounts or the interval changes.
    return () => clearInterval(timer);
  }, [router, intervalMs]);

  return null;
}

/**
 * Layer: API route
 * Purpose: Simple liveness probe that verifies the database responds to a
 * trivial query and reports the active SQL dialect.
 * Rules: public/unauthenticated and dynamic; must never leak secrets or
 * internal errors — failures are logged server-side and return a generic 500.
 * Used by: uptime monitors and container orchestrators.
 */

import { databaseDialect, queryOne } from "@/server/db/connection";

/** Always render per request so the probe reflects live database health. */
export const dynamic = "force-dynamic";

// --- GET handler ---

/**
 * Simple liveness probe for uptime checks / container orchestrators.
 * Runs a trivial `SELECT 1` and reports status, database health, dialect,
 * service name and timestamp. Returns 200 on success, or 500 with a generic
 * error body after logging the failure server-side.
 */
export async function GET() {
  try {
    const row = await queryOne<{ ok: number }>("SELECT 1 AS ok");
    const dialect = await databaseDialect();
    return Response.json(
      {
        status: "ok",
        database: row?.ok === 1 ? "ok" : "error",
        dialect,
        service: "tiba-health",
        time: new Date().toISOString(),
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("[tiba] health check failed:", error);
    return Response.json({ status: "error", database: "unavailable" }, { status: 500 });
  }
}

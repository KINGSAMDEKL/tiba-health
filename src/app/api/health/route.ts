import { getDb } from "@/server/db/connection";

export const dynamic = "force-dynamic";

// Simple liveness probe for uptime checks / container orchestrators.
export async function GET() {
  try {
    const row = getDb().prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
    return Response.json(
      {
        status: "ok",
        database: row?.ok === 1 ? "ok" : "error",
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

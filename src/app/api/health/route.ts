import { databaseDialect, queryOne } from "@/server/db/connection";

export const dynamic = "force-dynamic";

// Simple liveness probe for uptime checks / container orchestrators.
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

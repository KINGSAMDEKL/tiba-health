/**
 * Layer: Repository
 * Purpose: Append-only audit trail: best-effort writes of sensitive staff
 *   actions (recordAudit/auditSession) and prefix-filtered reads for the admin
 *   audit viewer.
 * Rules: the only layer with SQL for audit_logs; uses `?` placeholders. Rows are
 *   never updated or deleted. Writes are best-effort and must never break the
 *   caller's action. Never imports auth/components/actions/drivers.
 * Used by: server/actions/* (auth, users, booking, appointments, doctors,
 *   departments, notifications), CSV export route, admin audit page.
 */
// Append-only audit trail. Every sensitive staff action writes one row; the
// insert is best-effort (a logging failure must never break the action).

import { clientIp } from "@/lib/rate-limit";
import { execute, queryAll } from "@/server/db/connection";

// --- Types -----------------------------------------------------------------

/** Stored audit_logs row (metadata is a JSON string). */
export type AuditLog = {
  id: number;
  actor_id: number | null;
  actor_email: string;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string;
  summary: string;
  metadata: string;
  ip: string;
  created_at: string;
};

/** Input for recordAudit; optional fields are stored as empty defaults. */
export type AuditEntry = {
  actorId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string | number;
  summary?: string;
  metadata?: Record<string, unknown>;
  ip?: string;
};

/** Minimal staff session shape needed to attribute an audit entry. */
type SessionLike = { sub: number; email: string; role: string };

/**
 * Resolves the client IP for an audit row, falling back to "unknown" outside a
 * request context so logging can never throw.
 */
async function safeClientIp(): Promise<string> {
  try {
    return await clientIp();
  } catch {
    return "unknown";
  }
}

// --- Writes ----------------------------------------------------------------

/**
 * Inserts one audit_logs row. Best-effort: catches and logs all failures
 * (including IP lookup and JSON serialisation) so the caller's action is never
 * interrupted. `metadata` is JSON-stringified (defaults to "{}").
 */
export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    const ip = entry.ip ?? (await safeClientIp());
    await execute(
      `INSERT INTO audit_logs
        (actor_id, actor_email, actor_role, action, target_type, target_id, summary, metadata, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.actorId ?? null,
        entry.actorEmail ?? "",
        entry.actorRole ?? "",
        entry.action,
        entry.targetType ?? "",
        entry.targetId === undefined ? "" : String(entry.targetId),
        entry.summary ?? "",
        JSON.stringify(entry.metadata ?? {}),
        ip,
      ],
    );
  } catch (error) {
    console.error("[tiba] audit log write failed:", error);
  }
}

// Convenience wrapper for actions that already hold the staff session.
/**
 * Records an audit entry attributed to the given staff session, filling in
 * actorId/actorEmail/actorRole automatically.
 */
export async function auditSession(
  session: SessionLike,
  entry: Omit<AuditEntry, "actorId" | "actorEmail" | "actorRole">,
): Promise<void> {
  await recordAudit({
    ...entry,
    actorId: session.sub,
    actorEmail: session.email,
    actorRole: session.role,
  });
}

// --- Reads -----------------------------------------------------------------

/**
 * Lists audit rows newest-first, optionally filtered by action prefix (LIKE
 * 'prefix%'). Limit is clamped to 1..500 (default 200).
 */
export async function listAuditLogs(options: { actionPrefix?: string; limit?: number } = {}): Promise<
  AuditLog[]
> {
  const limit = Math.min(Math.max(options.limit ?? 200, 1), 500);
  if (options.actionPrefix) {
    return queryAll<AuditLog>(
      `SELECT * FROM audit_logs WHERE action LIKE ? ORDER BY created_at DESC, id DESC LIMIT ?`,
      [`${options.actionPrefix}%`, limit],
    );
  }
  return queryAll<AuditLog>(
    "SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT ?",
    [limit],
  );
}

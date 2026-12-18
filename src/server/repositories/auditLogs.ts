// Append-only audit trail. Every sensitive staff action writes one row; the
// insert is best-effort (a logging failure must never break the action).

import { clientIp } from "@/lib/rate-limit";
import { execute, queryAll } from "@/server/db/connection";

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

type SessionLike = { sub: number; email: string; role: string };

async function safeClientIp(): Promise<string> {
  try {
    return await clientIp();
  } catch {
    return "unknown";
  }
}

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

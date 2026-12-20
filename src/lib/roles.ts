/**
 * Layer: Core helper — role-based access control data
 * Purpose: Defines the three staff roles and the permissions each one holds.
 * Rules: pure data + helpers; no SQL, no React; client-safe (the sidebar imports it to hide links, while the server still enforces every permission).
 * Used by: auth guards, validation, server actions and admin navigation components.
 */

// Role-based access control: three staff roles and the permissions each one
// holds. Pure data + helpers so both server code and client components (the
// sidebar navigation) can import it.

// --- Roles ---

/** Staff roles, ordered from broadest to narrowest access. */
export const ROLES = ["manager", "reception", "doctor"] as const;

/** Union type of a staff role. */
export type Role = (typeof ROLES)[number];

/** Swahili labels and summaries used in the staff management UI. */
export const ROLE_META: Record<Role, { label: string; summary: string }> = {
  manager: {
    label: "Meneja",
    summary:
      "Ufikiaji kamili: miadi, foleni, madaktari, idara, ujumbe, akaunti za watumishi na kumbukumbu za ukaguzi.",
  },
  reception: {
    label: "Mapokezi",
    summary: "Kusajili, kuita wagonjwa, kubadilisha hali ya miadi na kutuma ujumbe.",
  },
  doctor: {
    label: "Daktari",
    summary: "Miadi na foleni za daktari wake tu.",
  },
};

// --- Permissions and helpers ---

/** All permission identifiers enforced by server actions and page guards. */
export const PERMISSIONS = [
  "appointments:manage",
  "queue:manage",
  "staff:manage",
  "notifications:manage",
  "users:manage",
  "audit:read",
] as const;

/** Union type of a permission identifier. */
export type Permission = (typeof PERMISSIONS)[number];

// Viewing the dashboard, appointments list and queue board is allowed for
// every role (a doctor only ever sees their own rows — see scopeDoctorId).
// `users:manage` = staff login accounts (create, role, reset password,
// activate/deactivate, revoke sessions); `audit:read` = the audit trail.
// Permission matrix: the single source of truth for what each role may do.
const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  manager: [
    "appointments:manage",
    "queue:manage",
    "staff:manage",
    "notifications:manage",
    "users:manage",
    "audit:read",
  ],
  reception: ["appointments:manage", "queue:manage", "notifications:manage"],
  doctor: ["appointments:manage", "queue:manage"],
};

/** Type guard: narrows an unknown value to `Role`. */
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Returns true when the role holds the given permission (pure RBAC lookup). */
export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

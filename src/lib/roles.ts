// Role-based access control: three staff roles and the permissions each one
// holds. Pure data + helpers so both server code and client components (the
// sidebar navigation) can import it.

export const ROLES = ["manager", "reception", "doctor"] as const;

export type Role = (typeof ROLES)[number];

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

export const PERMISSIONS = [
  "appointments:manage",
  "queue:manage",
  "staff:manage",
  "notifications:manage",
  "users:manage",
  "audit:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

// Viewing the dashboard, appointments list and queue board is allowed for
// every role (a doctor only ever sees their own rows — see scopeDoctorId).
// `users:manage` = staff login accounts (create, role, reset password,
// activate/deactivate, revoke sessions); `audit:read` = the audit trail.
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

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

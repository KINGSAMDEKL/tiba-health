"use client";

/**
 * Layer: UI component (client)
 * Purpose: Renders the admin panel navigation links, highlights the active route and hides links
 * the signed-in role is not allowed to open.
 * Rules: client component: no SQL/server-only imports; filters links with hasPermission from
 * lib/roles.ts as a UI hint only — server actions/pages still enforce every permission.
 * Used by: AdminShell (admin panel layout).
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ActivityIcon,
  AuditIcon,
  BuildingIcon,
  CalendarIcon,
  GridIcon,
  MessageIcon,
  StethoscopeIcon,
  UsersIcon,
} from "@/components/icons";
import { hasPermission, type Permission, type Role } from "@/lib/roles";

// --- Navigation config ---

// `permission: null` = every signed-in staff role can open the page.
const NAV_ITEMS = [
  { href: "/admin", label: "Muhtasari", icon: GridIcon, exact: true, permission: null },
  { href: "/admin/appointments", label: "Miadi", icon: CalendarIcon, exact: false, permission: null },
  { href: "/admin/queue", label: "Foleni", icon: ActivityIcon, exact: false, permission: null },
  {
    href: "/admin/notifications",
    label: "Ujumbe",
    icon: MessageIcon,
    exact: false,
    permission: "notifications:manage",
  },
  {
    href: "/admin/doctors",
    label: "Madaktari",
    icon: StethoscopeIcon,
    exact: false,
    permission: "staff:manage",
  },
  {
    href: "/admin/departments",
    label: "Idara",
    icon: BuildingIcon,
    exact: false,
    permission: "staff:manage",
  },
  {
    href: "/admin/users",
    label: "Watumishi",
    icon: UsersIcon,
    exact: false,
    permission: "users:manage",
  },
  {
    href: "/admin/audit",
    label: "Kumbukumbu",
    icon: AuditIcon,
    exact: false,
    permission: "audit:read",
  },
] as const satisfies readonly {
  href: string;
  label: string;
  icon: (props: { className?: string }) => React.ReactElement;
  exact: boolean;
  permission: Permission | null;
}[];

// --- Component ---

/**
 * Permission-filtered navigation for the admin panel. Marks the active route with
 * `aria-current="page"` and hides entries requiring a permission the role lacks.
 * @param role Signed-in staff role used to filter NAV_ITEMS via hasPermission.
 */
export function AdminNav({ role }: { role: Role }) {
  const pathname = usePathname();
  // UI-level filtering only: server pages/actions still authorise every request.
  const items = NAV_ITEMS.filter(
    (item) => item.permission === null || hasPermission(role, item.permission),
  );

  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-0.5" aria-label="Usimamizi">
      {items.map((item) => {
        // `/admin` must match exactly so the overview link is not active on every sub-page.
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active
                ? "bg-brand-500/15 text-brand-300"
                : "text-slate-300 hover:bg-white/5 hover:text-white"
            }`}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

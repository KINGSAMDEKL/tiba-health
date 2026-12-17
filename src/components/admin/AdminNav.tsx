"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ActivityIcon,
  BuildingIcon,
  CalendarIcon,
  GridIcon,
  StethoscopeIcon,
} from "@/components/icons";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: GridIcon, exact: true },
  { href: "/admin/appointments", label: "Appointments", icon: CalendarIcon, exact: false },
  { href: "/admin/queue", label: "Live queue", icon: ActivityIcon, exact: false },
  { href: "/admin/doctors", label: "Doctors", icon: StethoscopeIcon, exact: false },
  { href: "/admin/departments", label: "Departments", icon: BuildingIcon, exact: false },
] as const;

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:gap-0.5" aria-label="Admin">
      {NAV_ITEMS.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active
                ? "bg-emerald-500/15 text-emerald-300"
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

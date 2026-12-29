"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { menuFor } from "@/lib/portalMenu";

/**
 * Side panel of the partner and owner portals on tablets and computers. On phones the bottom bar
 * and the Profile page do this job.
 */
export function PortalSidebar({ role, name, note, logoutButton }: { role: string; name: string; note: string; logoutButton: ReactNode }) {
  const pathname = usePathname();
  const groups = menuFor(role);
  const all = groups.flatMap((g) => g.items);
  // The longest matching address wins, so /agent/investors/new does not light /agent/investors too.
  const active = all
    .filter(({ href }) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <aside className="sticky top-[68px] z-20 hidden h-[calc(100vh-68px)] w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white md:flex print:hidden">
      <Link href="/account" className="m-3 flex items-center gap-3 rounded-2xl bg-brand-950 bg-grid p-3 text-white transition hover:bg-brand-900">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-700 to-brand-400 text-base font-extrabold ring-2 ring-neon-400">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-bold">{name}</span>
          <span className="block truncate text-xs text-brand-200">{note}</span>
        </span>
      </Link>

      <nav aria-label="Portal menu" className="flex-1 space-y-4 overflow-y-auto px-3 pb-4 [scrollbar-width:thin]">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-1.5 text-xs font-bold text-slate-400">{group.title}</p>
            {group.items.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={href === active ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors ${
                  href === active ? "text-white" : "text-slate-600 hover:bg-brand-50 hover:text-brand-700"
                }`}
              >
                {href === active && (
                  <motion.span
                    layoutId="portal-active"
                    className="absolute inset-0 rounded-xl bg-brand-950"
                    transition={{ type: "spring", stiffness: 420, damping: 36 }}
                  />
                )}
                <Icon className={`relative h-[18px] w-[18px] shrink-0 ${href === active ? "text-neon-400" : "text-brand-500"}`} />
                <span className="relative truncate">{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200/80 p-3">{logoutButton}</div>
    </aside>
  );
}

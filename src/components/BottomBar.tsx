"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeTab, tabsFor } from "@/lib/bottomTabs";

/** Bottom bar on phones. The logo's roof slides over the tab you are on. */
export function BottomBar({ role }: { role: string | null }) {
  const pathname = usePathname();
  const tabs = tabsFor(role);
  // The bar answers the tap at once, while the page is still loading.
  const [tapped, setTapped] = useState<{ tab: number; from: string } | null>(null);
  const current = tapped?.from === pathname ? tapped.tab : activeTab(pathname, role);

  return (
    <>
      {/* Keeps the end of the page clear of the bar. */}
      <div aria-hidden className="h-[calc(76px+env(safe-area-inset-bottom))] shrink-0 md:hidden print:hidden" />
      <nav
        aria-label="Main menu"
        className="fixed inset-x-0 bottom-0 z-40 rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(11,42,69,0.12)] md:hidden print:hidden"
      >
        <div className="relative grid h-[68px] grid-cols-5">
          <svg
            aria-hidden
            viewBox="0 0 34 9"
            className="absolute top-[7px] h-[9px] w-[34px] -translate-x-1/2 transition-[left,opacity] duration-300 ease-out"
            style={{ left: `${current * 20 + 10}%`, opacity: tabs[current].raised ? 0 : 1 }}
          >
            <defs>
              <linearGradient id="bar-roof">
                <stop stopColor="#0b56be" />
                <stop offset="1" stopColor="#43d9ec" />
              </linearGradient>
            </defs>
            <path d="M2 7 17 2l15 5" fill="none" stroke="url(#bar-roof)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {tabs.map(({ href, label, icon: Icon, raised }, i) => {
            const active = i === current;
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setTapped({ tab: i, from: pathname })}
                aria-current={active ? "page" : undefined}
                className={`group flex flex-col items-center justify-end gap-1 pb-2 text-[11px] leading-none transition-colors [-webkit-tap-highlight-color:transparent] ${
                  active ? "font-extrabold text-brand-700" : "font-semibold text-slate-500"
                }`}
              >
                {raised ? (
                  <span
                    className={`-mt-6 flex h-[54px] w-[54px] items-center justify-center rounded-full border-[3px] border-white bg-gradient-to-br from-brand-700 to-brand-400 text-white shadow-[0_6px_18px_rgba(20,128,216,0.45)] transition duration-300 group-active:scale-90 ${
                      active ? "scale-105 ring-2 ring-neon-400" : ""
                    }`}
                  >
                    <Icon className="h-6 w-6" strokeWidth={2.4} />
                  </span>
                ) : (
                  <Icon className={`h-6 w-6 transition duration-300 group-active:scale-90 ${active ? "scale-105 fill-brand-100" : ""}`} strokeWidth={active ? 2.3 : 1.9} />
                )}
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

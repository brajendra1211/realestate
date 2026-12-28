"use client";

import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { tabsFor } from "@/lib/bottomTabs";

/** Left end of the header. On phones a tab page shows the city, every other page a back arrow, like the app. */
export function NavbarStart({ role, logo, city }: { role: string | null; logo: React.ReactNode; city: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isTab = pathname === "/" || tabsFor(role).some((t) => t.href === pathname);

  return (
    <div className="flex min-w-0 items-center gap-3 sm:gap-4">
      {!isTab && (
        <button
          type="button"
          aria-label="Back"
          onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          className="-ml-2 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full transition active:scale-90 active:bg-white/10 md:hidden"
        >
          <ArrowLeft className="h-[22px] w-[22px]" />
        </button>
      )}
      {logo}
      <div className={isTab ? "" : "max-md:hidden"}>{city}</div>
    </div>
  );
}

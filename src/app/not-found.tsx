import Link from "next/link";
import { Home, Search } from "lucide-react";

const SHORTCUTS = [
  { href: "/list-property/request", label: "List property" },
  { href: "/projects", label: "New projects" },
  { href: "/register/agent", label: "Become a channel partner" },
  { href: "/login", label: "Log in" },
];

export default function NotFound() {
  return (
    <div className="flex min-h-[78vh] flex-col items-center justify-center px-4 py-14 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/mark-dark.svg" alt="" className="h-24 w-24 rounded-[28px] bg-ink p-4 shadow-lift" />
      <p className="mt-7 font-display text-6xl text-brand-600">404</p>
      <h1 className="mt-2 font-display text-2xl text-ink sm:text-3xl">This page has moved or is gone</h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-slate-600">
        The link may be broken, or the property has been sold and taken off the market.
      </p>
      <div className="mt-7 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="flex h-12 items-center sm:flex-1 justify-center gap-2 rounded-2xl bg-brand-600 text-sm font-bold text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 active:scale-[0.98]"
        >
          <Home className="h-4 w-4" /> Go to Home
        </Link>
        <Link
          href="/properties"
          className="flex h-12 items-center sm:flex-1 justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-ink transition hover:border-brand-600 active:scale-[0.98]"
        >
          <Search className="h-4 w-4" /> Search properties
        </Link>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        {SHORTCUTS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-brand-700 shadow-soft transition hover:bg-brand-50"
          >
            {s.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

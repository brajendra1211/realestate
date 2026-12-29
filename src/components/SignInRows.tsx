import Link from "next/link";
import { ChevronRight, Handshake, House, TrendingUp, UserRound } from "lucide-react";

const ROLES = [
  { href: "/login", title: "Buyer", note: "Find and unlock homes with an OTP", icon: UserRound },
  { href: "/login?as=owner", title: "Property owner", note: "Follow the property you listed", icon: House },
  { href: "/login?as=agent", title: "Channel partner", note: "Requests, listings and your wallet", icon: Handshake },
  { href: "/login?as=investor", title: "Referral partner", note: "Your referrals and earnings", icon: TrendingUp },
];

/** "Log in as": the four kinds of account, for someone who is not signed in. */
export function SignInRows() {
  return (
    <section className="rounded-3xl bg-white p-2 shadow-soft ring-1 ring-slate-200/70">
      <h2 className="px-3 pb-1 pt-3 text-base font-extrabold text-ink">Log in as</h2>
      {ROLES.map(({ href, title, note, icon: Icon }) => (
        <Link key={href} href={href} className="group flex items-center gap-3 rounded-2xl p-3 transition hover:bg-brand-50 active:scale-[0.99]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 transition group-hover:bg-white">
            <Icon className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-ink">{title}</span>
            <span className="block truncate text-xs text-slate-500">{note}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
        </Link>
      ))}
    </section>
  );
}

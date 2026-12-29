import Link from "next/link";
import { redirect } from "next/navigation";
import { ReceiptText, Search } from "lucide-react";
import { auth } from "@/auth";
import { tabsFor } from "@/lib/bottomTabs";
import { SignInRows } from "@/components/SignInRows";

export const metadata = { title: "Activity" };

/** The Activity tab of a visitor. Someone who is signed in goes straight to their own page. */
export default async function ActivityPage() {
  const session = await auth();
  if (session) {
    const role = session.user.role;
    redirect(role === "AGENT" || role === "ADMIN" ? tabsFor(role)[0].href : tabsFor(role)[3].href);
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-8 sm:py-14">
      <div className="mb-6 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-950 bg-grid text-neon-400">
          <ReceiptText className="h-7 w-7" />
        </span>
        <h1 className="font-display mt-4 text-2xl text-ink">Your activity shows up here</h1>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-500">Log in to see the homes you unlocked, your visits and the properties you listed.</p>
      </div>
      <SignInRows />
      <Link href="/properties" className="mt-4 flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold text-brand-700 hover:bg-brand-50">
        <Search className="h-4 w-4" /> Just look around first
      </Link>
    </div>
  );
}

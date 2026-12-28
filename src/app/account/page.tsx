import Link from "next/link";
import { ChevronRight, House, LogOut, Handshake, Trash2 } from "lucide-react";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/format";
import { EXPLORE_MENU, HELP_MENU, menuFor, type MenuGroup } from "@/lib/portalMenu";
import { LogoutButton } from "@/components/LogoutButton";
import { SignInRows } from "@/components/SignInRows";

export const metadata = { title: "Profile", robots: { index: false } };

const ROLE_LABELS: Record<string, string> = {
  AGENT: "Channel partner",
  ADMIN: "Admin",
  SUBADMIN: "Sub-admin",
  OWNER: "Property owner",
  INVESTOR: "Referral partner",
  BUYER: "Buyer",
};

type Stat = { label: string; value: string; href: string };

/** The three numbers under the name: what this person comes back to check. */
async function statsFor(userId: string, role: string): Promise<Stat[]> {
  if (role === "AGENT") {
    const agent = await prisma.agentProfile.findUnique({
      where: { userId },
      select: { walletBalance: true, ratingAvg: true, _count: { select: { listings: true } } },
    });
    if (!agent) return [];
    return [
      { label: "Wallet", value: formatINR(agent.walletBalance), href: "/agent/payments" },
      { label: "Listings", value: String(agent._count.listings), href: "/agent/listings" },
      { label: "Rating", value: agent.ratingAvg ? agent.ratingAvg.toFixed(1) : "New", href: "/agent/profile" },
    ];
  }
  if (role === "OWNER") {
    const [requests, live, enquiries] = await Promise.all([
      prisma.listingRequest.count({ where: { userId, status: { not: "PENDING_PAYMENT" } } }),
      prisma.property.count({ where: { ownerId: userId, approvalStatus: "APPROVED", status: "AVAILABLE" } }),
      prisma.enquiry.count({ where: { property: { ownerId: userId } } }),
    ]);
    return [
      { label: "Requests", value: String(requests), href: "/dashboard" },
      { label: "Live homes", value: String(live), href: "/dashboard" },
      { label: "Enquiries", value: String(enquiries), href: "/dashboard/enquiries" },
    ];
  }
  if (role === "BUYER") {
    const [saved, savedShop, unlocked, visits] = await Promise.all([
      prisma.savedProperty.count({ where: { userId } }),
      prisma.savedAgentListing.count({ where: { userId } }),
      prisma.propertyUnlock.count({ where: { buyerId: userId } }),
      prisma.visitAppointment.count({ where: { buyerId: userId } }),
    ]);
    return [
      { label: "Saved", value: String(saved + savedShop), href: "/buyer/dashboard#saved" },
      { label: "Unlocked", value: String(unlocked), href: "/buyer/dashboard" },
      { label: "Visits", value: String(visits), href: "/buyer/dashboard" },
    ];
  }
  return [];
}

export default async function AccountPage() {
  const session = await auth();
  const role = session?.user.role ?? null;
  const [user, stats] = session
    ? await Promise.all([
        prisma.user.findUnique({
          where: { id: session.user.id },
          select: { name: true, phone: true, email: true, identity: { select: { logoUrl: true } } },
        }),
        statsFor(session.user.id, session.user.role),
      ])
    : [null, []];
  const name = user?.name ?? session?.user.name ?? "";
  const photo = user?.identity?.logoUrl;

  return (
    <div className="pb-6 md:pb-16">
      <header className="relative overflow-hidden rounded-b-[32px] bg-brand-950 bg-grid text-white">
        {/* The logo's roof, drawn large behind the name. */}
        <svg aria-hidden viewBox="0 0 400 200" className="absolute -right-10 bottom-0 h-full text-neon-400/15" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 170 200 40l180 130M90 200v-70M310 200v-70M160 200v-60h80v60" />
        </svg>
        <div className="relative mx-auto max-w-5xl px-4 pb-8 pt-7 sm:px-6 sm:pb-10 sm:pt-10">
          {role ? (
            <>
              <div className="flex items-center gap-4">
                <span className="flex h-[76px] w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-brand-700 to-brand-400 text-3xl font-extrabold ring-2 ring-neon-400 ring-offset-4 ring-offset-brand-950">
                  {photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    name.charAt(0).toUpperCase() || "P"
                  )}
                </span>
                <div className="min-w-0">
                  <h1 className="font-display line-clamp-2 text-2xl leading-tight sm:text-3xl">{name}</h1>
                  <p className="mt-0.5 truncate text-sm text-brand-200">{user?.phone ?? user?.email}</p>
                  <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold">
                    <span className="h-1.5 w-1.5 rounded-full bg-neon-400" /> {ROLE_LABELS[role] ?? role}
                  </span>
                </div>
              </div>
              {stats.length > 0 && (
                <div className="mt-6 grid max-w-xl grid-cols-3 divide-x divide-white/10 rounded-2xl bg-white/[0.07] py-3 ring-1 ring-white/10">
                  {stats.map((s) => (
                    <Link key={s.label} href={s.href} className="px-3 text-center transition hover:text-neon-300">
                      <span className="block truncate text-lg font-extrabold tabular-nums sm:text-xl">{s.value}</span>
                      <span className="block text-xs text-brand-200">{s.label}</span>
                    </Link>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <h1 className="font-display text-3xl sm:text-4xl">Welcome</h1>
              <p className="mt-2 max-w-md text-sm text-brand-200 sm:text-base">Log in to unlock homes, list a property or run your partner shop.</p>
            </>
          )}
        </div>
      </header>

      <div className="mx-auto mt-5 max-w-5xl gap-4 px-4 sm:px-6 md:columns-2 [&>*]:mb-4 [&>*]:break-inside-avoid">
        {role ? (
          menuFor(role).map((group) => <Tiles key={group.title} group={group} />)
        ) : (
          <>
            <SignInRows />
            <section className="rounded-3xl bg-white p-2 shadow-soft ring-1 ring-slate-200/70">
              <h2 className="px-3 pb-1 pt-3 text-base font-extrabold text-ink">New here?</h2>
              <NewHere href="/list-property/request" title="List your property" note="Checked on site by a partner" icon={<House className="h-5 w-5" />} />
              <NewHere href="/register/agent" title="Become a channel partner" note="Register your shop and get leads" icon={<Handshake className="h-5 w-5" />} />
            </section>
          </>
        )}
        {role !== "ADMIN" && <Tiles group={EXPLORE_MENU} />}
        <Tiles group={HELP_MENU} />
      </div>

      {role && (
        <div className="mx-auto mt-5 flex max-w-5xl flex-col items-center gap-2 px-4 sm:px-6">
          <LogoutButton className="flex w-full max-w-sm cursor-pointer items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-sm font-bold text-ink shadow-soft ring-1 ring-slate-200/70 transition hover:text-brand-700 active:scale-[0.99]">
            <LogOut className="h-4 w-4" /> Log out
          </LogoutButton>
          {role !== "ADMIN" && (
            <Link href="/account-deletion" className="inline-flex items-center gap-1.5 py-2 text-xs font-semibold text-rose-600 hover:underline">
              <Trash2 className="h-3.5 w-3.5" /> Delete my account
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

/** A titled card with one tile per page. */
function Tiles({ group }: { group: MenuGroup }) {
  return (
    <section className="rounded-3xl bg-white p-4 shadow-soft ring-1 ring-slate-200/70">
      <h2 className="mb-2 px-1 text-base font-extrabold text-ink">{group.title}</h2>
      <div className="grid grid-cols-4 gap-x-1 gap-y-2">
        {group.items.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="group flex flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 text-center transition active:scale-95">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 transition duration-200 group-hover:-translate-y-0.5 group-hover:bg-brand-950 group-hover:text-neon-400">
              <Icon className="h-[22px] w-[22px]" />
            </span>
            <span className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-600">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function NewHere({ href, title, note, icon }: { href: string; title: string; note: string; icon: React.ReactNode }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl p-3 transition hover:bg-brand-50 active:scale-[0.99]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 transition group-hover:bg-white">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{title}</span>
        <span className="block truncate text-xs text-slate-500">{note}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
    </Link>
  );
}

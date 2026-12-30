import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { PropertyCard } from "@/components/PropertyCard";
import { PropertyCode } from "@/components/PropertyCode";
import { canSwitchAgent } from "@/lib/agentSwitch";
import { getAppointmentsForBuyer } from "@/lib/appointment";
import { getRingsRemainingToday } from "@/lib/propertyRing";
import { buzzerFor, partnerOfBuyer } from "@/lib/buyerInterest";
import { YourPartnerCard } from "@/components/YourPartnerCard";
import {
  updateBuyerProfile,
  toggleSavedProperty,
  toggleSavedAgentListing,
  switchAgentAction,
  markNoShowAction,
  ringPropertyAction,
  ringAgentListingAction,
} from "../actions";
import { SmartInput } from "@/components/forms/FormKit";
import { getSiteSettings } from "@/lib/site-settings";

type SearchParams = Promise<{
  saved?: string;
  error?: string;
  switchSaved?: string;
  switchError?: string;
  appointmentError?: string;
  rang?: string;
  ringError?: string;
}>;

const SWITCH_ERROR_MESSAGES: Record<string, string> = {
  reasonRequired: "A reason is required before you can switch channel partners.",
  dailyLimitReached: "You've reached the daily limit of 3 channel partner switches.",
  cooldown: "Please wait before switching again — there's a cooldown between switches.",
  noPhone: "Add a phone number to your profile before switching channel partners.",
};

const RING_ERROR_MESSAGES: Record<string, string> = {
  notSaved: "Save this property first, then you can ring its channel partner.",
  noChannelPartner: "No channel partner is attached to this property yet.",
  quietHours: "Partners are not rung between 11 pm and 7 am. Please ring again in the morning.",
  dailyLimitReached: "You've used both rings for this property today. Try again tomorrow.",
  hasPartner: "You already have a partner. Please ask them about this property too.",
};

const APPOINTMENT_ERROR_MESSAGES: Record<string, string> = {
  notScheduled: "This visit isn't awaiting a no-show report.",
  notYetDue: "The scheduled time hasn't passed yet.",
  noLocation: "This visit has no property location on file, so it can't be escalated.",
};

export default async function BuyerDashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const [session, { unlockPassAmount }] = await Promise.all([auth(), getSiteSettings()]);
  if (!session) redirect("/buyer/login");
  if (session.user.role !== "BUYER") redirect("/dashboard");

  const { saved, error, switchSaved, switchError, appointmentError, rang, ringError } =
    await searchParams;

  const [
    user,
    savedProperties,
    savedAgentListings,
    enquiries,
    currentDispatch,
    switchGate,
    appointments,
    unlockedProperties,
    verifiedVisits,
    shopUnlocks,
  ] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: session.user.id } }),
    prisma.savedProperty.findMany({
      where: { userId: session.user.id },
      include: {
        property: {
          include: {
            images: { orderBy: { order: "asc" }, take: 1 },
            owner: { select: { agentProfile: { select: { id: true } } } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.savedAgentListing.findMany({
      where: { userId: session.user.id },
      include: {
        agentListing: {
          include: {
            images: { orderBy: { order: "asc" }, take: 1 },
            masterProperty: { select: { masterId: true, city: true, locality: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.enquiry.findMany({
      where: { buyerId: session.user.id },
      include: { property: { select: { title: true, slug: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.dispatchRequest.findFirst({
      where: { buyerId: session.user.id, status: "MATCHED" },
      include: { acceptedAgent: { select: { id: true, agentCode: true, shopName: true } } },
      orderBy: { acceptedAt: "desc" },
    }),
    (async () => {
      const buyer = await prisma.user.findUnique({ where: { id: session.user.id }, select: { phone: true } });
      return buyer?.phone ? canSwitchAgent(buyer.phone) : null;
    })(),
    getAppointmentsForBuyer(session.user.id),
    prisma.propertyUnlock.findMany({
      where: { buyerId: session.user.id },
      include: {
        agentListing: { select: { id: true, slug: true, title: true, exactAddress: true, price: true, masterProperty: { select: { masterId: true } } } },
        assignedAgent: { include: { user: { select: { name: true, phone: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.directPropertyVisit.findMany({
      where: { buyerId: session.user.id },
      include: {
        agentListing: { select: { id: true, slug: true, title: true, masterProperty: { select: { masterId: true } } } },
        antiBypassAgreements: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.agentShopUnlock.findMany({
      where: { buyerId: session.user.id },
      include: {
        agent: { include: { user: { select: { name: true, phone: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  // The buyer's one partner (or the buzz still looking for one), whichever property it came from.
  const myBuzz = await partnerOfBuyer(session.user.id);

  // Property (website self-listing) saves and AgentListing (channel-partner
  // marketplace) saves live in two separate tables (see /properties's merge
  // comment) — flattened into one shape here so the "Saved properties"
  // section below can render both kinds of save in a single grid, same as
  // the merged browse page, instead of a buyer needing to know which list
  // a given save belongs to.
  const savedCards = await Promise.all([
    ...savedProperties.map(async ({ property }) => {
      const agentId = property.owner.agentProfile?.id ?? null;
      const ringsRemainingToday = agentId
        ? await getRingsRemainingToday(session.user.id, property.id)
        : 0;
      return {
        card: { ...property, detailHref: `/properties/${property.slug}` },
        kind: "property" as const,
        id: property.id,
        canRing: agentId !== null && !myBuzz,
        ringsRemainingToday,
      };
    }),
    ...savedAgentListings.map(async ({ agentListing }) => {
      return {
        card: {
          slug: agentListing.slug,
          title: agentListing.title,
          city: agentListing.masterProperty.city,
          locality: agentListing.masterProperty.locality,
          price: agentListing.price,
          listingType: agentListing.listingType,
          propertyType: agentListing.propertyType,
          condition: null,
          bedrooms: agentListing.bedrooms,
          bathrooms: agentListing.bathrooms,
          areaSqft: agentListing.areaSqft,
          images: agentListing.images,
          detailHref: `/listings/${agentListing.slug}`,
          propertyCode: agentListing.masterProperty.masterId,
        },
        kind: "agentListing" as const,
        id: agentListing.id,
        canRing: (await buzzerFor(session.user, agentListing)).canBuzz,
        ringsRemainingToday: null,
      };
    }),
  ]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="font-display text-2xl text-ink sm:text-3xl">My activity</h1>
      <p className="mt-1 text-sm text-slate-500">Your visits, unlocked homes, saved homes and enquiries.</p>

      {currentDispatch?.acceptedAgent && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Your current channel partner</h2>
          <p className="mt-1 text-sm text-slate-600">
            {currentDispatch.acceptedAgent.agentCode}
            {currentDispatch.acceptedAgent.shopName && ` — ${currentDispatch.acceptedAgent.shopName}`}
          </p>

          {switchSaved === "1" && (
            <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
              Switch request submitted.
            </p>
          )}
          {switchError && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {SWITCH_ERROR_MESSAGES[switchError] ?? "Something went wrong. Try again."}
            </p>
          )}

          {switchGate && !switchGate.allowed ? (
            <p className="mt-3 text-xs text-slate-400">
              {switchGate.reason === "dailyLimitReached"
                ? "You've used all 3 switches allowed today."
                : `You can switch again after ${switchGate.nextAllowedAt?.toLocaleTimeString("en-IN")}.`}
            </p>
          ) : (
            <form action={switchAgentAction} className="mt-3 space-y-3">
              <input type="hidden" name="fromAgentId" value={currentDispatch.acceptedAgent.id} />
              <input type="hidden" name="latitude" value={currentDispatch.latitude} />
              <input type="hidden" name="longitude" value={currentDispatch.longitude} />
              <div>
                <label className="text-xs font-medium text-slate-500">Reason (required)</label>
                <select
                  name="reason"
                  required
                  defaultValue=""
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                >
                  <option value="" disabled>
                    Select a reason
                  </option>
                  <option value="Unresponsive">Channel Partner unresponsive</option>
                  <option value="No-show">Channel Partner didn&apos;t show up</option>
                  <option value="Unprofessional">Unprofessional behavior</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-500">
                <input type="checkbox" name="isComplaint" />
                File this as a formal complaint (counts toward the agent&apos;s 3-strike record)
              </label>
              <button
                type="submit"
                className="rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                Switch agent
              </button>
            </form>
          )}
        </div>
      )}

      {appointments.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-slate-900">Scheduled visits</h2>
          {appointmentError && (
            <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {APPOINTMENT_ERROR_MESSAGES[appointmentError] ?? "Something went wrong. Try again."}
            </p>
          )}
          <div className="mt-3 space-y-3">
            {appointments.map((appt) => (
              <div key={appt.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">
                    {appt.agent.agentCode}
                    {appt.masterProperty && ` · ${appt.masterProperty.masterId}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {appt.scheduledAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} ·{" "}
                    <span className="inline-block lowercase first-letter:uppercase">{appt.status.replace(/_/g, " ")}</span>
                  </p>
                </div>
                {appt.status === "SCHEDULED" && appt.isDue && (
                  <form action={markNoShowAction}>
                    <input type="hidden" name="appointmentId" value={appt.id} />
                    <button type="submit" className="text-xs font-medium text-red-600 hover:underline">
                      Agent didn&apos;t show
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unlocked Properties with 24-hour protection & 1-time switch */}
      <div className="mt-10 scroll-mt-20">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Unlocked Properties ({unlockedProperties.length})
          </h2>
          <p className="text-xs text-slate-500">
            Pay ₹{unlockPassAmount} once and every property and partner shop opens for you.
          </p>
        </div>

        {unlockedProperties.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
            No properties unlocked yet. Pay ₹{unlockPassAmount} once on any property to open them all.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {unlockedProperties.map((u) => (
              <div key={u.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/listings/${u.agentListing.slug}`}
                      className="font-bold text-blue-600 hover:underline"
                    >
                      {u.agentListing.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Exact Address: <span className="font-medium text-slate-900">{u.agentListing.exactAddress}</span>
                    </p>
                    {u.assignedAgent && (
                      <p className="mt-0.5 text-xs text-slate-500">
                        Assigned Agent: {u.assignedAgent.user.name} ({u.assignedAgent.agentCode}) · Phone:{" "}
                        {u.assignedAgent.user.phone || "In App"}
                      </p>
                    )}
                    <PropertyCode code={u.agentListing.masterProperty.masterId} className="mt-2" />
                  </div>
                    <div className="text-xs sm:text-right">
                      <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                        ✓ Unlocked
                      </span>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {u.createdAt.toLocaleDateString("en-IN")}
                      </p>
                      {u.switchedAgent ? (
                        <p className="mt-0.5 text-[11px] text-slate-400">1-Time Free Switch Used</p>
                      ) : (
                        <p className="mt-0.5 text-[11px] text-blue-600">1-Time Free Switch Available</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* QR Shop Unlocks Payment History */}
        {shopUnlocks.length > 0 && (
          <div className="mt-10 scroll-mt-20">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Channel Partner Shop Unlocks ({shopUnlocks.length})
              </h2>
              <p className="text-xs text-slate-500">
                Scan fee paid to access verified partner profile & direct listings.
              </p>
            </div>
            <div className="mt-3 space-y-3">
              {shopUnlocks.map((s) => (
                <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {s.agent.user.name} ({s.agent.shopName || "Channel Partner"})
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Partner Phone: {s.agent.user.phone || "In App"}
                      </p>
                      {s.razorpayPaymentId && (
                        <p className="mt-0.5 text-[10px] text-slate-400 font-mono">
                          Payment ID: {s.razorpayPaymentId}
                        </p>
                      )}
                    </div>
                    <div className="text-xs sm:text-right">
                      <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-semibold text-purple-700">
                        ✓ ₹{s.amount} Paid
                      </span>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {s.createdAt.toLocaleDateString("en-IN")}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Verified Site Visits & Anti-Bypass Agreements */}
      {verifiedVisits.length > 0 && (
        <div className="mt-10 scroll-mt-20">
          <h2 className="text-lg font-semibold text-slate-900">
            Verified Physical Site Visits ({verifiedVisits.length})
          </h2>
          <p className="text-xs text-slate-500">
            GPS and OTP verified on-site visits with active Platform Anti-Bypass Legal Protection.
          </p>

          <div className="mt-3 space-y-3">
            {verifiedVisits.map((v) => (
              <div key={v.id} className="rounded-2xl border border-emerald-200 bg-emerald-50/30 p-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{v.agentListing.title}</p>
                    <p className="text-xs text-slate-500">
                      Visited: {v.createdAt.toLocaleDateString("en-IN")} · GPS: {v.latitude ?? "N/A"}, {v.longitude ?? "N/A"}
                    </p>
                    <PropertyCode code={v.agentListing.masterProperty.masterId} className="mt-2" />
                  </div>
                  <div className="text-xs sm:text-right">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      {v.otpVerified ? "✓ OTP Verified" : "Pending OTP"}
                    </span>
                    {v.antiBypassAgreements[0] && (
                      <p className="mt-1 text-[11px] font-medium text-emerald-700">
                        Deed #{v.antiBypassAgreements[0].id.slice(0, 8)} Active
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div id="saved" className="mt-10 scroll-mt-20">
        <h2 className="text-lg font-semibold text-slate-900">
          Saved properties ({savedCards.length})
        </h2>
        {rang && (
          <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Ring sent to the channel partner.
          </p>
        )}
        {ringError && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {RING_ERROR_MESSAGES[ringError] ?? (ringError.includes(" ") ? ringError : "Something went wrong. Try again.")}
          </p>
        )}
        {myBuzz && <YourPartnerCard buzz={myBuzz} className="mt-3 max-w-md" />}
        {savedCards.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
            Nothing saved yet —{" "}
            <Link href="/properties" className="text-blue-600 hover:underline">
              browse properties
            </Link>{" "}
            and tap the heart icon to save one.
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {savedCards.map(({ card, kind, id, canRing, ringsRemainingToday }) => {
              const idFieldName = kind === "property" ? "propertyId" : "agentListingId";
              const unsaveAction = kind === "property" ? toggleSavedProperty : toggleSavedAgentListing;
              const ringAction = kind === "property" ? ringPropertyAction : ringAgentListingAction;
              return (
                <div key={card.detailHref} className="relative flex flex-col">
                  <PropertyCard property={card} />
                  <form action={unsaveAction} className="absolute right-3 top-12">
                    <input type="hidden" name={idFieldName} value={id} />
                    <input type="hidden" name="redirectTo" value="/buyer/dashboard" />
                    <button
                      type="submit"
                      aria-label="Remove from saved"
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/90 text-lg text-red-500 shadow-sm transition hover:bg-white active:scale-90"
                    >
                      ♥
                    </button>
                  </form>
                  {canRing && (
                    <form action={ringAction} className="mt-2">
                      <input type="hidden" name={idFieldName} value={id} />
                      <button
                        type="submit"
                        disabled={ringsRemainingToday === 0}
                        className="w-full cursor-pointer rounded-xl bg-blue-600 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {ringsRemainingToday === null
                          ? "Buzzer: ring partners"
                          : ringsRemainingToday > 0
                            ? `Ring partner (${ringsRemainingToday} left today)`
                            : "Ring used for today"}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-10 mb-4">
        <h2 className="text-lg font-semibold text-slate-900">My enquiries ({enquiries.length})</h2>
        {enquiries.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
            No enquiries sent yet.
          </p>
        ) : (
          <div className="mt-4 space-y-2">
            {enquiries.map((enquiry) => (
              <div key={enquiry.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                {enquiry.property ? (
                  <Link
                    href={`/properties/${enquiry.property.slug}`}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    {enquiry.property.title}
                  </Link>
                ) : (
                  <p className="font-medium text-slate-800">General enquiry</p>
                )}
                {enquiry.message && <p className="mt-1 text-slate-500">{enquiry.message}</p>}
                <p className="mt-1 text-xs text-slate-400">
                  {enquiry.createdAt.toLocaleDateString("en-IN")}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div id="profile" className="mt-10 scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-slate-900">My profile</h2>
        {saved === "1" && (
          <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">Saved.</p>
        )}
        {error === "invalidPhone" && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Enter a valid 10-digit mobile number (starting with 6, 7, 8 or 9).
          </p>
        )}
        {error === "email" && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            That email is already used by another account.
          </p>
        )}
        <form action={updateBuyerProfile} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="text-xs font-medium text-slate-500">Name</label>
            <input
              type="text"
              name="name"
              defaultValue={user.name}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Phone</label>
            <SmartInput kind="mobile"
              name="phone"
              defaultValue={user.phone ?? undefined}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500">Email</label>
            <input
              type="email"
              name="email"
              defaultValue={user.email ?? undefined}
              suppressHydrationWarning
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <button
              type="submit"
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Save profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

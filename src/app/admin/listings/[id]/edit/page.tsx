import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { EditAgentListingForm } from "./EditAgentListingForm";
import { attachPartnerAction, detachPartnerAction } from "../../actions";

type SP = Promise<{ saved?: string; error?: string }>;

export default async function AdminEditAgentListingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");

  const { id } = await params;
  const { saved, error } = await searchParams;
  const l = await prisma.agentListing.findUnique({
    where: { id },
    include: {
      masterProperty: { select: { masterId: true, city: true, locality: true } },
      agent: { select: { agentCode: true, user: { select: { name: true } } } },
      attachedAgents: { orderBy: { createdAt: "asc" }, include: { agent: { select: { id: true, agentCode: true, shopName: true, user: { select: { name: true, phone: true } } } } } },
    },
  });
  if (!l) notFound();
  const [agents, buzzes] = await Promise.all([
    prisma.agentProfile.findMany({ where: { status: "APPROVED" }, select: { id: true, agentCode: true, shopName: true, user: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 500 }),
    prisma.buyerInterest.findMany({
      where: { agentListingId: l.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      include: { acceptances: { include: { agent: { select: { agentCode: true, user: { select: { name: true } } } } } } },
    }),
  ]);
  const requesters = await prisma.user.findMany({ where: { id: { in: buzzes.map((b) => b.buyerId) } }, select: { id: true, name: true, phone: true } });

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8 lg:p-10 space-y-5 font-sans">
      <div className="flex items-center gap-2 text-xs font-bold">
        <Link href="/admin/properties" className="text-blue-600 hover:underline">
          ← All properties
        </Link>
      </div>
      <div>
        <h1 className="text-2xl font-black text-slate-900">Edit listing</h1>
        <p className="mt-1 text-xs text-slate-500">
          {l.masterProperty.masterId} · {l.masterProperty.locality ? `${l.masterProperty.locality}, ` : ""}
          {l.masterProperty.city}
          {l.agent ? ` · Partner: ${l.agent.user.name}${l.agent.agentCode ? ` (${l.agent.agentCode})` : ""}` : l.source === "CUSTOMER_GOLD" ? " · Gold customer listing" : ""}
        </p>
        <Link href={`/listings/${l.slug}`} target="_blank" className="mt-1 inline-block text-xs font-bold text-blue-600 hover:underline">
          Live view →
        </Link>
      </div>
      {saved && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">Saved.</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="max-w-4xl space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Partners on this property</h2>
          <p className="mt-0.5 text-xs text-slate-500">The partner who listed it, and partners attached to it (they accepted a buzzer, or you attached them).</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li className="flex items-center gap-2">
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">Listed by</span>
              <span className="font-semibold text-slate-800">{l.agent ? `${l.agent.user.name}${l.agent.agentCode ? ` (${l.agent.agentCode})` : ""}` : l.source === "CUSTOMER_GOLD" ? "Customer (Gold listing, no partner)" : "—"}</span>
            </li>
            {l.attachedAgents.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">Attached · {a.source === "ADMIN" ? "by admin" : "buzzer"}</span>
                <span className="font-semibold text-slate-800">{a.agent.user.name}{a.agent.agentCode ? ` (${a.agent.agentCode})` : ""}</span>
                <span className="text-xs text-slate-400">{a.agent.user.phone}</span>
                <form action={detachPartnerAction} className="ml-auto">
                  <input type="hidden" name="id" value={l.id} />
                  <input type="hidden" name="agentId" value={a.agent.id} />
                  <button type="submit" className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100">Remove</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={attachPartnerAction} className="mt-4 flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={l.id} />
            <select name="agentId" required defaultValue="" className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700">
              <option value="" disabled>Attach a partner…</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>{a.user.name} {a.agentCode ? `(${a.agentCode})` : a.shopName ? `(${a.shopName})` : ""}</option>
              ))}
            </select>
            <button type="submit" className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800">Attach</button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Buzzer history</h2>
          {buzzes.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">Nobody has rung the buzzer for this property yet.</p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs text-slate-600">
              {buzzes.map((b) => {
                const who = requesters.find((r) => r.id === b.buyerId);
                return (
                  <li key={b.id} className="rounded-lg bg-slate-50 px-3 py-2">
                    <span className="font-bold text-slate-800">{b.requesterRole === "OWNER" ? "Owner" : "Buyer"} {who?.name ?? ""}</span> {who?.phone ? `(${who.phone})` : ""} ·{" "}
                    {b.createdAt.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} · {b.status} · {b.buzzCount} partner buzz{b.buzzCount === 1 ? "" : "es"}
                    {b.rebuzzCount > 0 ? ` · rung again ${b.rebuzzCount}×` : ""}
                    {b.acceptances.length > 0 && <> · accepted by <span className="font-semibold text-emerald-700">{b.acceptances.map((a) => a.agent.agentCode ?? a.agent.user.name).join(", ")}</span></>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <EditAgentListingForm
          listing={{
            id: l.id,
            title: l.title,
            description: l.description,
            exactAddress: l.exactAddress,
            price: l.price,
            listingType: l.listingType,
            propertyType: l.propertyType,
            approvalStatus: l.approvalStatus,
            isDelisted: l.isDelisted,
            statusNote: l.statusNote,
            amenities: l.amenities,
            videoUrl: l.videoUrl,
            saved: JSON.parse(JSON.stringify(l)) as Record<string, unknown>,
          }}
        />
      </div>
    </div>
  );
}

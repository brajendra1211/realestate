import MoneyInput from "@/components/MoneyInput";
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/format";
import { PropertyCode } from "@/components/PropertyCode";
import { approveProperty, rejectProperty } from "@/app/admin/actions";
import { deleteProperty } from "@/app/dashboard/actions";
import { deleteAgentListingAction, setAgentListingStateAction } from "@/app/admin/listings/actions";
import { assignPropertyAgentAction } from "./actions";
import { ConfirmForm, ReasonForm } from "./ConfirmForm";

const PAGE_SIZE = 30;

const APPROVAL_STYLES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  "NOT PAID": "bg-amber-50 text-amber-800 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  REJECTED: "bg-red-50 text-red-800 border-red-200",
};

// Who added the listing. Properties come from the website/admin forms, AgentListings from the partner app,
// the owner link flow and customer Gold self-listings — all of them are shown here.
const ORIGINS: Record<string, string> = {
  admin: "Admin / Sub-admin",
  owner_web: "Owner (website)",
  partner_web: "Partner (website)",
  owner_link: "Owner (via partner link)",
  partner_app: "Partner (app)",
  gold: "Customer (Gold)",
};

const PROPERTY_TYPES = ["APARTMENT", "PENTHOUSE", "DUPLEX", "VILLA", "INDEPENDENT_HOUSE", "PLOT", "COMMERCIAL", "OFFICE", "SHOP", "WAREHOUSE", "BUILDER_FLOOR", "FARM_HOUSE", "LAND", "COMMERCIAL_PLOT", "CAFE_RESTAURANT", "PG", "BUSINESS_SETUP"] as const;

type SP = Record<string, string | undefined>;

const smallBtn = "rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition";
const rejectBtn = `${smallBtn} border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100`;
const delistBtn = `${smallBtn} border-slate-200 bg-white text-slate-600 hover:bg-slate-50`;

type Row = {
  key: string;
  kind: "property" | "agentListing";
  id: string;
  slug: string;
  /** Website properties have none. */
  propertyCode?: string;
  title: string;
  listingType: "SALE" | "RENT";
  propertyType: string;
  price: number;
  bedrooms: number | null;
  areaSqft: number | null;
  city: string;
  locality: string | null;
  approvalStatus: string;
  state: "AVAILABLE" | "SOLD" | "RENTED" | "DELISTED";
  image: string | null;
  createdAt: Date;
  origin: string;
  by: string;
  byDetail: string;
  assignedAgentId: string | null;
  canAssign: boolean;
  /** Partners on this property: who listed it and who is attached to it. */
  partnerLine: string;
  buzzes: number;
};

function pickEnum<T extends string>(value: string | undefined, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === value);
}

function num(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value.replace(/[, ]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export default async function AdminPropertiesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const session = await auth();
  if (!session || session.user.role !== "ADMIN") redirect("/login");

  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const origin = pickEnum(sp.origin, Object.keys(ORIGINS) as (keyof typeof ORIGINS)[]);
  const listingType = pickEnum(sp.type, ["SALE", "RENT"] as const);
  const propertyType = pickEnum(sp.ptype, PROPERTY_TYPES);
  const approval = pickEnum(sp.approval, ["PENDING", "APPROVED", "REJECTED"] as const);
  const state = pickEnum(sp.state, ["AVAILABLE", "SOLD", "RENTED", "DELISTED"] as const);
  const city = (sp.city ?? "").trim();
  const bhk = num(sp.bhk);
  const minPrice = num(sp.min);
  const maxPrice = num(sp.max);
  const sort = pickEnum(sp.sort, ["new", "old", "low", "high"] as const) ?? "new";
  const page = Math.max(1, Math.floor(num(sp.page) ?? 1));

  // ---- Property (website / admin forms) ----
  const propertyAnd: Prisma.PropertyWhereInput[] = [];
  if (origin === "admin") propertyAnd.push({ owner: { role: { in: ["ADMIN", "SUBADMIN"] } } });
  if (origin === "owner_web") propertyAnd.push({ owner: { role: "OWNER" } });
  if (origin === "partner_web") propertyAnd.push({ owner: { role: "AGENT" } });
  if (listingType) propertyAnd.push({ listingType });
  if (propertyType) propertyAnd.push({ propertyType });
  if (approval) propertyAnd.push({ approvalStatus: approval });
  if (state && state !== "DELISTED") propertyAnd.push({ status: state });
  if (city) propertyAnd.push({ city: { contains: city } });
  if (bhk !== undefined) propertyAnd.push(bhk >= 5 ? { bedrooms: { gte: 5 } } : { bedrooms: bhk });
  if (minPrice !== undefined) propertyAnd.push({ price: { gte: minPrice } });
  if (maxPrice !== undefined) propertyAnd.push({ price: { lte: maxPrice } });
  if (q) {
    propertyAnd.push({
      OR: [
        { title: { contains: q } },
        { slug: { contains: q } },
        { city: { contains: q } },
        { locality: { contains: q } },
        { contactPhone: { contains: q } },
        { owner: { name: { contains: q } } },
        { owner: { email: { contains: q } } },
        { owner: { phone: { contains: q } } },
      ],
    });
  }
  // These origins / states only exist among AgentListings
  const skipProperties = origin === "owner_link" || origin === "partner_app" || origin === "gold" || state === "DELISTED";

  // ---- AgentListing (partner app, owner link, Gold customer) ----
  const listingAnd: Prisma.AgentListingWhereInput[] = [];
  if (origin === "gold") listingAnd.push({ source: "CUSTOMER_GOLD" });
  if (origin === "owner_link") listingAnd.push({ source: "AGENT", listingRequest: { isNot: null } });
  if (origin === "partner_app") listingAnd.push({ source: "AGENT", listingRequest: { is: null } });
  if (listingType) listingAnd.push({ listingType });
  if (propertyType) listingAnd.push({ propertyType });
  if (approval) listingAnd.push({ approvalStatus: approval });
  if (state === "DELISTED") listingAnd.push({ isDelisted: true });
  if (state === "AVAILABLE") listingAnd.push({ isDelisted: false });
  if (city) listingAnd.push({ masterProperty: { city: { contains: city } } });
  if (bhk !== undefined) listingAnd.push(bhk >= 5 ? { bedrooms: { gte: 5 } } : { bedrooms: bhk });
  if (minPrice !== undefined) listingAnd.push({ price: { gte: minPrice } });
  if (maxPrice !== undefined) listingAnd.push({ price: { lte: maxPrice } });
  if (q) {
    listingAnd.push({
      OR: [
        { title: { contains: q } },
        { slug: { contains: q } },
        { exactAddress: { contains: q } },
        { masterProperty: { masterId: { contains: q } } },
        { masterProperty: { city: { contains: q } } },
        { masterProperty: { locality: { contains: q } } },
        { agent: { agentCode: { contains: q } } },
        { agent: { shopName: { contains: q } } },
        { agent: { user: { name: { contains: q } } } },
        { agent: { user: { phone: { contains: q } } } },
      ],
    });
  }
  // Properties that are sold / rented, or only on the website forms, never exist as AgentListings
  const skipListings = origin === "admin" || origin === "owner_web" || origin === "partner_web" || state === "SOLD" || state === "RENTED";

  const propertyWhere: Prisma.PropertyWhereInput = { AND: propertyAnd };
  const listingWhere: Prisma.AgentListingWhereInput = { AND: listingAnd };
  const propertyOrder: Prisma.PropertyOrderByWithRelationInput =
    sort === "old" ? { createdAt: "asc" } : sort === "low" ? { price: "asc" } : sort === "high" ? { price: "desc" } : { createdAt: "desc" };
  const listingOrder: Prisma.AgentListingOrderByWithRelationInput = propertyOrder as Prisma.AgentListingOrderByWithRelationInput;
  const take = page * PAGE_SIZE;

  const [propertyCount, listingCount, properties, listings, agents] = await Promise.all([
    skipProperties ? 0 : prisma.property.count({ where: propertyWhere }),
    skipListings ? 0 : prisma.agentListing.count({ where: listingWhere }),
    skipProperties
      ? []
      : prisma.property.findMany({
          where: propertyWhere,
          include: {
            owner: { select: { name: true, email: true, role: true } },
            images: { orderBy: { order: "asc" }, take: 1 },
            assignedAgent: { select: { id: true, agentCode: true, shopName: true, user: { select: { name: true } } } },
          },
          orderBy: [propertyOrder, { id: "asc" }],
          take,
        }),
    skipListings
      ? []
      : prisma.agentListing.findMany({
          where: listingWhere,
          include: {
            masterProperty: { select: { masterId: true, city: true, locality: true } },
            images: { orderBy: { order: "asc" }, take: 1 },
            agent: { select: { agentCode: true, shopName: true, user: { select: { name: true, phone: true } } } },
            listingRequest: { select: { id: true, ownerName: true, ownerPhone: true } },
            attachedAgents: { select: { agent: { select: { agentCode: true, user: { select: { name: true } } } } } },
          },
          orderBy: [listingOrder, { id: "asc" }],
          take,
        }),
    prisma.agentProfile.findMany({
      where: { status: "APPROVED" },
      select: { id: true, agentCode: true, shopName: true, user: { select: { name: true } } },
      orderBy: { agentCode: "asc" },
    }),
  ]);

  const buzzCounts = new Map(
    (await prisma.buyerInterest.groupBy({ by: ["agentListingId"], where: { agentListingId: { in: listings.map((l) => l.id) } }, _count: { _all: true } })).map((g) => [g.agentListingId, g._count._all]),
  );

  const rows: Row[] = [
    ...properties.map((p): Row => {
      const role = p.owner.role;
      const o = role === "ADMIN" || role === "SUBADMIN" ? "admin" : role === "OWNER" ? "owner_web" : "partner_web";
      return {
        key: `p-${p.id}`,
        kind: "property",
        id: p.id,
        slug: p.slug,
        title: p.title,
        listingType: p.listingType,
        propertyType: p.propertyType,
        price: p.price,
        bedrooms: p.bedrooms,
        areaSqft: p.areaSqft,
        city: p.city,
        locality: p.locality,
        approvalStatus: p.approvalStatus,
        state: p.status,
        image: p.images[0]?.url ?? null,
        createdAt: p.createdAt,
        origin: o,
        by: p.owner.name,
        byDetail: `${p.owner.email} (${role})`,
        assignedAgentId: p.assignedAgent?.id ?? null,
        canAssign: role === "ADMIN" || p.listingType === "RENT" || !!p.assignedAgent,
        partnerLine: p.assignedAgent ? `Partner: ${p.assignedAgent.user.name}${p.assignedAgent.agentCode ? ` (${p.assignedAgent.agentCode})` : ""}` : "",
        buzzes: 0,
      };
    }),
    ...listings.map((l): Row => {
      const o = l.source === "CUSTOMER_GOLD" ? "gold" : l.listingRequest ? "owner_link" : "partner_app";
      const agentName = l.agent?.user.name ?? null;
      const agentRef = l.agent?.agentCode ?? l.agent?.shopName ?? "";
      return {
        key: `a-${l.id}`,
        kind: "agentListing",
        id: l.id,
        slug: l.slug,
        propertyCode: l.masterProperty.masterId,
        title: l.title,
        listingType: l.listingType,
        propertyType: l.propertyType,
        price: l.price,
        bedrooms: l.bedrooms,
        areaSqft: l.areaSqft,
        city: l.masterProperty.city,
        locality: l.masterProperty.locality,
        approvalStatus: l.selfListed && l.approvalStatus === "PENDING" ? "NOT PAID" : l.approvalStatus,
        state: l.isDelisted ? "DELISTED" : "AVAILABLE",
        image: l.images[0]?.url ?? null,
        createdAt: l.createdAt,
        origin: o,
        by: o === "owner_link" ? (l.listingRequest?.ownerName ?? "Owner") : o === "gold" ? "Customer" : (agentName ?? "Partner"),
        byDetail:
          o === "owner_link"
            ? `${l.listingRequest?.ownerPhone ?? ""}${agentName ? ` · Partner: ${agentName} ${agentRef}` : ""}`
            : o === "gold"
              ? agentName ? `Referred by ${agentName} ${agentRef}` : "No referring partner"
              : `${agentRef} ${l.agent?.user.phone ?? ""}`.trim(),
        assignedAgentId: null,
        canAssign: false,
        partnerLine: [
          l.agent ? `Listed by: ${agentName ?? "Partner"}${l.agent.agentCode ? ` (${l.agent.agentCode})` : ""}` : "",
          l.attachedAgents.length > 0 ? `Attached: ${l.attachedAgents.map((a) => a.agent.agentCode ?? a.agent.user.name).join(", ")}` : "",
        ].filter(Boolean).join(" · "),
        buzzes: buzzCounts.get(l.id) ?? 0,
      };
    }),
  ];

  const cmp = (a: Row, b: Row) =>
    sort === "old" ? a.createdAt.getTime() - b.createdAt.getTime()
    : sort === "low" ? a.price - b.price
    : sort === "high" ? b.price - a.price
    : b.createdAt.getTime() - a.createdAt.getTime();
  rows.sort(cmp);
  const pageRows = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const total = propertyCount + listingCount;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const hrefFor = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (v && k !== "page") params.set(k, v);
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return `/admin/properties${qs ? `?${qs}` : ""}`;
  };
  const filtered = !!(q || origin || listingType || propertyType || approval || state || city || bhk !== undefined || minPrice !== undefined || maxPrice !== undefined);

  const field = "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none";
  const label = "mb-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400";

  return (
    <div className="min-h-screen bg-slate-50/70 p-4 sm:p-8 lg:p-10 space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <Link href="/admin" className="text-xs font-bold text-blue-600 hover:underline">
              ← Console Overview
            </Link>
            <span className="text-slate-300">/</span>
            <span className="text-xs font-semibold text-slate-500">Inventory Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">All Property Listings</h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 font-medium">
            {filtered ? `${total} matching` : `${total} listings`} — added by admin, owners, channel partners and Gold customers
            ({propertyCount} from website/admin, {listingCount} from app/partners/customers).
          </p>
        </div>

        <Link
          href="/admin/properties/new"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          <span>Add New Property</span>
        </Link>
      </div>

      <form method="get" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
          <div className="col-span-2 md:col-span-2">
            <label className={label}>Search</label>
            <input name="q" defaultValue={q} placeholder="Title, owner, partner, phone, area, ID…" className={field} />
          </div>
          <div>
            <label className={label}>Added by</label>
            <select name="origin" defaultValue={origin ?? ""} className={field}>
              <option value="">Everyone</option>
              {Object.entries(ORIGINS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Sale / Rent</label>
            <select name="type" defaultValue={listingType ?? ""} className={field}>
              <option value="">All</option>
              <option value="SALE">Sale</option>
              <option value="RENT">Rent</option>
            </select>
          </div>
          <div>
            <label className={label}>Property type</label>
            <select name="ptype" defaultValue={propertyType ?? ""} className={field}>
              <option value="">All types</option>
              {PROPERTY_TYPES.map((t) => (
                <option key={t} value={t}>{t.replace(/_/g, " ")}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Approval</label>
            <select name="approval" defaultValue={approval ?? ""} className={field}>
              <option value="">All</option>
              <option value="PENDING">Pending</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
          <div>
            <label className={label}>Status</label>
            <select name="state" defaultValue={state ?? ""} className={field}>
              <option value="">All</option>
              <option value="AVAILABLE">Available</option>
              <option value="SOLD">Sold</option>
              <option value="RENTED">Rented</option>
              <option value="DELISTED">Delisted / expired</option>
            </select>
          </div>
          <div>
            <label className={label}>City</label>
            <input name="city" defaultValue={city} placeholder="e.g. Noida" className={field} />
          </div>
          <div>
            <label className={label}>Bedrooms</label>
            <select name="bhk" defaultValue={bhk !== undefined ? String(bhk) : ""} className={field}>
              <option value="">Any</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>{n} BHK</option>
              ))}
              <option value="5">5+ BHK</option>
            </select>
          </div>
          <div>
            <label className={label}>Min price (₹)</label>
            <MoneyInput name="min" defaultValue={sp.min ?? ""} inputMode="numeric" placeholder="0" className={field} />
          </div>
          <div>
            <label className={label}>Max price (₹)</label>
            <MoneyInput name="max" defaultValue={sp.max ?? ""} inputMode="numeric" placeholder="No limit" className={field} />
          </div>
          <div>
            <label className={label}>Sort</label>
            <select name="sort" defaultValue={sort} className={field}>
              <option value="new">Newest first</option>
              <option value="old">Oldest first</option>
              <option value="low">Price: low to high</option>
              <option value="high">Price: high to low</option>
            </select>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800">
            Apply filters
          </button>
          {filtered && (
            <Link href="/admin/properties" className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">
              Clear
            </Link>
          )}
        </div>
      </form>

      <div className="space-y-3.5">
        {pageRows.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No listings match these filters.
          </p>
        )}
        {pageRows.map((row) => (
          <div
            key={row.key}
            className="group flex flex-col sm:flex-row items-start sm:items-center justify-between rounded-2xl border border-slate-200 bg-white p-4.5 shadow-2xs hover:border-slate-300 hover:shadow-xs transition gap-4"
          >
            <div className="flex w-full min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
              <div className="relative h-20 w-24 shrink-0 sm:h-24 sm:w-32 overflow-hidden rounded-xl bg-slate-100 border border-slate-200/80">
                {row.image ? (
                  <Image src={row.image} alt={row.title} fill sizes="128px" className="object-cover group-hover:scale-105 transition duration-300" />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">No photo</div>
                )}
                <span className={`absolute top-2 left-2 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${
                  row.listingType === "SALE" ? "bg-slate-900 text-white" : "bg-blue-600 text-white"
                }`}>
                  {row.listingType}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                    {ORIGINS[row.origin]}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${APPROVAL_STYLES[row.approvalStatus] ?? ""}`}>
                    {row.approvalStatus}
                  </span>
                  {row.state === "RENTED" && (
                    <span className="rounded-full bg-purple-50 border border-purple-200 px-2.5 py-0.5 text-[11px] font-bold text-purple-700">✓ Rented</span>
                  )}
                  {row.state === "SOLD" && (
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">✓ Sold</span>
                  )}
                  {row.state === "DELISTED" && (
                    <span className="rounded-full bg-slate-100 border border-slate-300 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">Delisted / expired</span>
                  )}
                  <span className="text-xs font-semibold text-slate-500">
                    {row.locality ? `${row.locality}, ${row.city}` : row.city}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">· {row.propertyType.replace(/_/g, " ")}</span>
                  {row.bedrooms ? <span className="text-xs font-semibold text-slate-500">· {row.bedrooms} BHK</span> : null}
                  {row.areaSqft ? <span className="text-xs font-semibold text-slate-500">· {row.areaSqft.toLocaleString("en-IN")} sq.ft</span> : null}
                </div>

                <h3 className="font-bold text-base text-slate-900 truncate" title={row.title}>
                  {row.title}
                </h3>
                <PropertyCode code={row.propertyCode} className="mt-1" />

                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="text-base font-black text-blue-700">{formatPrice(row.price, row.listingType)}</span>
                  <span className="text-xs text-slate-500 font-medium">
                    By: <span className="text-slate-800 font-semibold">{row.by}</span>
                  </span>
                  <span className="text-xs text-slate-400">{row.byDetail}</span>
                  <span className="text-xs text-slate-400">· {row.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
                </div>
                {(row.partnerLine || row.buzzes > 0) && (
                  <p className="mt-1 text-xs font-semibold text-emerald-700">
                    {row.partnerLine}
                    {row.buzzes > 0 && <span className="text-slate-400">{row.partnerLine ? " · " : ""}{row.buzzes} buzzer ring{row.buzzes === 1 ? "" : "s"}</span>}
                  </p>
                )}

                {row.canAssign && (
                  <form action={assignPropertyAgentAction} className="mt-2 flex flex-wrap items-center gap-2">
                    <input type="hidden" name="propertyId" value={row.id} />
                    <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Channel Partner</label>
                    <select
                      name="agentId"
                      defaultValue={row.assignedAgentId ?? ""}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">— unassigned —</option>
                      {agents.map((agent) => (
                        <option key={agent.id} value={agent.id}>
                          {agent.user.name} {agent.agentCode ? `(${agent.agentCode})` : agent.shopName ? `(${agent.shopName})` : ""}
                        </option>
                      ))}
                    </select>
                    <button type="submit" className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 transition">
                      Save
                    </button>
                  </form>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 self-end sm:self-center sm:max-w-[16rem]">
              <Link
                href={row.kind === "property" ? `/properties/${row.slug}` : `/listings/${row.slug}`}
                target="_blank"
                className={`${smallBtn} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
              >
                View
              </Link>
              <Link
                href={row.kind === "property" ? `/admin/properties/${row.id}/edit` : `/admin/listings/${row.id}/edit`}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-slate-800"
              >
                Edit
              </Link>
              {row.approvalStatus !== "APPROVED" && (
                <form action={row.kind === "property" ? approveProperty : setAgentListingStateAction}>
                  <input type="hidden" name="id" value={row.id} />
                  {row.kind === "agentListing" && <input type="hidden" name="action" value="approve" />}
                  <button type="submit" className={`${smallBtn} border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100`}>
                    Approve
                  </button>
                </form>
              )}
              {row.approvalStatus !== "REJECTED" && (
                row.kind === "property" ? (
                  <form action={rejectProperty}>
                    <input type="hidden" name="id" value={row.id} />
                    <button type="submit" className={rejectBtn}>Reject</button>
                  </form>
                ) : (
                  <ReasonForm action={setAgentListingStateAction} message={`Why are you rejecting "${row.title}"? The partner and the owner will see this.`}>
                    <input type="hidden" name="id" value={row.id} />
                    <input type="hidden" name="action" value="reject" />
                    <button type="submit" className={rejectBtn}>Reject</button>
                  </ReasonForm>
                )
              )}
              {row.kind === "agentListing" && (row.state === "DELISTED" ? (
                <form action={setAgentListingStateAction}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="action" value="relist" />
                  <button type="submit" className={delistBtn}>Relist</button>
                </form>
              ) : (
                <ReasonForm action={setAgentListingStateAction} message={`Why are you hiding "${row.title}"? The partner and the owner will see this.`}>
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="action" value="delist" />
                  <button type="submit" className={delistBtn}>Delist</button>
                </ReasonForm>
              ))}
              <ConfirmForm
                action={row.kind === "property" ? deleteProperty : deleteAgentListingAction}
                message={`Delete "${row.title}" permanently? This cannot be undone.`}
              >
                <input type="hidden" name="id" value={row.id} />
                <button type="submit" className={`${smallBtn} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`}>
                  Delete
                </button>
              </ConfirmForm>
            </div>
          </div>
        ))}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              ← Previous
            </Link>
          ) : null}
          <span className="text-xs font-semibold text-slate-500">
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link href={hrefFor(page + 1)} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">
              Next →
            </Link>
          ) : null}
        </div>
      )}
    </div>
  );
}

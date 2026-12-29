import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getAgentByCode } from "@/lib/agent";
import { generateQrDataUrl, getAgentShopUrl } from "@/lib/qr";
import { getSiteSettings } from "@/lib/site-settings";
import { ScanChoices } from "./ScanChoices";
import { ShopClientView } from "./ShopClientView";

type Props = {
  params: Promise<{ agentCode: string }>;
  /** What the visitor chose after the scan: buy or rent. Links inside the site say "all" to open the shop directly. */
  searchParams: Promise<{ for?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { agentCode } = await params;
  const [agent, { siteName }] = await Promise.all([getAgentByCode(agentCode), getSiteSettings()]);

  if (!agent) {
    return {
      title: `Channel Partner Shop Not Found | ${siteName}`,
      description: "The requested channel partner shop could not be found.",
    };
  }

  const shopName = agent.shopName || agent.user.name;
  const location = agent.shopAddress || agent.city || "NCR, India";
  const title = `${shopName} — Verified Real Estate Partner (${agent.agentCode})`;
  const description = `Browse verified properties for rent & sale by ${agent.user.name} (${agent.agentCode}) in ${location}. Contact directly on WhatsApp or Call.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: [
        {
          url: `/api/agent/qr?code=${encodeURIComponent(agent.agentCode || "")}`,
          width: 512,
          height: 512,
          alt: `QR Code for ${shopName}`,
        },
      ],
    },
  };
}

export default async function AgentShopPage({ params, searchParams }: Props) {
  const [{ agentCode }, { for: choice }] = await Promise.all([params, searchParams]);
  const agent = await getAgentByCode(agentCode);

  if (!agent || !agent.agentCode) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-3xl">
          🔍
        </div>
        <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Channel Partner Shop Not Found</h1>
        <p className="mt-2 text-sm text-slate-500">
          We couldn&apos;t find an active agent shop with code <span className="font-mono font-bold text-slate-700">{agentCode}</span>.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link
            href="/listings"
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition"
          >
            Browse All Listings
          </Link>
          <Link
            href="/register/agent"
            className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
          >
            Become an Agent
          </Link>
        </div>
      </div>
    );
  }

  const { auth } = await import("@/auth");
  const session = await auth();
  // The QR holds the plain shop address, so without a choice this is a fresh scan.
  if (!choice) return <ScanChoices agentCode={agent.agentCode} shop={agent.shopName || agent.user.name} signedIn={Boolean(session)} />;

  const originUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const shopUrl = getAgentShopUrl(agent.agentCode, originUrl);
  const qrDataUrl = await generateQrDataUrl(shopUrl, { width: 360, margin: 2 });
  const { siteName, unlockPassAmount } = await getSiteSettings();

  const { isAgentShopUnlocked, maskPhone, shopListing } = await import("@/lib/agentShopUnlock");
  const { PARTNER_UNLOCK_FEE } = await import("@/lib/partnerUnlock");
  const isUnlocked = await isAgentShopUnlocked(agent.id, session?.user);

  return (
    <div className="min-h-screen bg-slate-50/60 pb-16 pt-6">
      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Breadcrumb / Top Bar */}
        <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Link href="/" className="hover:text-slate-800">Home</Link>
            <span>/</span>
            <Link href="/listings" className="hover:text-slate-800">Listings</Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">{agent.shopName || agent.user.name}</span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">Channel Partner Shop</span>
        </div>

        {(agent.user.identity?.website || agent.user.identity?.metaChannelUrl) && (
          <div className="mb-4 flex flex-wrap gap-2 text-xs font-bold">
            {agent.user.identity?.website && (
              <a href={agent.user.identity.website} target="_blank" rel="noopener noreferrer" className="rounded-full border border-slate-200 bg-white px-4 py-2 text-slate-700 hover:border-brand-600">
                Visit our website
              </a>
            )}
            {agent.user.identity?.metaChannelUrl && (
              <a href={agent.user.identity.metaChannelUrl} target="_blank" rel="noopener noreferrer" className="rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-emerald-800 hover:border-emerald-500">
                Join our WhatsApp channel
              </a>
            )}
          </div>
        )}

        <ShopClientView
          agentCode={agent.agentCode}
          name={agent.user.name}
          shopName={agent.shopName}
          shopAddress={agent.shopAddress}
          city={agent.city}
          // Everything passed here is readable in the page source, so a locked shop gets no number and no exact address.
          phone={isUnlocked ? agent.user.phone || agent.alternatePhone || "" : maskPhone(agent.user.phone)}
          whatsappNumber={isUnlocked ? agent.user.identity?.whatsappNumber || agent.user.phone : null}
          avatar={agent.user.identity?.logoUrl ?? null}
          primeStatus={agent.primeStatus}
          yearsExperience={agent.yearsExperience}
          staffCount={agent.staffCount}
          reraNumber={agent.reraNumber}
          ratingAvg={agent.ratingAvg}
          ratingCount={agent.ratings.length}
          qrDataUrl={qrDataUrl}
          shopUrl={shopUrl}
          listings={agent.listings.map((l) => shopListing(l, isUnlocked))}
          isUnlocked={isUnlocked}
          partnerFee={session?.user.role === "AGENT" ? PARTNER_UNLOCK_FEE : null}
          initialFilter={choice === "buy" ? "SALE" : choice === "rent" ? "RENT" : "ALL"}
          siteName={siteName}
          unlockFee={unlockPassAmount}
        />
      </main>
    </div>
  );
}

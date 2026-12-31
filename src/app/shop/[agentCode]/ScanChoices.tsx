import Link from "next/link";
import { ArrowRight, Building2, Handshake, House, HousePlus, IndianRupee, type LucideIcon } from "lucide-react";

/** The first screen after scanning a partner's QR: what the person came for decides which account they open. */
export function ScanChoices({ agentCode, shop, signedIn }: { agentCode: string; shop: string; signedIn: boolean }) {
  const code = encodeURIComponent(agentCode);
  const buyer = (choice: "buy" | "rent") => {
    const next = `/shop/${code}?for=${choice}`;
    return signedIn ? next : `/buyer/login?next=${encodeURIComponent(next)}`;
  };
  const owner = (purpose: "SELL" | "RENT") => `/list-property/request?purpose=${purpose}&partner=${code}`;

  const choices: { label: string; text: string; href: string; icon: LucideIcon; side: string; face: string }[] = [
    { label: "Buy", text: "I want to buy a property", href: buyer("buy"), icon: House, side: "bg-[#1563d6] text-[#1563d6]", face: "bg-[#56b2ff] shadow-[0_0_5px_2px_#56b2ff]" },
    { label: "Rent", text: "I need a property on rent", href: buyer("rent"), icon: Building2, side: "bg-[#4a9a14] text-[#4a9a14]", face: "bg-[#9be23c] shadow-[0_0_5px_2px_#9be23c]" },
    { label: "Sell", text: "I want to sell my property", href: owner("SELL"), icon: IndianRupee, side: "bg-[#d8341c] text-[#d8341c]", face: "bg-[#ff8a74] shadow-[0_0_5px_2px_#ff8a74]" },
    { label: "Rent Out", text: "I want to rent out my property", href: owner("RENT"), icon: HousePlus, side: "bg-[#6a3fdd] text-[#6a3fdd]", face: "bg-[#b99cff] shadow-[0_0_5px_2px_#b99cff]" },
    // The scanned partner is the one who referred them.
    { label: "Channel Partner", text: "I want to join as a Channel Partner", href: `/register/agent?ref=${code}`, icon: Handshake, side: "bg-[#b97a00] text-[#b97a00]", face: "bg-[#ffd24a] shadow-[0_0_5px_2px_#ffd24a]" },
  ];

  return (
    <div className="min-h-screen bg-white px-4 pb-28 pt-8 sm:pt-14">
      <main className="mx-auto max-w-md">
        <p className="text-sm font-semibold text-brand-700">{shop}</p>
        <h1 className="font-display mt-1 text-3xl font-semibold text-ink">What do you want to do?</h1>
        <p className="mt-2 text-sm text-slate-500">Choose one and your account opens for it.</p>

        <ul className="mt-6 space-y-4">
          {choices.map((c) => (
            <li key={c.label}>
              {/* A clay slab: the darker side shows below the face, and the face's soft glow rounds the edge between them. */}
              <Link
                href={c.href}
                className={`block overflow-hidden rounded-[28px] px-[3px] pb-[11px] pt-[3px] shadow-[0_14px_22px_-12px_rgb(11_33_53/0.45)] transition hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600 active:translate-y-0.5 ${c.side}`}
              >
                <span className={`flex items-center gap-4 rounded-[25px] p-4 ${c.face}`}>
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white shadow-[0_4px_0_currentColor]">
                    <c.icon className="h-7 w-7" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1 text-ink">
                    <span className="font-display block text-xl font-bold">{c.label}</span>
                    <span className="block text-sm font-semibold">{c.text}</span>
                  </span>
                  <ArrowRight className="h-6 w-6 shrink-0 text-ink" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}

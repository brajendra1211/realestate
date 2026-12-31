import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { isBrochureKey, type BrochureData } from "@/lib/brochure";
import { BrochureView } from "@/components/agent/BrochureView";
import { BrochureScaler } from "@/components/agent/BrochureScaler";

export const metadata: Metadata = { title: "Property brochure", robots: { index: false } };

/** A brochure opened from its link, without signing in: from the partner's app, or by the customer it was sent to. */
export default async function SharedBrochurePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  const [{ id }, { k }] = await Promise.all([params, searchParams]);
  const b = isBrochureKey(id, k) ? await prisma.brochure.findUnique({ where: { id }, select: { data: true } }) : null;
  if (!b) notFound();

  return (
    <div className="px-4 py-6 print:p-0">
      <BrochureScaler>
        <BrochureView d={JSON.parse(b.data) as BrochureData} />
      </BrochureScaler>
    </div>
  );
}

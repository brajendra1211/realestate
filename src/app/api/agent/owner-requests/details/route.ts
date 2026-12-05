import { NextResponse } from "next/server";
import { requireAgentApi, fail } from "@/lib/agentApi";
import { submitDetailsByAgent, ListingRequestError, type OwnerListingInput } from "@/lib/listingRequest";
import { geocodeWithFallback } from "@/lib/geocode";
import { prisma } from "@/lib/prisma";

// The partner is at the property and fills in everything for the owner (type-specific fields included).
export async function POST(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const body = (await request.json().catch(() => null)) as { id?: string; form?: OwnerListingInput } | null;
  if (!body?.id || !body.form) return fail(null, "Missing details");
  try {
    const form = { ...body.form };
    if (!Number.isFinite(form.latitude) || !Number.isFinite(form.longitude) || form.latitude == null || form.longitude == null) {
      const req = await prisma.listingRequest.findUnique({ where: { id: body.id }, select: { city: true, latitude: true, longitude: true } });
      if (req?.latitude != null && req.longitude != null) {
        form.latitude = req.latitude;
        form.longitude = req.longitude;
      } else {
        const found = await geocodeWithFallback([form.exactAddress, form.locality, req?.city]);
        if (!found) throw new ListingRequestError("We couldn't find the location. Turn on GPS at the property or add the area and city to the address.");
        form.latitude = found.latitude;
        form.longitude = found.longitude;
      }
    }
    await submitDetailsByAgent(body.id, g.agent.id, form);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}

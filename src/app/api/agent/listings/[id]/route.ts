import { NextResponse } from "next/server";
import { fail, requireAgentApi } from "@/lib/agentApi";
import { ListingServiceError, updateAgentListing } from "@/lib/listing";
import { stdFieldsFromJson } from "@/lib/propertyTypeSpec";

/** The partner's changes to one of their listings, sent as the whole form. A left-out amenities or videoUrl stays. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  // Without the photos the saved ones would be removed.
  if (!body || typeof body !== "object" || !Array.isArray(body.images)) return fail(null, "Missing details");
  try {
    await updateAgentListing(g.agent.id, id, {
      ...stdFieldsFromJson(body),
      title: String(body.title ?? ""),
      description: String(body.description ?? ""),
      exactAddress: String(body.exactAddress ?? ""),
      price: Number(body.price ?? 0),
      amenities: typeof body.amenities === "string" ? body.amenities : undefined,
      videoUrl: typeof body.videoUrl === "string" ? body.videoUrl : undefined,
      images: body.images.map(String),
      imageTags: body.imageTags && typeof body.imageTags === "object" ? body.imageTags : null,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ListingServiceError) return fail(error);
    console.error("Listing update failed", error);
    return fail(null, "Could not save the changes. Please try again.", 500);
  }
}

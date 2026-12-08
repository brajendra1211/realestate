import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { amenityIcon } from "@/lib/amenityIcons";
import { amenitiesForType, specFor } from "@/lib/propertyTypeSpec";

// Shown as their own "Other rooms" group, as on the website forms.
const OTHER_ROOMS = ["Study Room", "Servant Room"];

// The amenity checkboxes for the app: the admin's list, narrowed to what fits the property type.
export async function GET(request: Request) {
  const spec = specFor(new URL(request.url).searchParams.get("type") ?? "APARTMENT");
  const all = await prisma.amenity.findMany({ orderBy: { order: "asc" }, select: { name: true } });
  const general = amenitiesForType(spec, all.filter((a) => !OTHER_ROOMS.some((r) => r.toLowerCase() === a.name.toLowerCase())));
  const withIcon = (name: string) => ({ name, icon: amenityIcon(name) });
  return NextResponse.json({
    amenities: general.map((a) => withIcon(a.name)),
    rooms: spec.otherRooms ? OTHER_ROOMS.map(withIcon) : [],
  });
}

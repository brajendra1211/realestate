import { NextResponse } from "next/server";
import { requireAgentApi } from "@/lib/agentApi";
import { getSocietiesNearAgent } from "@/lib/broadcast";
import { BROADCAST_RADII, broadcastRadius } from "@/lib/b2b";

export async function GET(request: Request) {
  const g = await requireAgentApi();
  if ("error" in g) return g.error;
  const radiusKm = broadcastRadius(Number(new URL(request.url).searchParams.get("radiusKm"))) ?? BROADCAST_RADII[0];
  return NextResponse.json(await getSocietiesNearAgent(g.agent.id, radiusKm));
}

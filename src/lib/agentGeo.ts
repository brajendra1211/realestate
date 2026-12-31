import { prisma } from "@/lib/prisma";
import { redis, isRedisConfigured } from "@/lib/redis";
import { haversineDistanceKm } from "@/lib/geo";

// One global geo set of every active Prime agent's shop location — §3.5's
// suggested stack ("Redis Geo for hot lookups"). A single key (not
// per-city) because GEOSEARCH's own BYRADIUS already scopes the query by
// distance; there's no need to know the city up front. MySQL stays the
// source of truth (AgentProfile.shopLatitude/shopLongitude) — this index is
// rebuilt from there, and every lookup falls back to a plain haversine scan
// (same pattern as src/lib/masterProperty.ts) when Redis isn't configured.
const AGENT_GEO_KEY = "geo:agents";

export async function indexAgentLocation(agentProfileId: string, latitude: number, longitude: number) {
  if (!isRedisConfigured() || !redis) return;
  await redis.geoadd(AGENT_GEO_KEY, longitude, latitude, agentProfileId);
}

export async function removeAgentFromIndex(agentProfileId: string) {
  if (!isRedisConfigured() || !redis) return;
  await redis.zrem(AGENT_GEO_KEY, agentProfileId);
}

export type NearbyAgent = { agentProfileId: string; distanceKm: number };

// A live fix older than this (an hour: after that the partner may have moved) is ignored and the saved shop location is used instead.
export const LIVE_LOCATION_FRESH_MS = 60 * 60 * 1000;

type PointSource = {
  shopLatitude: number | null;
  shopLongitude: number | null;
  user?: { liveLatitude: number | null; liveLongitude: number | null; liveLocationAt: Date | null } | null;
};

/** Where a partner is right now: their live GPS when it is recent, otherwise the shop address they registered. */
export function agentPoint(a: PointSource): { latitude: number; longitude: number } | null {
  const u = a.user;
  if (u?.liveLatitude != null && u.liveLongitude != null && u.liveLocationAt && Date.now() - u.liveLocationAt.getTime() < LIVE_LOCATION_FRESH_MS) {
    return { latitude: u.liveLatitude, longitude: u.liveLongitude };
  }
  if (a.shopLatitude != null && a.shopLongitude != null) return { latitude: a.shopLatitude, longitude: a.shopLongitude };
  return null;
}

/** Every place a partner is matched from: the shop first, then where their phone last was. */
export function agentPlaces(a: PointSource): { latitude: number; longitude: number }[] {
  const places = [];
  if (a.shopLatitude != null && a.shopLongitude != null) places.push({ latitude: a.shopLatitude, longitude: a.shopLongitude });
  if (a.user?.liveLatitude != null && a.user.liveLongitude != null) places.push({ latitude: a.user.liveLatitude, longitude: a.user.liveLongitude });
  return places;
}

/** The fields agentPoint and agentPlaces read. */
export const PLACE_SELECT = {
  shopLatitude: true,
  shopLongitude: true,
  user: { select: { liveLatitude: true, liveLongitude: true, liveLocationAt: true } },
} as const;

async function findNearbyAgentIdsViaMysql(
  latitude: number,
  longitude: number,
  radiusKm: number,
  count: number,
  excludeAgentIds: string[]
): Promise<NearbyAgent[]> {
  // Same bounding-box-then-haversine pattern as findNearbyMasterProperties.
  // No city filter — dispatch/broadcast radius search is a point+radius
  // query, not a city listing — so this scans all Prime agents with
  // coordinates. Fine at this app's scale; revisit if the agent count ever
  // makes a full table scan slow.
  const agents = await prisma.agentProfile.findMany({
    where: {
      primeStatus: true,
      OR: [{ shopLatitude: { not: null }, shopLongitude: { not: null } }, { user: { liveLatitude: { not: null } } }],
      id: excludeAgentIds.length ? { notIn: excludeAgentIds } : undefined,
    },
    select: { id: true, shopLatitude: true, shopLongitude: true, user: { select: { liveLatitude: true, liveLongitude: true, liveLocationAt: true } } },
  });

  return agents
    .map((agent) => {
      const point = agentPoint(agent);
      return {
        agentProfileId: agent.id,
        distanceKm: point ? haversineDistanceKm({ latitude, longitude }, point) : Infinity,
      };
    })
    .filter((agent) => agent.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, count);
}

export async function findNearbyAgents(
  latitude: number,
  longitude: number,
  radiusKm: number,
  count: number,
  excludeAgentIds: string[] = []
): Promise<NearbyAgent[]> {
  // Always from MySQL: it knows each partner's live location, the Redis index only holds shop addresses.
  return findNearbyAgentIdsViaMysql(latitude, longitude, radiusKm, count, excludeAgentIds);
}

export type Point = { latitude: number | null; longitude: number | null };

/** Takes turns from each list (nearest first), so one busy place cannot crowd the other out. */
export function mergeNearby(lists: NearbyAgent[][], count: number): NearbyAgent[] {
  const out: NearbyAgent[] = [];
  const seen = new Set<string>();
  for (let i = 0; out.length < count && lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      const a = list[i];
      if (a && !seen.has(a.agentProfileId) && out.length < count) {
        seen.add(a.agentProfileId);
        out.push(a);
      }
    }
  }
  return out;
}

/** Partners within the radius of ANY of the places (for example the property and the person's phone). */
export async function findNearbyAgentsAround(points: Point[], radiusKm: number, count: number, excludeAgentIds: string[] = []) {
  const lists = await Promise.all(
    points.flatMap((p) => (p.latitude != null && p.longitude != null ? [findNearbyAgents(p.latitude, p.longitude, radiusKm, count, excludeAgentIds)] : [])),
  );
  return mergeNearby(lists, count);
}

/** Distance from the partner to the closest of the places, for the buzzer card. */
export function nearestKm(here: { latitude: number; longitude: number } | null, points: Point[]) {
  if (!here) return null;
  const all = points.flatMap((p) => (p.latitude != null && p.longitude != null ? [haversineDistanceKm(here, { latitude: p.latitude, longitude: p.longitude })] : []));
  return all.length ? Math.round(Math.min(...all) * 10) / 10 : null;
}

// Rebuilds the whole Redis index from MySQL — run this once after deploying
// Phase 4 (existing agents predate the index) and it's safe to re-run any
// time. Not wired to a schedule; call from an admin action if the index ever
// drifts from AgentProfile (e.g. after a Redis flush).
export async function reindexAllAgents() {
  if (!isRedisConfigured() || !redis) return 0;

  const agents = await prisma.agentProfile.findMany({
    where: { primeStatus: true, shopLatitude: { not: null }, shopLongitude: { not: null } },
    select: { id: true, shopLatitude: true, shopLongitude: true },
  });

  await redis.del(AGENT_GEO_KEY);
  if (agents.length === 0) return 0;

  const args = agents.flatMap((a) => [a.shopLongitude!, a.shopLatitude!, a.id]);
  await redis.geoadd(AGENT_GEO_KEY, ...args);
  return agents.length;
}

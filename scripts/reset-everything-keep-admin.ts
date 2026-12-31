/**
 * A fresh website: deletes every person, property, lead, payment and message. What stays: the admins and what the
 * website itself needs (settings, plans, cities, amenities).
 *
 *   npx tsx scripts/reset-everything-keep-admin.ts                       -> only prints what would go and what would stay
 *   npx tsx scripts/reset-everything-keep-admin.ts --confirm=<database>  -> does it; <database> is the name it printed
 *
 * It cannot be undone: make a mysqldump first. Uploaded photos and documents are not deleted but moved out of the
 * website, to removed-uploads-<time> next to the code.
 */
import "dotenv/config";
import path from "node:path";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename } from "node:fs/promises";
import { prisma } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";

const STAYS = new Set(["_prisma_migrations", "sitesettings", "plan", "country", "state", "city", "locality", "amenity", "prospectschedulestep"]);
const confirm = process.argv.find((a) => a.startsWith("--confirm="))?.slice("--confirm=".length);

const query = <T>(sql: string) => prisma.$queryRawUnsafe<T[]>(sql);

async function main() {
  const [{ db }] = await query<{ db: string }>("SELECT DATABASE() AS db");
  const tables = (await query<{ t: string }>("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY 1")).map((r) => r.t);
  const rows = async (t: string) => Number((await query<{ c: bigint }>(`SELECT COUNT(*) AS c FROM \`${t}\``))[0].c);

  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, select: { id: true, email: true, passwordHash: true } });
  if (!admins.some((a) => a.email && a.passwordHash)) throw new Error("No admin who can sign in with a password was found, so nothing was touched.");

  console.log(`Database: ${db}`);
  console.log(`Admins that stay: ${admins.map((a) => a.email).join(", ")}`);
  const goes: string[] = [];
  const stays: string[] = [];
  for (const t of tables) {
    const n = await rows(t);
    if (STAYS.has(t.toLowerCase())) stays.push(`${t} ${n}`);
    else if (n) goes.push(`${t} ${n}`);
  }
  console.log(`\nStays:   ${stays.join(", ")}`);
  console.log(`Deleted: ${goes.join(", ") || "nothing"} (the admins' own user rows stay)`);
  const wallets = await prisma.agentProfile.aggregate({ _sum: { walletBalance: true }, _count: true, where: { walletBalance: { gt: 0 } } });
  const paid = await prisma.subscription.count({ where: { status: "ACTIVE" } });
  console.log(`\nLook at this first: ${wallets._count} partners have ₹${wallets._sum.walletBalance ?? 0} in their wallets, and ${paid} plans are active.`);

  // A file is kept when a row that stays mentions it (logo, city photo, an admin's picture).
  const uploads = path.resolve(process.cwd(), process.env.UPLOADS_DIR ?? "./public/uploads");
  const kept = JSON.stringify([
    await prisma.siteSettings.findMany(),
    await prisma.city.findMany(),
    await prisma.user.findMany({ where: { role: "ADMIN" }, include: { identity: true } }),
  ]);
  const files = existsSync(uploads) ? (await readdir(uploads, { withFileTypes: true })).filter((f) => f.isFile() && !f.name.startsWith(".") && !kept.includes(f.name)).map((f) => f.name) : [];
  console.log(`Uploaded files to move out of the website: ${files.length}`);

  if (confirm === undefined) return console.log("\nNothing was changed. This was only a look.");
  if (confirm !== db) throw new Error(`--confirm must be the name of this database (${db}). Nothing was changed.`);

  const ids = admins.map((a) => `'${a.id.replace(/[^\w-]/g, "")}'`).join(",");
  await prisma.$transaction(
    async (tx) => {
      // Every table that points at another is emptied too, so the order does not matter.
      await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 0");
      try {
        for (const t of tables) {
          const name = t.toLowerCase();
          if (STAYS.has(name)) continue;
          const only = name === "user" ? ` WHERE id NOT IN (${ids})` : name === "useridentity" ? ` WHERE userId NOT IN (${ids})` : "";
          await tx.$executeRawUnsafe(`DELETE FROM \`${t}\`${only}`);
        }
      } finally {
        await tx.$executeRawUnsafe("SET FOREIGN_KEY_CHECKS = 1");
      }
    },
    { timeout: 300_000, maxWait: 20_000 },
  );

  // The partners' places the buzzer looks in (AGENT_GEO_KEY in src/lib/agentGeo.ts); not waited for when Redis is down.
  if (redis) await Promise.race([redis.del("geo:agents").catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);

  if (files.length) {
    const to = path.resolve(process.cwd(), `removed-uploads-${Date.now()}`);
    await mkdir(to);
    for (const f of files) await rename(path.join(uploads, f), path.join(to, f));
    console.log(`Moved ${files.length} files to ${to}`);
  }
  const left: string[] = [];
  for (const t of tables) if (!STAYS.has(t.toLowerCase()) && (await rows(t))) left.push(`${t} ${await rows(t)}`);
  console.log(`\nDone. Left besides the website's own tables: ${left.join(", ")}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("STOPPED:", e instanceof Error ? e.message : e);
    process.exit(1);
  },
);

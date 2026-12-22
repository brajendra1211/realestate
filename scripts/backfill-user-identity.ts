// One-off backfill for the User -> UserIdentity split (see
// C:\Users\MSTS\.claude\plans\misty-wandering-tiger.md, Stage 1).
// Copies the old flat KYC/banking/branding columns into the new UserIdentity
// table. Idempotent: skips any user who already has a UserIdentity row.
//
// Run with: npx tsx scripts/backfill-user-identity.ts
import { prisma } from "../src/lib/prisma";

async function main() {
  const rows: Array<Record<string, unknown>> = await prisma.$queryRawUnsafe(`
    SELECT u.id as userId,
      u.company, u.logoUrl, u.about, u.address, u.website, u.metaChannelUrl,
      u.instagramUrl, u.facebookUrl, u.licenseNumber,
      u.secondaryPhone, u.whatsappNumber, u.age, u.dateOfBirth,
      u.panNumber, u.panCardUrl, u.aadhaarNumber, u.aadhaarFrontUrl, u.aadhaarBackUrl,
      u.bankAccountName, u.bankAccountNumber, u.bankIfsc, u.bankName, u.bankBranch, u.cancelledChequeUrl
    FROM User u
    LEFT JOIN UserIdentity i ON i.userId = u.id
    WHERE i.id IS NULL
      AND (
        u.company IS NOT NULL OR u.logoUrl IS NOT NULL OR u.about IS NOT NULL OR
        u.address IS NOT NULL OR u.website IS NOT NULL OR u.metaChannelUrl IS NOT NULL OR
        u.instagramUrl IS NOT NULL OR u.facebookUrl IS NOT NULL OR u.licenseNumber IS NOT NULL OR
        u.secondaryPhone IS NOT NULL OR u.whatsappNumber IS NOT NULL OR u.age IS NOT NULL OR
        u.dateOfBirth IS NOT NULL OR u.panNumber IS NOT NULL OR u.panCardUrl IS NOT NULL OR
        u.aadhaarNumber IS NOT NULL OR u.aadhaarFrontUrl IS NOT NULL OR u.aadhaarBackUrl IS NOT NULL OR
        u.bankAccountName IS NOT NULL OR u.bankAccountNumber IS NOT NULL OR u.bankIfsc IS NOT NULL OR
        u.bankName IS NOT NULL OR u.bankBranch IS NOT NULL OR u.cancelledChequeUrl IS NOT NULL
      )
  `);

  console.log(`Found ${rows.length} user(s) with data to migrate.`);

  let created = 0;
  for (const r of rows) {
    await prisma.userIdentity.create({
      data: {
        userId: r.userId as string,
        company: r.company as string | null,
        logoUrl: r.logoUrl as string | null,
        about: r.about as string | null,
        address: r.address as string | null,
        website: r.website as string | null,
        metaChannelUrl: r.metaChannelUrl as string | null,
        instagramUrl: r.instagramUrl as string | null,
        facebookUrl: r.facebookUrl as string | null,
        licenseNumber: r.licenseNumber as string | null,
        secondaryPhone: r.secondaryPhone as string | null,
        whatsappNumber: r.whatsappNumber as string | null,
        age: r.age as number | null,
        dateOfBirth: r.dateOfBirth as Date | null,
        panNumber: r.panNumber as string | null,
        panCardUrl: r.panCardUrl as string | null,
        aadhaarNumber: r.aadhaarNumber as string | null,
        aadhaarFrontUrl: r.aadhaarFrontUrl as string | null,
        aadhaarBackUrl: r.aadhaarBackUrl as string | null,
        bankAccountName: r.bankAccountName as string | null,
        bankAccountNumber: r.bankAccountNumber as string | null,
        bankIfsc: r.bankIfsc as string | null,
        bankName: r.bankName as string | null,
        bankBranch: r.bankBranch as string | null,
        cancelledChequeUrl: r.cancelledChequeUrl as string | null,
      },
    });
    created++;
  }

  console.log(`Created ${created} UserIdentity row(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

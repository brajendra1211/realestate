-- Stage 1 of the User -> UserIdentity split (see
-- C:\Users\MSTS\.claude\plans\misty-wandering-tiger.md). Purely additive:
-- the old flat columns stay on `User` until the backfill script has run and
-- every call site has switched over (Stage 2), only then dropped (Stage 3).
CREATE TABLE `UserIdentity` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `company` VARCHAR(191) NULL,
    `logoUrl` VARCHAR(191) NULL,
    `about` TEXT NULL,
    `address` TEXT NULL,
    `website` VARCHAR(191) NULL,
    `metaChannelUrl` VARCHAR(191) NULL,
    `instagramUrl` VARCHAR(191) NULL,
    `facebookUrl` VARCHAR(191) NULL,
    `licenseNumber` VARCHAR(191) NULL,
    `secondaryPhone` VARCHAR(191) NULL,
    `whatsappNumber` VARCHAR(191) NULL,
    `age` INTEGER NULL,
    `dateOfBirth` DATETIME(3) NULL,
    `panNumber` VARCHAR(191) NULL,
    `panCardUrl` VARCHAR(191) NULL,
    `aadhaarNumber` VARCHAR(191) NULL,
    `aadhaarFrontUrl` VARCHAR(191) NULL,
    `aadhaarBackUrl` VARCHAR(191) NULL,
    `bankAccountName` VARCHAR(191) NULL,
    `bankAccountNumber` VARCHAR(191) NULL,
    `bankIfsc` VARCHAR(191) NULL,
    `bankName` VARCHAR(191) NULL,
    `bankBranch` VARCHAR(191) NULL,
    `cancelledChequeUrl` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `UserIdentity_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `UserIdentity` ADD CONSTRAINT `UserIdentity_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

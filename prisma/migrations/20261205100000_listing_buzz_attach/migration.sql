-- Buzzer button for buyers and owners, restartable buzz ladder, partners attached to a listing.
ALTER TABLE `BuyerInterest` MODIFY `unlockId` VARCHAR(191) NULL;
ALTER TABLE `BuyerInterest` ADD COLUMN `requesterRole` VARCHAR(191) NOT NULL DEFAULT 'BUYER';
ALTER TABLE `BuyerInterest` ADD COLUMN `cycleStartedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);
ALTER TABLE `BuyerInterest` ADD COLUMN `phaseRun` INTEGER NOT NULL DEFAULT 0;
ALTER TABLE `BuyerInterest` ADD COLUMN `rebuzzCount` INTEGER NOT NULL DEFAULT 0;
CREATE INDEX `BuyerInterest_agentListingId_idx` ON `BuyerInterest`(`agentListingId`);

CREATE TABLE `AgentListingAttachedAgent` (
    `id` VARCHAR(191) NOT NULL,
    `agentListingId` VARCHAR(191) NOT NULL,
    `agentId` VARCHAR(191) NOT NULL,
    `source` VARCHAR(191) NOT NULL DEFAULT 'BUZZ',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `AgentListingAttachedAgent_agentListingId_agentId_key`(`agentListingId`, `agentId`),
    INDEX `AgentListingAttachedAgent_agentId_idx`(`agentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `AgentListingAttachedAgent` ADD CONSTRAINT `AgentListingAttachedAgent_agentListingId_fkey` FOREIGN KEY (`agentListingId`) REFERENCES `AgentListing`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `AgentListingAttachedAgent` ADD CONSTRAINT `AgentListingAttachedAgent_agentId_fkey` FOREIGN KEY (`agentId`) REFERENCES `AgentProfile`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

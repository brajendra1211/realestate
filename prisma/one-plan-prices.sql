-- Run once on the live database, after `prisma db push` and before the restart.
-- Prices live in this row, so the new defaults in the code do not change them.
UPDATE SiteSettings
SET basicListingFee = 249, listingAgentShare = 240, unlockPassAmount = 9, agentPrimePlanPrice = 9
WHERE id = 'singleton';

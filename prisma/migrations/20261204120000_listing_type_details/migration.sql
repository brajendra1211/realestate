-- Type-specific listing details (plot dimensions, PG rules, warehouse specs, ...)
ALTER TABLE `AgentListing` ADD COLUMN `typeDetails` JSON NULL;
ALTER TABLE `Property` ADD COLUMN `typeDetails` JSON NULL;

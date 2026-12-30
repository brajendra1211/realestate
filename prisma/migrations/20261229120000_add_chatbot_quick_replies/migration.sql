-- Guddy AI chat quick-start chips (admin-editable from /admin/settings).
-- Purely additive, nullable column.
ALTER TABLE `SiteSettings` ADD COLUMN `chatbotQuickReplies` TEXT NULL;

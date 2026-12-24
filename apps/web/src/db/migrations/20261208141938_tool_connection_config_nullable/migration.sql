ALTER TABLE "tool" ALTER COLUMN "connection_config" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "tool" ALTER COLUMN "connection_config" DROP NOT NULL;--> statement-breakpoint
-- 存量规范化:旧列默认 '{}' 违反 wire 契约(判别联合 | NULL),内部工具行归一 NULL
UPDATE "tool" SET "connection_config" = NULL WHERE "connection_config" = '{}'::jsonb;
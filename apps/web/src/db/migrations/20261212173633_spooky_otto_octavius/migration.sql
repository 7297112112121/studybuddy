ALTER TABLE "tool" ADD COLUMN "tool_group_key" text;--> statement-breakpoint
UPDATE "tool" SET "tool_group_key" = 'calendar_crud' WHERE "key" = 'calendar_query' AND "category" = 'internal';--> statement-breakpoint
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "tool_group_key", "owner_id")
VALUES
	('internal', 'calendar_create', '日历新增', '按日期/标题/起止时间新增用户日历条目(系统内部工具,随发版种子,默认启用)', true, 'calendar_crud', 'system'),
	('internal', 'calendar_update', '日历修改', '修改用户已有日历条目的日期/标题/起止时间(系统内部工具,随发版种子,默认启用)', true, 'calendar_crud', 'system'),
	('internal', 'calendar_delete', '日历删除', '两段式删除用户日历条目:先发确认请求,用户确认后方可执行(系统内部工具,随发版种子,默认启用)', true, 'calendar_crud', 'system');
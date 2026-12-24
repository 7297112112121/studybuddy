-- FIX-4 修复:calendar_query 工具行缺失时按原种子契约补插(幂等)
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "tool_group_key", "owner_id")
SELECT 'internal', 'calendar_query', '日历查询', '按周锚查询用户日历条目(系统内部工具,随发版种子,存量行为不变)', true, 'calendar_crud', 'system'
WHERE NOT EXISTS (SELECT 1 FROM "tool" WHERE "key" = 'calendar_query');
--> statement-breakpoint
-- FIX-4 修复:已绑定 calendar_crud 其他成员的 agent 补齐 calendar_query 绑定(整组绑定不变量)
INSERT INTO "agent_tool_binding" ("agent_id", "tool_id")
SELECT DISTINCT binding."agent_id", query_tool."id"
FROM "agent_tool_binding" AS binding
JOIN "tool" AS member ON member."id" = binding."tool_id"
JOIN "tool" AS query_tool ON query_tool."key" = 'calendar_query'
WHERE member."tool_group_key" = 'calendar_crud'
ON CONFLICT ("agent_id", "tool_id") DO NOTHING;
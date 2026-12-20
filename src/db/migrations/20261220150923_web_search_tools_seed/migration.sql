-- 联网搜索工具组种子(AXY-58):两条 internal 工具行(搜索/文章读取),
-- tool_group_key 统一 'web_search'(组级整体启停与 agent 单开关绑定真源,
-- 与 calendar_crud/question_bank 同构);默认启用,owner_id='system'
-- (随发版种子,非管理员会话产物)。现有 agent 无绑定即默认关闭。
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "tool_group_key", "owner_id")
VALUES
	('internal', 'web_search', '技术资料搜索', '检索外部技术教程与技术文章,返回标题/链接/摘要,供模型结合引用来源作答(系统内部工具,随发版种子,默认启用)', true, 'web_search', 'system'),
	('internal', 'web_fetch', '技术文章读取', '读取指定技术文章网页正文(Markdown),用于搜索后深读并引用来源(系统内部工具,随发版种子,默认启用)', true, 'web_search', 'system');
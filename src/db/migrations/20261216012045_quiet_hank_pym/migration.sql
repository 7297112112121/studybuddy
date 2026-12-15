-- AXY-39 课堂代码CRUD工具组种子:六条 internal 工具行(代码查询/新建/
-- 改写/语言切换/重命名/删除),tool_group_key 统一 'classroom_crud'
-- (组级整体启停真源,与 plan_crud 同构);默认启用,owner_id='system'
-- (随发版种子,非管理员会话产物)。
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "tool_group_key", "owner_id")
VALUES
	('internal', 'classroom_query', '课堂代码查询', '查询用户课堂代码列表元数据(含上次打开指针)与指定份完整内容(系统内部工具,随发版种子,默认启用)', true, 'classroom_crud', 'system'),
	('internal', 'classroom_create', '课堂代码新建', '按名称为用户新建课堂代码,初始空内容默认语言python(系统内部工具,随发版种子,默认启用)', true, 'classroom_crud', 'system'),
	('internal', 'classroom_update', '课堂代码改写', '覆盖改写用户指定代码内容,语言沿用既有档位(系统内部工具,随发版种子,默认启用)', true, 'classroom_crud', 'system'),
	('internal', 'classroom_set_language', '课堂代码语言切换', '切换用户指定代码语言档位,内容不变(系统内部工具,随发版种子,默认启用)', true, 'classroom_crud', 'system'),
	('internal', 'classroom_rename', '课堂代码重命名', '重命名用户指定课堂代码(系统内部工具,随发版种子,默认启用)', true, 'classroom_crud', 'system'),
	('internal', 'classroom_delete', '课堂代码删除', '两段式删除用户课堂代码:先发确认请求,用户确认后方可执行;运行记录级联删除(系统内部工具,随发版种子,默认启用)', true, 'classroom_crud', 'system');

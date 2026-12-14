-- AXY-41 计划CRUD工具组种子:七条 internal 工具行(计划查询/新增/
-- 计划内日程新增/日程收纳/重命名/日程移出/删除),tool_group_key 统一
-- 'plan_crud'(组级整体启停真源,与 calendar_crud 同构);默认启用,
-- owner_id='system'(随发版种子,非管理员会话产物)。
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "tool_group_key", "owner_id")
VALUES
	('internal', 'plan_query', '计划查询', '查询用户计划清单/计划线性视图/无计划日程(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system'),
	('internal', 'plan_create', '计划新增', '按名称新建用户计划(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system'),
	('internal', 'plan_create_entry', '计划日程新增', '在指定计划内按完整日程字段新建日程并归属该计划(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system'),
	('internal', 'plan_collect', '计划日程收纳', '把用户无计划日程收进指定计划(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system'),
	('internal', 'plan_rename', '计划重命名', '重命名用户指定计划(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system'),
	('internal', 'plan_remove', '计划日程移出', '把日程移出计划回无计划态,日程本身不删除(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system'),
	('internal', 'plan_delete', '计划删除', '两段式删除用户计划:先发确认请求,用户确认后方可执行;成员日程不被删除(系统内部工具,随发版种子,默认启用)', true, 'plan_crud', 'system');

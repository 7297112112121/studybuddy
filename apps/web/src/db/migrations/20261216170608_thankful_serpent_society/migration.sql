-- AI 出题工具组种子:一条 internal 工具行(出题入库),tool_group_key 统一
-- 'question_bank'(组级整体启停真源,与 classroom_crud 同构);默认启用,
-- owner_id='system'(随发版种子,非管理员会话产物)。
INSERT INTO "tool" ("category", "key", "name", "description", "enabled", "tool_group_key", "owner_id")
VALUES
	('internal', 'quiz_generate', '出题入库', '按科目与章节将 AI 整批生成的题目存进用户题库,支持贴资料出题与凭科目章节裸出;题型限选择/判断/简答,单批不超过 50 题(系统内部工具,随发版种子,默认启用)', true, 'question_bank', 'system');

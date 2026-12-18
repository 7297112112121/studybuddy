-- 移除遗留种子工具行 position_list(职位清单读取):该 key 从未在
-- agent-service 内部工具注册表登记实现(工厂按未注册 key 跳过留痕),
-- 平台侧亦无引用,纯死数据;删除后工具管理清单不再呈现该幽灵行。
DELETE FROM "tool" WHERE "key" = 'position_list';

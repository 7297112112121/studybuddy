-- 编号域种子:内置类型 user/admin/item 预置(D-05,C-04 幂等)。
-- 在 dev-user.sql 之后执行(created_by 引用种子账户);幂等:重复执行不覆盖。
INSERT INTO "numbering_type" (
  "id", "type_key", "is_builtin", "baseline_max", "status", "created_by"
)
VALUES
  ('seed-numbering-user', 'USER', true, 0, 'active', 'seed-user-haiyu'),
  ('seed-numbering-admin', 'ADMIN', true, 0, 'active', 'seed-user-haiyu'),
  ('seed-numbering-item', 'ITEM', true, 0, 'active', 'seed-user-haiyu')
ON CONFLICT DO NOTHING;

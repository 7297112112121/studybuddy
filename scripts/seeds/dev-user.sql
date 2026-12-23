-- 开发/工作树种子账户:海渝 / 123456asd
-- 仅用于本地开发与验收;密码为 better-auth scrypt 摘要,不存明文。
-- 幂等:重复执行不覆盖既有数据;账户已存在时不重复写 credential 账户。
INSERT INTO "user" (
  "id", "name", "email", "username", "role", "agreement_version", "agreed_at"
)
VALUES (
  'seed-user-haiyu',
  '海渝',
  '海渝@user.styb.invalid',
  '海渝',
  'user',
  'v1',
  now()
)
ON CONFLICT DO NOTHING;

INSERT INTO "account" (
  "id", "account_id", "provider_id", "user_id", "password"
)
SELECT
  'seed-account-haiyu',
  u."id",
  'credential',
  u."id",
  '5ccb2f4c6c277f309adeab04acd551df:c3ca8894524cfa565ba3732e347bbb619ad3cf5824b06317d68527354c517100ca53e51d82c8870036b43d4c0fa044e24097551f676684d9900c104b10d96ffd'
FROM "user" u
WHERE u."username" = '海渝'
  AND NOT EXISTS (
    SELECT 1 FROM "account" a
    WHERE a."user_id" = u."id" AND a."provider_id" = 'credential'
  )
ON CONFLICT DO NOTHING;

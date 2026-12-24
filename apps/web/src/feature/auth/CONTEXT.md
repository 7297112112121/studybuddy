# auth 业务规则

AI 会话进入本域开发前必读;全局纪律见根 AGENTS.md。

- 端点与 wire 契约:单一真源为 `src/feature/auth/validation.ts`;服务端同位文件 `src/feature/auth/infrastructure/better-auth.server.ts` 将界限常量注入 Better Auth 插件配置。端点清单与界限要点:
  - POST `/api/auth/register` —— 请求体与 `registerFormSchema` 同形,服务端经 `withSessionlessApiContract` 复验;唯一冲突透传 HTTP 409
  - 登录/登出走 Better Auth 托管端点(authClient),不经统一接口、不在收编范围(`requests.ts` 头注)
  - 客户端提交门:登录 `loginFormSchema`(登录无服务端复验端点);注册共用 `registerFormSchema`
  - 界限常量:USERNAME_MIN_LENGTH=1 / USERNAME_MAX_LENGTH=16 / PASSWORD_MIN_LENGTH=8 / PASSWORD_MAX_LENGTH=20;`USERNAME_RE`=`^[一-龥A-Za-z0-9_]{1,16}$`(区分大小写,输入不过滤);`PASSWORD_RE` 要求字母与数字同时存在
  - 根管理员环境变量契约 `rootAdminEnvSchema`:username/password 规则与注册同源引用,勿复写字面值
  - 角色值域:USER_ROLE="user"、ADMIN_ROLE="admin";内部读端点 GET `/api/internal/agent-owners` 成功载荷 `agentOwnersSchema`(ownerIds 数组,role=admin 且未封禁)
- 数据表:user、account、session、verification;表结构属主 `src/feature/auth/infrastructure/db/auth-schema.ts`(公共契约 barrel `src/db/schema.ts` re-export 全部产物;user 表唯一索引 `user_username`、email 唯一约束 `user_email_key` 名为 service 层 23505 判定依赖;username 插件关闭 toLowerCase/展示名列、immutableUsername=true;session 双写 Redis+PG,expiresIn 7 天)
- 错误码(`src/feature/auth/error.ts`):`USERNAME_ALREADY_REGISTERED`(账户名/占位邮箱 unique 冲突 23505,HTTP 409);PG_UNIQUE_VIOLATION_CODE="23505";SignInErrorKey:invalidCredentials(401/400)、tooManyAttempts(429)、unknown(兜底),经 `mapSignInError` 折算
- 本域特有纪律与技术债:
  - ADR-0013 认证与会话:Better Auth(守卫经 `auth.api.getSession`,会话/用户表落自有 PG)
  - ADR-0029 硬约束「用户隔离对接 Better Auth 会话,AI 侧不另建身份体系」
  - messageKey 全集 `AuthMessageKey` 显式枚举,键变更须在 validation.ts 同步
  - ADR-0033 客户端读写经统一接口(store 居中)
- 未决项:/admin/login 路由存在于 `src/config/routes.ts` ROUTES,归属本域待核对

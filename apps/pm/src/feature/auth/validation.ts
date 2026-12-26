/**
 * 认证域校验单一真源:账户名/密码界限常量与根管理员 env 契约。
 * 界限常量同源注入 better-auth username 插件配置(校验纪律:禁止复写字面值)。
 * 业务语义项(账户名字符集)经开发者确认前为「建议,待确认」默认。
 */
import { z } from "zod";

/** 账户名长度界限 */
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
/** 密码长度界限 */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

/** 账户名字符集(建议,待确认):字母数字下划线连字符 */
export const USERNAME_RE = /^[A-Za-z0-9_-]+$/;

/** 根管理员 env 默认值:未配置即启用默认账户,部署侧经 env 覆盖 */
export const ROOT_ADMIN_USERNAME_DEFAULT = "admin";
export const ROOT_ADMIN_PASSWORD_DEFAULT = "123456asd";

/** 根管理员环境变量(PM_ROOT_USERNAME/PM_ROOT_PASSWORD)契约 */
export const rootAdminEnvSchema = z.object({
  username: z.string().min(USERNAME_MIN).max(USERNAME_MAX).regex(USERNAME_RE),
  password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
});

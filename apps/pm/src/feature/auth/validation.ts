/**
 * 认证域校验单一真源:账户名/密码界限常量与注册 wire 契约。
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

/** POST /api/auth/register 请求体 */
export const registerInputSchema = z.object({
  username: z.string().min(USERNAME_MIN).max(USERNAME_MAX).regex(USERNAME_RE),
  password: z.string().min(PASSWORD_MIN).max(PASSWORD_MAX),
});

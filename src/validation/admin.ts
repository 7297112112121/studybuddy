/**
 * admin 域校验规则单一来源:agent 表单界限与角色值域,服务端 schema、
 * Better Auth 插件配置与客户端提交门同源引用。
 */

export const ADMIN_AGENT_NAME_MAX = 100;
export const ADMIN_AGENT_SYSTEM_PROMPT_MAX = 8000;

/** 角色值域:admin 插件配置与守卫判定同源。 */
export const USER_ROLE = "user";
export const ADMIN_ROLE = "admin";

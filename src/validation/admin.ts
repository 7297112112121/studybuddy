/**
 * admin 域校验规则单一来源:agent 表单界限与角色值域,服务端 schema、
 * Better Auth 插件配置与客户端提交门同源引用。
 */

export const ADMIN_AGENT_NAME_MAX = 100;
export const ADMIN_AGENT_SYSTEM_PROMPT_MAX = 8000;

/** 框架约束镜像(AgentScope ContextConfig/ReActConfig pydantic 界限):
 *  表单界限提示与服务端复验同源引用,勿复写字面值;开闭区间随框架
 *  gt/ge/le 语义,见各行注释。 */
export const CONTEXT_TRIGGER_RATIO_MAX = 0.9; // (0, 0.9]:下界开
export const CONTEXT_RESERVE_RATIO_MAX = 0.9; // (0, 0.9):上下界均开
export const CONTEXT_BUFFER_RATIO_MAX = 1; // [0, 1]:闭区间
export const REACT_GRACE_ITERS_MIN = 1; // 结构化输出宽限迭代 >0

/** 业务界限补齐(框架无约束但非正无意义,已经开发者确认):
 *  推理迭代至少 1 次、工具结果上限非负。 */
export const REACT_MAX_ITERS_MIN = 1;
export const CONTEXT_TOOL_RESULT_LIMIT_MIN = 0;

/** 长模板提交上限(技术默认,建议,待确认):压缩提示词与摘要模板同限。 */
export const ADMIN_AGENT_TEMPLATE_MAX = 20000;

/** 模型配置界限(技术默认,建议,待确认):显示名与模型名长度上限;
 *  baseUrl 覆盖官方凭据字段可选值。providerType 值域为框架凭据类型
 *  官方注册表(GET /credential/schemas),服务层动态校验,wire 层仅
 *  非空约束。 */
export const MODEL_CONFIG_NAME_MAX = 100;
export const MODEL_CONFIG_MODEL_MAX = 200;
export const MODEL_CONFIG_BASE_URL_MAX = 2000;

/** 角色值域:admin 插件配置与守卫判定同源。 */
export const USER_ROLE = "user";
export const ADMIN_ROLE = "admin";

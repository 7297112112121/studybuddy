/**
 * model-config 域校验单一真源:模型配置界限(规则常量)、创建/修改请求
 * 契约与管理视图 wire 契约、框架凭据类型注册表项契约,及平台凭据引用
 * 清单出参契约(python 反查);界限为技术默认,待确认项见行内注释。
 */
import { z } from "zod";

/** 模型配置界限(技术默认,建议,待确认):显示名与模型名长度上限;
 *  baseUrl 覆盖官方凭据字段可选值。providerType 值域为框架凭据类型
 *  官方注册表(GET /credential/schemas),服务层动态校验,wire 层仅
 *  非空约束。 */
export const MODEL_CONFIG_NAME_MAX = 100;
export const MODEL_CONFIG_MODEL_MAX = 200;
export const MODEL_CONFIG_BASE_URL_MAX = 2000;

/** 上下文窗口 token 上限(USER-1):可空=未登记;null=清空,缺省=保留旧值。 */
const contextLimitSchema = z
  .number()
  .int("admin.error.contextLimitInvalid")
  .nonnegative("admin.error.contextLimitInvalid");

/** 模型配置创建:apiKey 必填;providerType 值域为框架凭据类型官方注册
 *  表,服务层动态校验,wire 层仅非空约束。 */
export const modelConfigCreateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.modelNameRequired")
    .max(MODEL_CONFIG_NAME_MAX, "admin.error.modelNameTooLong"),
  providerType: z.string().min(1, "admin.error.providerTypeRequired"),
  model: z
    .string()
    .min(1, "admin.error.modelRequired")
    .max(MODEL_CONFIG_MODEL_MAX, "admin.error.modelTooLong"),
  apiKey: z.string().min(1, "admin.error.apiKeyRequired"),
  baseUrl: z
    .string()
    .max(MODEL_CONFIG_BASE_URL_MAX, "admin.error.baseUrlTooLong")
    .optional(),
  contextLimit: contextLimitSchema.nullable().optional(),
});

export type ModelConfigCreateInput = z.infer<typeof modelConfigCreateSchema>;

/** 模型配置更新:全部可选;apiKey 缺省或空串 = 保留旧值(业务裁决),
 *  服务层组装框架凭据全量 payload 时补旧密钥。 */
export const modelConfigUpdateSchema = z.object({
  name: z
    .string()
    .min(1, "admin.error.modelNameRequired")
    .max(MODEL_CONFIG_NAME_MAX, "admin.error.modelNameTooLong")
    .optional(),
  providerType: z
    .string()
    .min(1, "admin.error.providerTypeRequired")
    .optional(),
  model: z
    .string()
    .min(1, "admin.error.modelRequired")
    .max(MODEL_CONFIG_MODEL_MAX, "admin.error.modelTooLong")
    .optional(),
  apiKey: z.string().optional(),
  baseUrl: z
    .string()
    .max(MODEL_CONFIG_BASE_URL_MAX, "admin.error.baseUrlTooLong")
    .optional(),
  contextLimit: contextLimitSchema.nullable().optional(),
});

export type ModelConfigUpdateInput = z.infer<typeof modelConfigUpdateSchema>;

/** 模型配置管理视图:密钥永不透出(api_key 只存框架凭据存储);
 *  credentialId 为框架凭据资源 id(非密),会话创建装配消费。 */
export const modelConfigViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  providerType: z.string(),
  model: z.string(),
  credentialId: z.string(),
  baseUrl: z.string().nullable(),
  contextLimit: z.number().int().nonnegative().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type ModelConfigView = z.infer<typeof modelConfigViewSchema>;
export const modelConfigViewsSchema = z.array(modelConfigViewSchema);

/** 官方凭据类型注册表项(类型判别值与展示名,表单下拉源)。 */
export const credentialTypeItemsSchema = z.array(
  z.object({ type: z.string(), title: z.string() }),
);

/** 平台凭据引用清单:内部读端点成功载荷——模型配置行关联的框架凭据
 *  引用(ownerId=凭据属主管理员),python 跨属主策略消费。 */
export const platformCredentialRefsSchema = z.object({
  refs: z.array(
    z.object({
      ownerId: z.string(),
      credentialId: z.string(),
    }),
  ),
});

export type PlatformCredentialRefs = z.infer<
  typeof platformCredentialRefsSchema
>;

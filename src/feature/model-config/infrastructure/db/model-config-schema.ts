/**
 * 文件作用:模型配置域的 drizzle 表定义;入参契约在 admin 域 request.ts,
 * 响应契约在 admin 域 response.ts(校验单一真源)。密钥不入 Next 库——
 * 落框架凭据存储(credentialId 关联,属主=管理员),模型配置行只持引用。
 */
import { index, snakeCase, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { position } from "@/feature/position/infrastructure/db/position-schema";

const pgTable = snakeCase.table;

/**
 * 作用:平台模型配置,管理员端唯一管理入口;名称唯一(业务裁决:禁止
 * 模型同名称);providerType 为框架凭据类型(官方注册表 11 种);
 * credentialId 指向框架凭据存储中管理员属主的凭据记录。
 */
export const modelConfig = pgTable("model_config", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  providerType: text().notNull(),
  model: text().notNull(),
  // 框架凭据存储中管理员属主凭据的资源 id(密钥唯一载体)
  credentialId: text().notNull(),
  // 创建该配置的管理员会话用户 id(框架凭据属主,跨属主策略回查键)
  ownerId: text().notNull(),
  // 非密钥配置,与凭据 payload 的 base_url 同值(官方可选字段),Next 行
  // 持副本供表单回显,免读框架凭据
  baseUrl: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * 作用:agent→模型配置绑定(1:1,业务裁决:agent 配置必须绑定模型才能
 * 保存);agent 记录本体在框架存储,绑定以框架 agent id 为键。删除模型
 * 配置时存在绑定的行被外键 restrict 阻止(业务裁决:阻止删除)。
 */
export const agentModelBinding = pgTable(
  "agent_model_binding",
  {
    agentId: text().primaryKey(),
    modelConfigId: uuid()
      .notNull()
      .references(() => modelConfig.id, { onDelete: "restrict" }),
  },
  (t) => [index("agent_model_binding_model_config").on(t.modelConfigId)],
);

/**
 * 作用:职位→模型配置绑定(1:1):按职位创建的用户级角色,其会话创建
 * 以所属职位的绑定装配模型配置;职位删除连带删绑定行,模型配置删除时
 * 存在绑定的行被外键 restrict 阻止(与 agent→模型绑定同裁决)。
 */
export const positionModelBinding = pgTable(
  "position_model_binding",
  {
    positionId: uuid()
      .primaryKey()
      .references(() => position.id, { onDelete: "cascade" }),
    modelConfigId: uuid()
      .notNull()
      .references(() => modelConfig.id, { onDelete: "restrict" }),
  },
  (t) => [index("position_model_binding_model_config").on(t.modelConfigId)],
);

/**
 * 文件作用:工具域的 drizzle 表定义;wire 契约在 src/feature/tool/validation.ts(校验单一真源)。工具元数据
 * 入 Next 库(平台管控真源),MCP 鉴权密钥不入本库——落框架凭据存储
 * (credentialId 关联,属主=管理员),工具行只持引用。
 */
import { sql } from "drizzle-orm";

import {
  boolean,
  index,
  jsonb,
  primaryKey,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:平台工具目录(管理员全域),启用门控与 agent 绑定的决策真源。
 * category 两分:internal(系统内部工具,实现=python 代码内注册表,
 * key 关联实现;随发版种子插入,默认启用)/ mcp(mcp工具,管理端表单
 * 录入,默认禁用;连接信息入表,鉴权凭据持框架凭据引用)。
 * 本期无删除工具(restrict 外键防带引用硬删,业务裁决)。
 */
export const tool = pgTable(
  "tool",
  {
    id: uuid().primaryKey().defaultRandom(),
    // internal | mcp(词汇在 validation 层,库层存判别值)
    category: text().notNull(),
    // 系统内部工具的注册表 key;mcp 工具为 NULL(部分唯一索引防重)
    key: text(),
    // 展示名,唯一(业务裁决:对齐 model_config.name 唯一口径)
    name: text().notNull().unique(),
    description: text().notNull().default(""),
    // 启用门控真源:禁用即物理踢出(同事务删 agent_tool_binding)
    enabled: boolean().notNull().default(false),
    // 工具组业务键(可空;非组成员 NULL)。同组成员共享组键,组级整体
    // 启停联动(整组出现或整组缺席,不可单勾);组语义属本列,agent 绑定
    // 仍按行落 agent_tool_binding,绑定模型不变
    toolGroupKey: text(),
    // 仅 mcp:是否本团队开发(纯展示,业务裁决)
    isTeamDeveloped: boolean().notNull().default(false),
    // mcp 连接配置(zod 判别联合约束形状:streamable_http | stdio);
    // 内部工具无连接配置(NULL,默认 '{}' 违反 wire 契约已废弃);
    // 敏感值应入凭据 payload,本列只持非敏感连接参数
    connectionConfig: jsonb(),
    // 框架凭据存储中管理员属主凭据的资源 id(鉴权密钥唯一载体),可空
    credentialId: text(),
    // 创建该工具的管理员会话用户 id(凭据属主)
    ownerId: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // key 部分唯一:mcp 行 key 为 NULL 不参与唯一约束
    uniqueIndex("tool_key_unique")
      .on(t.key)
      .where(sql`${t.key} is not null`),
    // 受影响 agent 反查(禁用弹窗)走本索引
    index("tool_category").on(t.category),
  ],
);

/**
 * 作用:agent→工具绑定(多对多,整组替换写入);agent 记录本体在框架
 * 存储,绑定以框架 agent id 为键(对齐 agent_model_binding 词汇)。
 * 写入时事务内行锁校验工具启用状态(规则 1 原子校验,业务裁决);
 * 禁用踢出即删本表关联行。
 */
export const agentToolBinding = pgTable(
  "agent_tool_binding",
  {
    agentId: text().notNull(),
    toolId: uuid()
      .notNull()
      .references(() => tool.id, { onDelete: "restrict" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.agentId, t.toolId] }),
    index("agent_tool_binding_tool").on(t.toolId),
  ],
);

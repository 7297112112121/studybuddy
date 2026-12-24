/**
 * 工具域表定义单测(归属单测轨):经 drizzle pgTable 元数据(getTableConfig)
 * 锁定表名/列集(snake_case 烘焙)/可空性/默认值/外键 restrict/复合主键与
 * 索引列(含部分唯一索引条件);落库真值归接口轨真依赖承接。
 */
import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { agentToolBinding, tool } from "@/db/schema";

/** 列清单转 name -> column 映射,便于按列断言。 */
function columnMap(table: Parameters<typeof getTableConfig>[0]) {
  const { columns } = getTableConfig(table);
  return Object.fromEntries(columns.map((c) => [c.name, c]));
}

/** 索引列包装归一为列名(1.0 RC:包装 config 对象或列实例)。 */
function indexColumnNames(columns: unknown[]): string[] {
  return columns.map((c) => {
    const wrapped = c as { name?: string; column?: { name: string } };
    return wrapped.name !== undefined ? wrapped.name : wrapped.column!.name;
  });
}

describe("tool 表", () => {
  const config = getTableConfig(tool);
  const cols = columnMap(tool);
  const dialect = new PgDialect();

  it("表名为 tool,列集恰为 13 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("tool");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "category",
      "connection_config",
      "created_at",
      "credential_id",
      "description",
      "enabled",
      "id",
      "is_team_developed",
      "key",
      "name",
      "owner_id",
      "tool_group_key",
      "updated_at",
    ]);
  });

  it("tool_group_key 为可空文本列(工具组归属,NULL 即未分组)", () => {
    expect(cols["tool_group_key"]?.notNull).toBe(false);
    expect(cols["tool_group_key"]?.columnType).toBe("PgText");
  });

  it("id 为主键的随机 uuid", () => {
    expect(cols["id"]?.primary).toBe(true);
    expect(cols["id"]?.columnType).toBe("PgUUID");
    expect(cols["id"]?.hasDefault).toBe(true);
  });

  it("category 为 notNull 文本列且无默认(判别值由写入方给出)", () => {
    expect(cols["category"]?.notNull).toBe(true);
    expect(cols["category"]?.columnType).toBe("PgText");
    expect(cols["category"]?.hasDefault).toBe(false);
  });

  it("key 为可空文本列(mcp 行为 NULL 不参与部分唯一索引)", () => {
    expect(cols["key"]?.notNull).toBe(false);
    expect(cols["key"]?.columnType).toBe("PgText");
  });

  it("name 为 notNull 唯一文本列(对齐 model_config.name 唯一口径)", () => {
    expect(cols["name"]?.notNull).toBe(true);
    expect(cols["name"]?.isUnique).toBe(true);
    expect(cols["name"]?.columnType).toBe("PgText");
  });

  it("description 为 notNull 文本列且默认空串(改动即有意变更,须同步本测试)", () => {
    expect(cols["description"]?.notNull).toBe(true);
    expect(cols["description"]?.hasDefault).toBe(true);
    expect((cols["description"] as { default?: unknown }).default).toBe("");
  });

  it("enabled 与 is_team_developed 为 notNull 布尔列且默认 false(改动即有意变更,须同步本测试)", () => {
    for (const name of ["enabled", "is_team_developed"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgBoolean");
      expect((cols[name] as { default?: unknown }).default, name).toBe(false);
    }
  });

  it("connection_config 为可空 jsonb,credential_id 为可空文本(密钥不入本库)", () => {
    expect(cols["connection_config"]?.notNull).toBe(false);
    expect(cols["connection_config"]?.columnType).toBe("PgJsonb");
    expect(cols["credential_id"]?.notNull).toBe(false);
    expect(cols["credential_id"]?.columnType).toBe("PgText");
  });

  it("owner_id 为 notNull 文本列(凭据属主管理员)", () => {
    expect(cols["owner_id"]?.notNull).toBe(true);
    expect(cols["owner_id"]?.columnType).toBe("PgText");
  });

  it("created_at / updated_at 为 notNull 带时区时间戳且默认当前时刻", () => {
    for (const name of ["created_at", "updated_at"]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.hasDefault, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgTimestamp");
      expect(
        (cols[name] as { withTimezone?: boolean }).withTimezone,
        name,
      ).toBe(true);
    }
  });

  it("部分唯一索引 tool_key_unique 落在 key 列且条件为 key 非空", () => {
    const idx = config.indexes.find((i) => i.config.name === "tool_key_unique");
    expect(idx).toBeDefined();
    expect(idx!.config.unique).toBe(true);
    expect(indexColumnNames(idx!.config.columns)).toEqual(["key"]);
    const whereSql = dialect.sqlToQuery(idx!.config.where!).sql;
    expect(whereSql).toContain("key");
    expect(whereSql).toContain("is not null");
  });

  it("索引 tool_category 落在 category 列(受影响 agent 反查)", () => {
    const idx = config.indexes.find((i) => i.config.name === "tool_category");
    expect(idx).toBeDefined();
    expect(idx!.config.unique).toBe(false);
    expect(indexColumnNames(idx!.config.columns)).toEqual(["category"]);
  });
});

describe("agent_tool_binding 表", () => {
  const config = getTableConfig(agentToolBinding);
  const cols = columnMap(agentToolBinding);

  it("表名为 agent_tool_binding,列集恰为 3 列", () => {
    expect(config.name).toBe("agent_tool_binding");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "agent_id",
      "created_at",
      "tool_id",
    ]);
  });

  it("agent_id 为 notNull 文本列(框架 agent id 键)", () => {
    expect(cols["agent_id"]?.notNull).toBe(true);
    expect(cols["agent_id"]?.columnType).toBe("PgText");
  });

  it("tool_id 为 notNull uuid,外键 restrict 指向 tool.id", () => {
    expect(cols["tool_id"]?.notNull).toBe(true);
    expect(cols["tool_id"]?.columnType).toBe("PgUUID");
    const fk = config.foreignKeys.find(
      (k) =>
        k.reference().columns[0]?.name === "tool_id" &&
        k.reference().foreignColumns[0]?.name === "id",
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("restrict");
  });

  it("复合主键落在 (agent_id, tool_id)", () => {
    expect(config.primaryKeys).toHaveLength(1);
    const pk = config.primaryKeys[0]!;
    expect(pk.columns.map((c) => c.name)).toEqual(["agent_id", "tool_id"]);
  });

  it("created_at 为 notNull 带时区时间戳且默认当前时刻", () => {
    expect(cols["created_at"]?.notNull).toBe(true);
    expect(cols["created_at"]?.hasDefault).toBe(true);
    expect(cols["created_at"]?.columnType).toBe("PgTimestamp");
    expect(
      (cols["created_at"] as { withTimezone?: boolean }).withTimezone,
    ).toBe(true);
  });

  it("索引 agent_tool_binding_tool 落在 tool_id 列", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === "agent_tool_binding_tool",
    );
    expect(idx).toBeDefined();
    expect(indexColumnNames(idx!.config.columns)).toEqual(["tool_id"]);
  });
});

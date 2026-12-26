/**
 * 模型配置域表定义单测(归属单测轨):经 drizzle pgTable 元数据(getTableConfig)
 * 锁定表名/列集(snake_case 烘焙)/可空性/主键唯一/默认值/外键 restrict 与
 * 索引列;落库真值归接口轨真依赖承接。
 */
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { agentModelBinding, modelConfig } from "@/db/schema";

/** 列清单转 name -> column 映射,便于按列断言。 */
function columnMap(table: Parameters<typeof getTableConfig>[0]) {
  const { columns } = getTableConfig(table);
  return Object.fromEntries(columns.map((c) => [c.name, c]));
}

describe("model_config 表", () => {
  const config = getTableConfig(modelConfig);
  const cols = columnMap(modelConfig);

  it("表名为 model_config,列集恰为 10 列(snake_case 烘焙)", () => {
    expect(config.name).toBe("model_config");
    expect(config.columns.map((c) => c.name).sort()).toEqual([
      "base_url",
      "context_limit",
      "created_at",
      "credential_id",
      "id",
      "model",
      "name",
      "owner_id",
      "provider_type",
      "updated_at",
    ]);
  });

  it("id 为主键的随机 uuid", () => {
    expect(cols["id"]?.primary).toBe(true);
    expect(cols["id"]?.columnType).toBe("PgUUID");
    expect(cols["id"]?.hasDefault).toBe(true);
  });

  it("name 列 notNull 且唯一", () => {
    expect(cols["name"]?.notNull).toBe(true);
    expect(cols["name"]?.isUnique).toBe(true);
    expect(cols["name"]?.columnType).toBe("PgText");
  });

  it("providerType/model/credentialId/ownerId 均 notNull 文本列", () => {
    for (const name of [
      "provider_type",
      "model",
      "credential_id",
      "owner_id",
    ]) {
      expect(cols[name]?.notNull, name).toBe(true);
      expect(cols[name]?.columnType, name).toBe("PgText");
    }
  });

  it("baseUrl 可空(官方可选字段副本)", () => {
    expect(cols["base_url"]?.notNull).toBe(false);
    expect(cols["base_url"]?.columnType).toBe("PgText");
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
});

describe("agent_model_binding 表", () => {
  const config = getTableConfig(agentModelBinding);
  const cols = columnMap(agentModelBinding);

  it("表名为 agent_model_binding,agent_id 为主键文本列", () => {
    expect(config.name).toBe("agent_model_binding");
    expect(cols["agent_id"]?.primary).toBe(true);
    expect(cols["agent_id"]?.columnType).toBe("PgText");
  });

  it("model_config_id notNull uuid,外键 restrict 指向 model_config.id", () => {
    expect(cols["model_config_id"]?.notNull).toBe(true);
    expect(cols["model_config_id"]?.columnType).toBe("PgUUID");
    const fk = config.foreignKeys.find(
      (k) =>
        k.reference().columns[0]?.name === "model_config_id" &&
        k.reference().foreignColumns[0]?.name === "id",
    );
    expect(fk).toBeDefined();
    expect(fk?.onDelete).toBe("restrict");
  });

  it("索引 agent_model_binding_model_config 落在 model_config_id 列", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === "agent_model_binding_model_config",
    );
    expect(idx).toBeDefined();
    const idxCols = idx!.config.columns.map((c) =>
      // 1.0 RC:索引列包装为 config 对象或列实例,取列名归一
      "name" in c ? c.name : (c as { column: { name: string } }).column.name,
    );
    expect(idxCols).toEqual(["model_config_id"]);
  });
});

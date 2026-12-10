/**
 * /api/internal/tool-assembly 装配收敛真依赖接口测试:直接调用 route
 * handler,真实 Postgres——工具行与绑定行直插(纯外键最小字段,前置造数
 * 不是断言目标),期望以裸读表为准不由被测查询层推导(对齐接口测试
 * 纪律:真依赖、期望值独立)。场景编号对照《场景测试用例表》B4。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";

import { GET } from "@/app/api/internal/tool-assembly/route";
import { API_ROUTES } from "@/app/api/routes";
import { db } from "@/config/db";
import { agentToolBinding, tool } from "@/db/schema";

const ORIGIN = "http://localhost";
const TOKEN = process.env.AGENT_SERVICE_TOKEN ?? "endpoint-test-token";
process.env.AGENT_SERVICE_TOKEN = TOKEN;

afterAll(async () => {
  // 清理本文件造数残留(含历史红跑残留:按 key 前缀清绑定与工具行)
  const stale = await db
    .select({ id: tool.id })
    .from(tool)
    .where(like(tool.key, "t2real-%"));
  for (const row of stale) {
    await db
      .delete(agentToolBinding)
      .where(eq(agentToolBinding.toolId, row.id));
    await db.delete(tool).where(eq(tool.id, row.id));
  }
  await db.$client.end();
});

/** 造数:启用中的内部工具 + agent 绑定(唯一 key/name 随机后缀防碰撞)。 */
async function makeEnabledInternalTool(
  tag: string,
): Promise<{ toolId: string; agentId: string; key: string }> {
  const suffix = crypto.randomUUID().slice(0, 8);
  const key = `t2real-${tag}-${suffix}`;
  const [row] = await db
    .insert(tool)
    .values({
      category: "internal",
      key,
      name: `T2装配-${tag}-${suffix}`,
      description: "",
      enabled: true,
      ownerId: "system",
    })
    .returning();
  const agentId = `agent-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(agentToolBinding).values({ agentId, toolId: row.id });
  return { toolId: row.id, agentId, key };
}

function assemblyRequest(agentId: string): Request {
  return new Request(
    `${ORIGIN}${API_ROUTES.internalToolAssembly}?agentId=${encodeURIComponent(agentId)}`,
    { method: "GET", headers: { "x-service-token": TOKEN } },
  );
}

describe("B4 装配清单随启用状态收敛(真依赖)", () => {
  it("启用绑定工具出现在装配清单;禁用后即时消失", async () => {
    const { toolId, agentId, key } = await makeEnabledInternalTool("b4");

    const enabledResponse = await GET(assemblyRequest(agentId));
    const enabledBody = await enabledResponse.json();
    expect(enabledBody.ok).toBe(true);
    expect(enabledBody.data.tools).toEqual([
      expect.objectContaining({ kind: "internal", key }),
    ]);

    // 模拟禁用(踢出事务归 admin-tools B5 专门验证;此处只证装配收敛)
    await db.update(tool).set({ enabled: false }).where(eq(tool.id, toolId));

    const disabledResponse = await GET(assemblyRequest(agentId));
    const disabledBody = await disabledResponse.json();
    expect(disabledBody.ok).toBe(true);
    expect(disabledBody.data.tools).toEqual([]);

    // 清理:先删绑定(FK restrict)再删工具行
    await db
      .delete(agentToolBinding)
      .where(eq(agentToolBinding.toolId, toolId));
    await db.delete(tool).where(eq(tool.id, toolId));
  });
});

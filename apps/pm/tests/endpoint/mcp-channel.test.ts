/**
 * 接口轨:MCP 端点全链路(真依赖直调+落库真值,B-02 原生 JSON-RPC 不引客户端)。
 * 覆盖 AC-1~4:initialize/tools-list 往返、查改删真落库、取号连号、凭证缺失归一。
 * 自造 token/条目/类型自清理(条目软删,类型软删,token/号占用行删除)。
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { eq, inArray } from "drizzle-orm";

import { db } from "@/config/db";
import { cliToken, entry, numberingType, user } from "@/db/schema";
import { POST as mcpPost } from "@/app/api/mcp/route";
import { jsonRequest, uniqueSuffix, uniqueTypeKey } from "./helpers";

const PROBE_TOKEN = `mcp-endpoint-${uniqueSuffix()}`;
const TOKEN_HASH = createHash("sha256").update(PROBE_TOKEN).digest("hex");
const AUTH = { authorization: `Bearer ${PROBE_TOKEN}` };
const USER_ID = crypto.randomUUID();

/** SDK auto 响应可能为单 JSON 或 SSE 帧,统一取首个 JSON-RPC 结果 */
async function readMcpResult(
  response: Response,
): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (text.trim().startsWith("{")) {
    return JSON.parse(text) as Record<string, unknown>;
  }
  const dataLine = text.split("\n").find((line) => line.startsWith("data: "));
  if (!dataLine) {
    throw new Error(`unexpected empty MCP response: ${text.slice(0, 120)}`);
  }
  return JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
}

async function rpc(
  method: string,
  params: unknown,
  id: number,
): Promise<Record<string, unknown>> {
  const response = await mcpPost(
    jsonRequest(
      "/api/mcp",
      "POST",
      { jsonrpc: "2.0", id, method, params },
      {
        ...AUTH,
        accept: "application/json, text/event-stream",
      },
    ),
  );
  expect(response.status).toBe(200);
  return readMcpResult(response);
}

let createdTypeKey = "";
let createdTypeId = "";
let createdEntryId = "";

beforeAll(async () => {
  const now = new Date();
  await db.insert(user).values({
    id: USER_ID,
    name: `mcp_ep_${uniqueSuffix()}`,
    username: `mcp_ep_${uniqueSuffix()}`,
    createdAt: now,
    updatedAt: now,
  });
  await db
    .insert(cliToken)
    .values({ userId: USER_ID, tokenHash: TOKEN_HASH })
    .onConflictDoUpdate({
      target: cliToken.userId,
      set: { tokenHash: TOKEN_HASH },
    });
});

afterAll(async () => {
  if (createdEntryId) {
    await db.delete(entry).where(eq(entry.id, createdEntryId));
  }
  if (createdTypeId) {
    await db.delete(numberingType).where(eq(numberingType.id, createdTypeId));
  }
  await db.delete(cliToken).where(inArray(cliToken.tokenHash, [TOKEN_HASH]));
  await db.delete(user).where(eq(user.id, USER_ID));
});

describe("MCP 端点 /api/mcp", () => {
  it("M-01 无凭证:401 明确提示(AC-4)", async () => {
    const response = await mcpPost(
      jsonRequest("/api/mcp", "POST", {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {},
      }),
    );
    expect(response.status).toBe(401);
    const body = (await response.json()) as { message?: string };
    expect(body.message).toContain("token");
  });

  it("M-02 initialize+tools/list:11 工具齐(AC-1 面)", async () => {
    const init = await rpc(
      "initialize",
      {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "endpoint-test", version: "0.0.1" },
      },
      1,
    );
    const initResult = init.result as { serverInfo?: { name?: string } };
    expect(initResult.serverInfo?.name).toBe("studybuddy-pm");

    const listed = await rpc("tools/list", {}, 2);
    const tools = (listed.result as { tools?: { name: string }[] }).tools ?? [];
    expect(tools).toHaveLength(11);
    expect(tools.map((t) => t.name)).toContain("issue_number");
    expect(tools.map((t) => t.name)).toContain("save_entry");
  });

  it("M-03 新建→读→写→删 全链路真落库(AC-1/AC-2)", async () => {
    const name = `mcp_ep_${uniqueSuffix()}`;
    const created = await rpc(
      "tools/call",
      {
        name: "create_entry",
        arguments: {
          dir: "docs/root",
          name,
          type: "doc",
          content: "M-03 初始",
        },
      },
      3,
    );
    const createdPayload = (
      created.result as { structuredContent?: { entry?: { id: string } } }
    ).structuredContent;
    createdEntryId = createdPayload?.entry?.id ?? "";
    expect(createdEntryId).not.toBe("");
    expect(created.isError).toBeUndefined();

    const read = await rpc(
      "tools/call",
      { name: "get_entry", arguments: { id: createdEntryId } },
      4,
    );
    const readPayload = (
      read.result as { structuredContent?: { files?: { content: string }[] } }
    ).structuredContent;
    expect(readPayload?.files?.[0]?.content).toBe("M-03 初始");

    const saved = await rpc(
      "tools/call",
      {
        name: "save_entry",
        arguments: { id: createdEntryId, content: "M-03 更新", version: 1 },
      },
      5,
    );
    expect(saved.isError).toBeUndefined();
    const savedPayload = (
      saved.result as { structuredContent?: { entry?: { version: number } } }
    ).structuredContent;
    expect(savedPayload?.entry?.version).toBe(2);

    const deleted = await rpc(
      "tools/call",
      { name: "delete_entry", arguments: { id: createdEntryId } },
      6,
    );
    expect(deleted.isError).toBeUndefined();
  });

  it("M-04 目标不存在:isError+明确文案无堆栈(AC-4/R-02)", async () => {
    const called = await rpc(
      "tools/call",
      { name: "get_entry", arguments: { id: "no-such-id" } },
      7,
    );
    expect(called.result).toMatchObject({ isError: true });
    const text =
      (called.result as { content?: { text: string }[] }).content?.[0]?.text ??
      "";
    expect(text).toContain("不存在");
    expect(JSON.stringify(called)).not.toContain("stack");
  });

  it("M-05 取号连号:同类型两次取号各得不同编号(AC-3)", async () => {
    createdTypeKey = uniqueTypeKey();
    const created = await rpc(
      "tools/call",
      { name: "create_type", arguments: { typeKey: createdTypeKey } },
      8,
    );
    const typePayload = (
      created.result as { structuredContent?: { type?: { id: string } } }
    ).structuredContent;
    createdTypeId = typePayload?.type?.id ?? "";
    expect(createdTypeId).not.toBe("");

    const first = await rpc(
      "tools/call",
      { name: "issue_number", arguments: { typeId: createdTypeId } },
      9,
    );
    const second = await rpc(
      "tools/call",
      { name: "issue_number", arguments: { typeId: createdTypeId } },
      10,
    );
    const n1 = (first.result as { structuredContent?: { number?: number } })
      .structuredContent?.number;
    const n2 = (second.result as { structuredContent?: { number?: number } })
      .structuredContent?.number;
    expect(n1).toBe(1);
    expect(n2).toBe(2);
  });
});

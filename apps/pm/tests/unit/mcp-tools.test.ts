/**
 * MCP 工具面单测(S-01~S-07;S-08 认证前置)。
 * mock 边界:被测层 mcp 的相邻依赖是两域用例与 auth verifyToken(单测纪律)。
 * 注册表为契约单一真源,S-01/S-02 断言声明面;S-04~S-07 断言透传参数。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const authStub = vi.hoisted(() => ({
  verifyToken: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  verifyToken: authStub.verifyToken,
}));

const contentStub = vi.hoisted(() => ({
  listEntries: vi.fn(),
  getEntry: vi.fn(),
  createEntry: vi.fn(),
  saveEntry: vi.fn(),
  deleteEntry: vi.fn(),
}));

vi.mock("@/feature/content", () => contentStub);

const numberingStub = vi.hoisted(() => ({
  listNumberingTypes: vi.fn(),
  createNumberingType: vi.fn(),
  deleteNumberingType: vi.fn(),
  updateNumberingBaseline: vi.fn(),
  issueNumber: vi.fn(),
  listIssuedNumbers: vi.fn(),
}));

vi.mock("@/feature/numbering", () => numberingStub);

import {
  mcpToolSpecs,
  entryToolSpecs,
  numberingToolSpecs,
  handleMcpRequest,
  toToolErrorOutcome,
} from "@/feature/mcp";
import { API_ERROR, ApiError } from "@/config/error";

describe("MCP 工具面", () => {
  beforeEach(() => {
    for (const stub of [
      ...Object.values(contentStub),
      ...Object.values(numberingStub),
      authStub.verifyToken,
    ]) {
      stub.mockReset();
    }
  });

  it("S-01 工具注册完备:条目 5+编号 6=11,名称集合固定(AC-1/2/3 面齐)", () => {
    expect(entryToolSpecs).toHaveLength(5);
    expect(numberingToolSpecs).toHaveLength(6);
    expect(mcpToolSpecs.map((t) => t.name).sort()).toEqual(
      [
        "list_entries",
        "get_entry",
        "create_entry",
        "save_entry",
        "delete_entry",
        "list_types",
        "create_type",
        "delete_type",
        "set_baseline",
        "issue_number",
        "list_issued",
      ].sort(),
    );
    for (const spec of mcpToolSpecs) {
      expect(spec.description.length).toBeGreaterThan(0);
    }
  });

  it("S-02 参数校验单一真源:save_entry 拒逃逸路径,create_entry 拒越界目录(R-01)", () => {
    const saveSpec = mcpToolSpecs.find((t) => t.name === "save_entry");
    expect(
      saveSpec?.inputSchema.safeParse({
        path: "../escape.md",
        content: "x",
        version: 1,
      }).success,
    ).toBe(false);
    const createSpec = mcpToolSpecs.find((t) => t.name === "create_entry");
    expect(
      createSpec?.inputSchema.safeParse({
        dir: "scripts",
        name: "x",
        type: "doc",
      }).success,
    ).toBe(false);
  });

  it("S-03 错误归一:ApiError(NOT_FOUND)→ 明确文案无堆栈(R-02)", () => {
    const outcome = toToolErrorOutcome(new ApiError(API_ERROR.NOT_FOUND));
    expect(outcome.text).toBe("目标内容不存在或已删除");
    expect(JSON.stringify(outcome.structured)).not.toContain("stack");
  });

  it("S-04 查询透传:get_entry 直调域用例并回结构化载荷(AC-1)", async () => {
    contentStub.getEntry.mockResolvedValue({
      entry: { id: "e1", name: "adr-1" },
      files: [{ path: "content.md", content: "正文" }],
    });
    const spec = mcpToolSpecs.find((t) => t.name === "get_entry");
    const outcome = await spec?.handler("u1", { id: "e1" });
    expect(contentStub.getEntry).toHaveBeenCalledWith("u1", "e1");
    expect(outcome?.text.length).toBeGreaterThan(0);
  });

  it("S-05 写链透传:save_entry 参数完整直达 saveEntry(AC-2)", async () => {
    contentStub.saveEntry.mockResolvedValue({ id: "e1", version: 2 });
    const spec = mcpToolSpecs.find((t) => t.name === "save_entry");
    const outcome = await spec?.handler("u1", {
      id: "e1",
      content: "新正文",
      version: 1,
    });
    expect(contentStub.saveEntry).toHaveBeenCalledWith("u1", "e1", {
      content: "新正文",
      version: 1,
    });
    expect(outcome?.text.length).toBeGreaterThan(0);
  });

  it("S-06 取号透传:issue_number 直调域用例(AC-3)", async () => {
    numberingStub.issueNumber.mockResolvedValue({
      id: "i1",
      typeId: "t1",
      number: 42,
    });
    const spec = mcpToolSpecs.find((t) => t.name === "issue_number");
    const outcome = await spec?.handler("u1", { typeId: "t1" });
    expect(numberingStub.issueNumber).toHaveBeenCalledWith("u1", "t1");
    expect(outcome?.structured?.number).toBe(42);
  });

  it("S-07 删除透传:delete_entry 直调域用例(D-03 含删除)", async () => {
    contentStub.deleteEntry.mockResolvedValue(undefined);
    const spec = mcpToolSpecs.find((t) => t.name === "delete_entry");
    await spec?.handler("u1", { id: "e1" });
    expect(contentStub.deleteEntry).toHaveBeenCalledWith("u1", "e1");
  });

  it("S-08 认证前置:无 Bearer → 明确错误提示非堆栈(AC-4)", async () => {
    const response = await handleMcpRequest(
      new Request("http://localhost/api/mcp", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(401);
    const body = await response.json();
    expect(JSON.stringify(body)).toContain("token");
    expect(JSON.stringify(body)).not.toContain("stack");
  });
});

/**
 * 课堂代码运行端点族 route 壳单元测试(/api/classroom/run、run/input、
 * run/terminate):直调 route handler,证 handler 与交互运行用例的接线
 * (入参透传、userId 绑定)与 JSON 兜底;契约切面真值归契约切面测试
 * (会话与校验相邻层全桩)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, runMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  runMocks: {
    startInteractiveRunSession: vi.fn(),
    submitInteractiveRun: vi.fn(),
    terminateInteractiveRun: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock(
  "@/feature/classroom/application/usecases/interactive-run",
  () => runMocks,
);

import { POST as runPOST } from "@/app/api/classroom/run/route";
import { POST as inputPOST } from "@/app/api/classroom/run/input/route";
import { POST as terminatePOST } from "@/app/api/classroom/run/terminate/route";

const SESSION = {
  user: { id: "u-1", name: "学生甲", username: "stu1", role: "STUDENT" },
  session: { id: "s1", userId: "u-1", expiresAt: new Date() },
};

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  runMocks.startInteractiveRunSession.mockReset();
  runMocks.submitInteractiveRun.mockReset();
  runMocks.terminateInteractiveRun.mockReset();
  getCurrentSessionMock.mockResolvedValue(SESSION);
});

function post(body: unknown, raw = false): Request {
  return new Request("http://localhost/api/classroom/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

describe("运行端点族接线", () => {
  it("run POST:入参复验后透传 userId 与载荷,回会话标识视图", async () => {
    runMocks.startInteractiveRunSession.mockResolvedValue({
      sessionId: "s-9",
    });
    const response = await runPOST(
      post({ codeId: "c1", language: "python", content: "print(1)" }),
    );
    expect(runMocks.startInteractiveRunSession).toHaveBeenCalledWith("u-1", {
      codeId: "c1",
      language: "python",
      content: "print(1)",
    });
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { data?: unknown };
    expect(payload).toMatchObject({ data: { sessionId: "s-9" } });
  });

  it("input POST:空串允许提交(等价回车),透传会话标识与文本", async () => {
    runMocks.submitInteractiveRun.mockResolvedValue(undefined);
    const response = await inputPOST(post({ sessionId: "s-9", text: "" }));
    expect(runMocks.submitInteractiveRun).toHaveBeenCalledWith("u-1", {
      sessionId: "s-9",
      text: "",
    });
    expect(response.status).toBe(200);
  });

  it("terminate POST:透传会话标识,回已终止记录视图", async () => {
    runMocks.terminateInteractiveRun.mockResolvedValue({
      runId: "r-1",
      status: "terminated",
    });
    const response = await terminatePOST(post({ sessionId: "s-9" }));
    expect(runMocks.terminateInteractiveRun).toHaveBeenCalledWith("u-1", {
      sessionId: "s-9",
    });
    const payload = (await response.json()) as { data?: unknown };
    expect(payload).toMatchObject({
      data: { runId: "r-1", status: "terminated" },
    });
  });

  it("非法 JSON 体折算 null → 校验拒绝,用例不被调用", async () => {
    const response = await runPOST(post("not-json{{", true));
    expect(runMocks.startInteractiveRunSession).not.toHaveBeenCalled();
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

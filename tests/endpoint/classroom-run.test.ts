/**
 * /api/classroom/run 端点接口测试:直接调用 route handler(Request →
 * Response),真实 Postgres(compose.dev.yaml)。getCurrentSession 与
 * Piston 执行器桩接(逐例重置;Piston 容器非本轨真依赖,执行三臂经桩注
 * 入)。断言以 body 判别联合收口;落库/淘汰以裸读 classroom_run_record
 * 表为期望来源;覆盖:成功落库、未保存内容按载荷执行、滚动淘汰、跨用户
 * 越权、未登录拦截、入参超限。
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, executeOnPistonMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  executeOnPistonMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/feature/classroom/infrastructure/piston-client", () => ({
  executeOnPiston: executeOnPistonMock,
  PISTON_SERVICE_UNAVAILABLE: "service_unavailable",
}));

import { POST } from "@/app/api/classroom/run/route";
import { db } from "@/config/db";
import { API_ROUTES } from "@/config/routes";
import { classroomRunViewSchema } from "@/feature/classroom/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { classroomCode, classroomRunRecord, user } from "@/db/schema";

const RUN_URL = `http://localhost${API_ROUTES.classroomRun}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  executeOnPistonMock.mockReset();
  executeOnPistonMock.mockResolvedValue({
    status: "completed",
    stdout: "1",
    stderr: null,
    durationMs: 120,
    message: null,
  });
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "cls", username: "cls", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(纯外键最小字段——前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `cls-run-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `课堂运行接口-${tag}`,
    email: `${id}@cls.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 直插课堂代码行造号(归属目标)。 */
async function makeCode(ownerId: string, codeId?: string): Promise<string> {
  const id = codeId ?? crypto.randomUUID();
  await db.insert(classroomCode).values({
    id,
    userId: ownerId,
    name: `运行练习-${id.slice(0, 8)}`,
    content: "print('saved')",
    language: "python",
  });
  return id;
}

/** 裸读运行记录(期望来源,不经被测查询层)。 */
async function bareRunRows(codeId: string) {
  return db
    .select()
    .from(classroomRunRecord)
    .where(eq(classroomRunRecord.codeId, codeId));
}

function post(body: unknown): Request {
  return new Request(RUN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/classroom/run", () => {
  it("登录用户运行名下代码:执行按载荷内容发起(无需先保存),结果落库且响应过契约", async () => {
    const ownerId = await makeUser("ok");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);
    executeOnPistonMock.mockResolvedValue({
      status: "completed",
      stdout: "1\n2",
      stderr: null,
      durationMs: 120,
      message: null,
    });

    const response = await POST(
      post({ codeId, language: "python", content: "print(1)" }),
    );
    const body = await response.json();

    expect(executeOnPistonMock).toHaveBeenCalledWith({
      language: "python",
      content: "print(1)",
    });
    expect(body.ok).toBe(true);
    expect(body.data.status).toBe("completed");
    expect(classroomRunViewSchema.safeParse(body.data).success).toBe(true);
    const rows = await bareRunRows(codeId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      codeId,
      language: "python",
      status: "completed",
      stdout: "1\n2",
      durationMs: 120,
    });
  });

  it("超时臂:引擎 TO 映射已超时记录落库", async () => {
    const ownerId = await makeUser("timeout");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);
    executeOnPistonMock.mockResolvedValue({
      status: "timeout",
      stdout: null,
      stderr: null,
      durationMs: 10000,
      message: "Execution timed out",
    });

    const response = await POST(
      post({ codeId, language: "python", content: "while True: pass" }),
    );
    const body = await response.json();

    expect(body.data.status).toBe("timeout");
    const rows = await bareRunRows(codeId);
    expect(rows[0].status).toBe("timeout");
  });

  it("滚动淘汰:第 11 次运行后最早一条被删,保留恰为 10 条", async () => {
    const ownerId = await makeUser("keep");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);
    for (let index = 0; index < 10; index += 1) {
      await db.insert(classroomRunRecord).values({
        codeId,
        language: "python",
        status: "completed",
        stdout: null,
        stderr: null,
        durationMs: index,
        createdAt: new Date(
          new Date("2026-12-01T00:00:00.000Z").getTime() + index * 1000,
        ),
      });
    }

    await POST(post({ codeId, language: "python", content: "print(1)" }));

    const rows = await bareRunRows(codeId);
    expect(rows).toHaveLength(10);
    const createdAtList = rows
      .map((row) => row.createdAt.getTime())
      .sort((a, b) => a - b);
    expect(createdAtList[0]).toBe(
      new Date("2026-12-01T00:00:01.000Z").getTime(),
    );
  });

  it("跨用户运行他人代码:归一未找到(NOT_FOUND),库内无新记录且原数据未动", async () => {
    const ownerId = await makeUser("owner");
    const intruderId = await makeUser("intruder");
    const codeId = await makeCode(ownerId);
    signIn(intruderId);

    const response = await POST(
      post({ codeId, language: "python", content: "print(1)" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("NOT_FOUND");
    const rows = await bareRunRows(codeId);
    expect(rows).toHaveLength(0);
    const saved = await db
      .select()
      .from(classroomCode)
      .where(
        and(eq(classroomCode.id, codeId), eq(classroomCode.userId, ownerId)),
      );
    expect(saved).toHaveLength(1);
    expect(saved[0].content).toBe("print('saved')");
  });

  it("未登录:归一未授权(UNAUTHORIZED),不发起执行", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await POST(
      post({ codeId: "c1", language: "python", content: "print(1)" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
    expect(executeOnPistonMock).not.toHaveBeenCalled();
  });

  it("内容超 64KB:归一输入无效(INVALID_INPUT)并携字段级错误,不发起执行", async () => {
    const ownerId = await makeUser("limit");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);

    const response = await POST(
      post({ codeId, language: "python", content: "a".repeat(65537) }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(executeOnPistonMock).not.toHaveBeenCalled();
  });
});

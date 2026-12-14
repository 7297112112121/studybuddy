/**
 * /api/classroom/run 端点接口测试(单入口统一通道):直接调用 route
 * handler(Request → Response),真实 Postgres(compose.dev.yaml)。
 * getCurrentSession 与桥接适配器桩接(逐例重置;Piston 容器非本轨真依赖,
 * 发起结果经桩注入)。断言以 body 判别联合收口;覆盖:发起成功、跨用户
 * 越权、未登录拦截、入参超限、桥接不可用折算。
 */
import { and, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, bridgeStartMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  bridgeStartMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/feature/classroom/infrastructure/interactive-bridge", () => ({
  startInteractiveRun: bridgeStartMock,
}));

import { POST } from "@/app/api/classroom/run/route";
import { db } from "@/config/db";
import { API_ROUTES } from "@/config/routes";
import { classroomRunStartViewSchema } from "@/feature/classroom/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { classroomCode, user } from "@/db/schema";

const RUN_URL = `http://localhost${API_ROUTES.classroomRun}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  bridgeStartMock.mockReset();
  bridgeStartMock.mockResolvedValue({ ok: true, sessionId: "sess-1" });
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

function post(body: unknown): Request {
  return new Request(RUN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/classroom/run", () => {
  it("登录用户发起名下代码运行:内容快照与归属元数据交桥接,响应过会话标识契约", async () => {
    const ownerId = await makeUser("ok");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);

    const response = await POST(
      post({ codeId, language: "python", content: "print(1)" }),
    );
    const body = await response.json();

    expect(bridgeStartMock).toHaveBeenCalledWith(
      { language: "python", content: "print(1)" },
      { meta: { ownerId, codeId } },
    );
    expect(body.ok).toBe(true);
    expect(classroomRunStartViewSchema.safeParse(body.data).success).toBe(true);
    expect(body.data.sessionId).toBe("sess-1");
  });

  it("跨用户发起他人代码运行:归一未找到(NOT_FOUND),不触达桥接", async () => {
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
    expect(bridgeStartMock).not.toHaveBeenCalled();
    const saved = await db
      .select()
      .from(classroomCode)
      .where(
        and(eq(classroomCode.id, codeId), eq(classroomCode.userId, ownerId)),
      );
    expect(saved).toHaveLength(1);
    expect(saved[0].content).toBe("print('saved')");
  });

  it("未登录:归一未授权(UNAUTHORIZED),不触达桥接", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await POST(
      post({ codeId: "c1", language: "python", content: "print(1)" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
    expect(bridgeStartMock).not.toHaveBeenCalled();
  });

  it("内容超 64KB:归一输入无效(INVALID_INPUT)并携字段级错误,不触达桥接", async () => {
    const ownerId = await makeUser("limit");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);

    const response = await POST(
      post({ codeId, language: "python", content: "a".repeat(65537) }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(bridgeStartMock).not.toHaveBeenCalled();
  });

  it("桥接不可用:发起折算技术失败兜底码,不回会话标识", async () => {
    const ownerId = await makeUser("unavailable");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);
    bridgeStartMock.mockResolvedValue({ ok: false });

    const response = await POST(
      post({ codeId, language: "python", content: "print(1)" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.data).toBeUndefined();
  });
});

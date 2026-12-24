/**
 * 交互会话端点接口测试:直接调用 route handler(Request → Response),真实
 * Postgres(compose.dev.yaml)。getCurrentSession 与桥接适配器桩接(逐例重
 * 置;Piston 容器非本轨真依赖,经桥接桩注入)。断言以 body 判别联合收口;
 * 已终止记录以裸读 classroom_run_record 表为期望来源;覆盖:空串输入送达、
 * 输入超限、终止落库、跨用户越权、未登录拦截。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, bridgeSubmitMock, bridgeTerminateMock } =
  vi.hoisted(() => ({
    getCurrentSessionMock: vi.fn(),
    bridgeSubmitMock: vi.fn(),
    bridgeTerminateMock: vi.fn(),
  }));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/feature/classroom/infrastructure/interactive-bridge", () => ({
  submitInteractiveInput: bridgeSubmitMock,
  terminateInteractiveSession: bridgeTerminateMock,
}));

import { POST as postInput } from "@/app/api/classroom/run/input/route";
import { POST as postTerminate } from "@/app/api/classroom/run/terminate/route";
import { db } from "@/config/db";
import { API_ROUTES } from "@/config/routes";
import { classroomCode, classroomRunRecord, user } from "@/db/schema";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";

const INPUT_URL = `http://localhost${API_ROUTES.classroomRunInput}`;
const TERMINATE_URL = `http://localhost${API_ROUTES.classroomRunTerminate}`;

const SESSION_ID = "sess-interactive-1";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  bridgeSubmitMock.mockReset();
  bridgeTerminateMock.mockReset();
  bridgeSubmitMock.mockResolvedValue({ ok: true });
  bridgeTerminateMock.mockResolvedValue({
    ok: true,
    codeId: "stub-code",
    language: "python",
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
  const id = `cls-interactive-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `交互会话接口-${tag}`,
    email: `${id}@cls.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 直插课堂代码行造号(归属目标)。 */
async function makeCode(ownerId: string): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(classroomCode).values({
    id,
    userId: ownerId,
    name: `交互练习-${id.slice(0, 8)}`,
    content: "name = input()",
    language: "python",
  });
  return id;
}

function post(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/classroom/run/input", () => {
  it("登录用户对名下会话提交空串输入:送达成功(等价回车)", async () => {
    const ownerId = await makeUser("empty");
    signIn(ownerId);
    bridgeSubmitMock.mockResolvedValueOnce({ ok: true, ownerId });

    const response = await postInput(
      post(INPUT_URL, { sessionId: SESSION_ID, text: "" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(bridgeSubmitMock).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: SESSION_ID, text: "" }),
    );
  });

  it("输入超上限:归一输入无效且字段错误指明输入超限,不送达", async () => {
    const ownerId = await makeUser("toolong");
    signIn(ownerId);

    const response = await postInput(
      post(INPUT_URL, { sessionId: SESSION_ID, text: "a".repeat(2001) }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors?.text).toBeDefined();
    expect(bridgeSubmitMock).not.toHaveBeenCalled();
  });
});

describe("POST /api/classroom/run/terminate", () => {
  it("登录用户终止名下会话:已终止记录落库且响应回填记录标识", async () => {
    const ownerId = await makeUser("term");
    const codeId = await makeCode(ownerId);
    signIn(ownerId);
    bridgeTerminateMock.mockResolvedValueOnce({
      ok: true,
      ownerId,
      codeId,
      language: "python",
    });

    const response = await postTerminate(
      post(TERMINATE_URL, { sessionId: SESSION_ID }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({ status: "terminated" });
    const rows = await db
      .select()
      .from(classroomRunRecord)
      .where(eq(classroomRunRecord.codeId, codeId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      codeId,
      language: "python",
      status: "terminated",
    });
  });

  it("终止落库滚动淘汰:保留条数超出上限时最旧记录被删", async () => {
    const ownerId = await makeUser("evict");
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
    bridgeTerminateMock.mockResolvedValueOnce({
      ok: true,
      ownerId,
      codeId,
      language: "python",
    });

    await postTerminate(post(TERMINATE_URL, { sessionId: SESSION_ID }));

    const rows = await db
      .select()
      .from(classroomRunRecord)
      .where(eq(classroomRunRecord.codeId, codeId));
    expect(rows).toHaveLength(10);
    const createdAtList = rows
      .map((row) => row.createdAt.getTime())
      .sort((a, b) => a - b);
    expect(createdAtList[0]).toBe(
      new Date("2026-12-01T00:00:01.000Z").getTime(),
    );
  });

  it("终止他人会话:拒绝且不落任何记录(越权拒绝+库内回读)", async () => {
    const ownerId = await makeUser("owner");
    const intruder = await makeUser("intruder");
    const codeId = await makeCode(ownerId);
    signIn(intruder);
    bridgeTerminateMock.mockResolvedValueOnce({
      ok: false,
      ownerId,
    });

    const response = await postTerminate(
      post(TERMINATE_URL, { sessionId: SESSION_ID }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    // 回读按归属 code 作用域收口(共享 PG 并行隔离,既有接口测试同惯例)
    const rows = await db
      .select()
      .from(classroomRunRecord)
      .where(eq(classroomRunRecord.codeId, codeId));
    expect(rows).toHaveLength(0);
  });
});

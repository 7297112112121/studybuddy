/**
 * 交互会话下行流端点(SSE)route 壳单元测试
 * (src/app/api/classroom/run/stream/route.ts):直调 route handler,证
 * 会话守卫与归属校验(401/404 归一)、SSE 帧格式与响应头、事件流自然收束
 * 与客户端断开收口;桥接事件泵真值归桥接单测(全桩相邻下一层)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClassroomRunStreamEvent } from "@/feature/classroom/validation";

const { getCurrentSessionMock, bridgeMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  bridgeMocks: {
    getStreamSessionOwner: vi.fn(),
    subscribeEvents: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock(
  "@/feature/classroom/infrastructure/interactive-bridge",
  () => bridgeMocks,
);

import { GET as streamGET } from "@/app/api/classroom/run/stream/route";

const SESSION = {
  user: { id: "u-1", name: "学生甲", username: "stu1", role: "STUDENT" },
  session: { id: "s1", userId: "u-1", expiresAt: new Date() },
};

/** 有限事件流的桩订阅:逐条产出后自然收束,记录 return 调用。 */
function stubEventStream(events: ClassroomRunStreamEvent[]): {
  returnSpy: ReturnType<typeof vi.fn>;
} {
  const returnSpy = vi.fn();
  bridgeMocks.subscribeEvents.mockReturnValue({
    [Symbol.asyncIterator]: () => ({
      next: async (): Promise<IteratorResult<ClassroomRunStreamEvent>> => {
        const value = events.shift();
        return value === undefined
          ? { value: undefined, done: true }
          : { value, done: false };
      },
      return: async (): Promise<IteratorResult<ClassroomRunStreamEvent>> => {
        returnSpy();
        return { value: undefined, done: true };
      },
    }),
  });
  return { returnSpy };
}

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  bridgeMocks.getStreamSessionOwner.mockReset();
  bridgeMocks.subscribeEvents.mockReset();
  getCurrentSessionMock.mockResolvedValue(SESSION);
  bridgeMocks.getStreamSessionOwner.mockReturnValue("u-1");
});

function streamRequest(
  sessionId: string | null,
  signal?: AbortSignal,
): Request {
  const query = sessionId === null ? "" : `?sessionId=${sessionId}`;
  return new Request(`http://localhost/api/classroom/run/stream${query}`, {
    signal,
  });
}

describe("stream 端点:会话守卫与归属校验", () => {
  it("未登录 → 401 空响应", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const response = await streamGET(streamRequest("s-1"));
    expect(response.status).toBe(401);
    expect(bridgeMocks.subscribeEvents).not.toHaveBeenCalled();
  });

  it("缺 sessionId 参数 → 401 空响应", async () => {
    const response = await streamGET(streamRequest(null));
    expect(response.status).toBe(401);
    expect(bridgeMocks.subscribeEvents).not.toHaveBeenCalled();
  });

  it("会话不存在(属主查询回空) → 404 空响应", async () => {
    bridgeMocks.getStreamSessionOwner.mockReturnValue(null);
    const response = await streamGET(streamRequest("s-miss"));
    expect(response.status).toBe(404);
    expect(bridgeMocks.subscribeEvents).not.toHaveBeenCalled();
  });

  it("属主非本人 → 404 空响应(不订阅他属主会话)", async () => {
    bridgeMocks.getStreamSessionOwner.mockReturnValue("u-other");
    const response = await streamGET(streamRequest("s-other"));
    expect(response.status).toBe(404);
    expect(bridgeMocks.subscribeEvents).not.toHaveBeenCalled();
  });
});

describe("stream 端点:SSE 下行与收口", () => {
  it("事件帧按 `data: <json>` 下行,响应头锁定 text/event-stream 与禁缓存", async () => {
    stubEventStream([
      { type: "output", stream: "stdout", chunk: "1" },
      { type: "exit", status: "completed", message: null, durationMs: 5 },
    ]);
    const response = await streamGET(streamRequest("s-1"));
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    expect(response.headers.get("Cache-Control")).toContain("no-cache");

    const body = await response.text();
    const frames = body.split("\n\n").filter((frame) => frame !== "");
    expect(frames).toHaveLength(2);
    expect(frames[0]).toBe(
      `data: ${JSON.stringify({
        type: "output",
        stream: "stdout",
        chunk: "1",
      })}`,
    );
    expect(JSON.parse(frames[1].slice("data: ".length))).toMatchObject({
      type: "exit",
      status: "completed",
    });
  });

  it("空事件流立即收束(终态前置缺失会话由 404 拦截,此处证空流不挂起)", async () => {
    stubEventStream([]);
    const response = await streamGET(streamRequest("s-1"));
    const body = await response.text();
    expect(body).toBe("");
  });

  it("客户端断开(signal abort) → 经订阅取消收口事件流", async () => {
    const events: ClassroomRunStreamEvent[] = [{ type: "stage", stage: "run" }];
    const returnSpy = vi.fn();
    let releaseNext: (() => void) | null = null;
    let pendingResolve:
      | ((r: IteratorResult<ClassroomRunStreamEvent>) => void)
      | null = null;
    let returnedDone = false;
    bridgeMocks.subscribeEvents.mockReturnValue({
      [Symbol.asyncIterator]: () => ({
        next: (): Promise<IteratorResult<ClassroomRunStreamEvent>> =>
          new Promise((resolve) => {
            pendingResolve = resolve;
            releaseNext = () =>
              resolve(
                events.length > 0
                  ? { value: events.shift()!, done: false }
                  : { value: undefined, done: true },
              );
          }),
        // 桥接语义:订阅取消收束事件流,唤醒挂起的 next 为迭代结束
        return: async (): Promise<IteratorResult<ClassroomRunStreamEvent>> => {
          returnSpy();
          returnedDone = true;
          pendingResolve?.({ value: undefined, done: true });
          return { value: undefined, done: true };
        },
      }),
    });

    const controller = new AbortController();
    const response = await streamGET(streamRequest("s-1", controller.signal));
    const reading = response.text();
    releaseNext!();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await reading;

    expect(returnSpy).toHaveBeenCalled();
    expect(returnedDone).toBe(true);
  });
});

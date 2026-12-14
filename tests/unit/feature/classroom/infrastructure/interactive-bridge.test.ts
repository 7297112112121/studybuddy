/**
 * 交互运行桥接适配器单测:会话发起(init 参数锁定)、输出批次事件、等待
 * 提示推导(注入式空闲调度控阀)、输入送达(stdin 管道排队)、终止信号、
 * 连接失败折算。Piston WebSocket 经 vi.stubGlobal 桩接(被测面真实跨越
 * 相邻依赖);空闲调度经注入函数手工控阀,禁真实时延。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClassroomRunStreamEvent } from "@/feature/classroom/validation";
import {
  startInteractiveRun,
  submitInput,
  subscribeEvents,
  terminateSession,
} from "@/feature/classroom/infrastructure/interactive-bridge";

/** 手工驱动型 Piston WebSocket 桩:open/message/fail 由用例按序放行。 */
class FakePistonSocket {
  static instances: FakePistonSocket[] = [];
  sent: string[] = [];
  private handlers = new Map<string, ((ev: unknown) => void)[]>();

  constructor(public url: string) {
    FakePistonSocket.instances.push(this);
  }

  addEventListener(type: string, handler: (ev: unknown) => void): void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler);
    this.handlers.set(type, list);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(): void {
    this.emit("close", {});
  }

  open(): void {
    this.emit("open", {});
  }

  message(payload: unknown): void {
    this.emit("message", { data: JSON.stringify(payload) });
  }

  fail(): void {
    this.emit("error", new Error("connect_failed"));
  }

  sentMessages(): unknown[] {
    return this.sent.map((raw) => JSON.parse(raw) as unknown);
  }

  private emit(type: string, ev: unknown): void {
    for (const handler of this.handlers.get(type) ?? []) {
      handler(ev);
    }
  }
}

/** 发起会话并放行连接,返回会话标识与桩套接字。 */
async function startOpenedSession(content: string): Promise<{
  sessionId: string;
  socket: FakePistonSocket;
}> {
  const outcome = await startInteractiveRun(
    { language: "python", content },
    { scheduleIdleHint: (fire) => injectedIdleFire.push(fire) },
  );
  const socket = FakePistonSocket.instances.at(-1)!;
  socket.open();
  return { sessionId: outcome.ok ? outcome.sessionId : "", socket };
}

let injectedIdleFire: (() => void)[];

/** 收集订阅事件的前 N 条(异步迭代器手工放行)。 */
async function takeEvents(
  sessionId: string,
  count: number,
): Promise<ClassroomRunStreamEvent[]> {
  const iterator = subscribeEvents(sessionId)[Symbol.asyncIterator]();
  const collected: ClassroomRunStreamEvent[] = [];
  for (let index = 0; index < count; index += 1) {
    const next = await iterator.next();
    if (next.done) {
      break;
    }
    collected.push(next.value);
  }
  return collected;
}

beforeEach(() => {
  vi.stubEnv("PISTON_URL", "http://piston.local");
  vi.stubGlobal("WebSocket", FakePistonSocket);
  FakePistonSocket.instances = [];
  injectedIdleFire = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("交互运行桥接适配器", () => {
  it("发起会话:init 消息锁定 CPU 时长上限与墙钟兜底(等待输入不计 CPU)", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");

    expect(sessionId).not.toBe("");
    const init = socket.sentMessages()[0] as Record<string, unknown>;
    expect(init).toMatchObject({
      type: "init",
      language: "python",
      run_cpu_time: 10000,
      run_timeout: 60000,
      compile_timeout: 60000,
    });
  });

  it("发起会话:主文件内容按快照原样承载", async () => {
    const { socket } = await startOpenedSession("name = input()");

    const init = socket.sentMessages()[0] as {
      files: { content: string }[];
    };
    expect(init.files[0].content).toBe("name = input()");
  });

  it("连接失败:发起折算为不可用,不产出会话", async () => {
    const pending = startInteractiveRun(
      { language: "python", content: "input()" },
      { scheduleIdleHint: () => undefined },
    );
    const socket = FakePistonSocket.instances.at(-1)!;
    socket.fail();

    const outcome = await pending;
    expect(outcome.ok).toBe(false);
  });

  it("输出批次:引擎 data 消息逐批映射为 output 事件", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const collecting = takeEvents(sessionId, 1);
    socket.message({ type: "stage", stage: "run" });
    socket.message({ type: "data", stream: "stdout", data: "1" });

    const events = await collecting;
    expect(events[0]).toMatchObject({
      type: "output",
      stream: "stdout",
      chunk: "1",
    });
  });

  it("等待提示:run 阶段空闲间隙经注入调度产出 waitingHint 事件", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");
    const collecting = takeEvents(sessionId, 2);
    socket.message({ type: "stage", stage: "run" });
    injectedIdleFire.at(-1)!();

    const events = await collecting;
    expect(events[0]).toMatchObject({ type: "stage", stage: "run" });
    expect(events[1]).toMatchObject({ type: "waitingHint" });
  });

  it("输入送达:submitInput 发送 stdin data 消息,空串允许(等价回车)", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");

    const delivered = await submitInput(sessionId, "");

    expect(delivered).toBe(true);
    const dataMessage = socket.sentMessages().find(
      (message) => (message as { type: string }).type === "data",
    ) as { stream: string; data: string } | undefined;
    expect(dataMessage).toMatchObject({ stream: "stdin", data: "" });
  });

  it("终止信号:terminateSession 发送 SIGKILL signal 消息", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");

    const terminated = await terminateSession(sessionId);

    expect(terminated).toBe(true);
    const signalMessage = socket.sentMessages().find(
      (message) => (message as { type: string }).type === "signal",
    ) as { signal: string } | undefined;
    expect(signalMessage).toMatchObject({ signal: "SIGKILL" });
  });
});

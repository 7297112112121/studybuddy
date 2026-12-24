/**
 * 交互运行桥接适配器单测:会话发起(init 参数锁定)、输出批次事件、等待
 * 提示推导(注入式空闲调度控阀)、输入送达(stdin 管道排队)、终止会话
 * (关闭套接字即终止)、连接失败折算。Piston WebSocket 经 vi.stubGlobal 桩接(被测面真实跨越
 * 相邻依赖);空闲调度经注入函数手工控阀,禁真实时延。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ClassroomRunStreamEvent } from "@/feature/classroom/validation";
import {
  getStreamSessionOwner,
  startInteractiveRun,
  submitInput,
  subscribeEvents,
  terminateSession,
} from "@/feature/classroom/infrastructure/interactive-bridge";

/** 手工驱动型 Piston WebSocket 桩:open/message/fail 由用例按序放行。 */
class FakePistonSocket {
  static instances: FakePistonSocket[] = [];
  sent: string[] = [];
  closed = false;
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
    this.closed = true;
    this.emit("close", {});
  }

  open(): void {
    this.emit("open", {});
  }

  message(payload: unknown): void {
    this.emit("message", { data: JSON.stringify(payload) });
  }

  /** 非 JSON 原始下行(引擎异常帧):不经 stringify 直达。 */
  rawMessage(text: string): void {
    this.emit("message", { data: text });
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
      compile_timeout: 10000,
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

  it("输入送达:submitInput 发送 stdin data 消息,空串等价回车(行语义补换行)", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");

    const delivered = await submitInput(sessionId, "");

    expect(delivered).toBe(true);
    const dataMessage = socket
      .sentMessages()
      .find((message) => (message as { type: string }).type === "data") as
      | { stream: string; data: string }
      | undefined;
    expect(dataMessage).toMatchObject({ stream: "stdin", data: "\n" });
  });

  it("终止会话:terminateSession 关闭桥接套接字即终止(signal 通道上游缺陷,进程由引擎墙钟兜底回收)", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");

    const terminated = await terminateSession(sessionId);

    expect(terminated).toBe(true);
    expect(socket.closed).toBe(true);
  });
});

describe("交互运行桥接:引擎消息映射边界", () => {
  it("compile 阶段映射为 stage 元数据事件,先行于 run", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const collecting = takeEvents(sessionId, 2);
    socket.message({ type: "stage", stage: "compile" });
    socket.message({ type: "stage", stage: "run" });

    const events = await collecting;
    expect(events[0]).toMatchObject({ type: "stage", stage: "compile" });
    expect(events[1]).toMatchObject({ type: "stage", stage: "run" });
  });

  it("未知阶段不入事件词汇,不产出事件", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    socket.message({ type: "stage", stage: "weird" });
    socket.message({ type: "data", stream: "stdout", data: "1" });

    const events = await takeEvents(sessionId, 1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "output" });
  });

  it("stderr 批次映射为 output 事件且 stream 标注 stderr", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const collecting = takeEvents(sessionId, 1);
    socket.message({ type: "data", stream: "stderr", data: "boom" });

    const events = await collecting;
    expect(events[0]).toMatchObject({
      type: "output",
      stream: "stderr",
      chunk: "boom",
    });
  });

  it("未知 stream 不产出事件", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    socket.message({ type: "data", stream: "stdin", data: "x" });
    socket.message({ type: "data", stream: "stdout", data: "1" });

    const events = await takeEvents(sessionId, 1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ chunk: "1" });
  });

  it("引擎 error 消息映射为 engine_rejected 事件,不收束流", async () => {
    const { sessionId, socket } = await startOpenedSession("bad(");
    socket.message({ type: "error", message: "compile failed" });

    const events = await takeEvents(sessionId, 1);
    expect(events[0]).toMatchObject({
      type: "error",
      message: "engine_rejected",
    });
    socket.message({ type: "data", stream: "stdout", data: "later" });
    const events2 = await takeEvents(sessionId, 1);
    expect(events2).toHaveLength(1);
    expect(events2[0]).toMatchObject({ type: "output" });
  });

  it("非 JSON 消息与未知类型消息静默忽略", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    socket.rawMessage("not-json{{");
    socket.message({ type: "mystery" });
    socket.message({ type: "data", stream: "stdout", data: "1" });

    const events = await takeEvents(sessionId, 1);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: "output" });
  });

  it("data 消息缺 data 字段时批次落空串", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const collecting = takeEvents(sessionId, 1);
    socket.message({ type: "data", stream: "stdout" });

    const events = await collecting;
    expect(events[0]).toMatchObject({ type: "output", chunk: "" });
  });
});

describe("交互运行桥接:终态推导与收束", () => {
  it("正常退出(无 signal)映射为 completed,流收束后迭代结束", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const collecting = takeEvents(sessionId, 2);
    socket.message({ type: "stage", stage: "run" });
    await Promise.resolve();
    socket.message({ type: "exit", signal: null, time: 12 });

    const events = await collecting;
    expect(events[1]).toMatchObject({ type: "exit", status: "completed" });
    const after = await takeEvents(sessionId, 1);
    expect(after).toHaveLength(0);
  });

  it("引擎 SIGKILL 兜底回收映射为 timeout", async () => {
    const { sessionId, socket } = await startOpenedSession("sleep()");
    const collecting = takeEvents(sessionId, 2);
    socket.message({ type: "stage", stage: "run" });
    await Promise.resolve();
    socket.message({ type: "exit", signal: "SIGKILL" });

    const events = await collecting;
    expect(events[1]).toMatchObject({ type: "exit", status: "timeout" });
  });

  it("用户终止后引擎退出映射为 terminated,不按 signal 归类", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");
    const collecting = takeEvents(sessionId, 2);
    socket.message({ type: "stage", stage: "run" });
    await Promise.resolve();
    await terminateSession(sessionId);
    socket.message({ type: "exit", signal: "SIGKILL" });

    const events = await collecting;
    expect(events[1]).toMatchObject({ type: "exit", status: "terminated" });
    expect(getStreamSessionOwner(sessionId)).toBeNull();
  });

  it("套接字断开且未收 exit:折算 failed 终态并清理注册表", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const collecting = takeEvents(sessionId, 1);
    socket.close();

    const events = await collecting;
    expect(events[0]).toMatchObject({
      type: "exit",
      status: "failed",
      message: "bridge_connection_closed",
    });
    expect(getStreamSessionOwner(sessionId)).toBeNull();
  });

  it("用户终止后套接字断开:折算 terminated 且不带失败消息", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");
    const collecting = takeEvents(sessionId, 1);
    await terminateSession(sessionId);
    socket.close();

    const events = await collecting;
    expect(events[0]).toMatchObject({ type: "exit", status: "terminated" });
  });

  it("正常退出后套接字关闭:会话保留短窗,迟到订阅仍回收完整事件", async () => {
    const outcome = await startInteractiveRun(
      { language: "python", content: "print(1)" },
      {
        scheduleIdleHint: (fire) => injectedIdleFire.push(fire),
        meta: { ownerId: "u-1", codeId: "c-1" },
      },
    );
    const socket = FakePistonSocket.instances.at(-1)!;
    socket.open();
    const sessionId = outcome.ok ? outcome.sessionId : "";
    socket.message({ type: "stage", stage: "run" });
    await Promise.resolve();
    socket.message({ type: "data", stream: "stdout", data: "1\n" });
    socket.message({ type: "exit", signal: null });
    socket.close();

    expect(getStreamSessionOwner(sessionId)).toBe("u-1");
    const events = await takeEvents(sessionId, 3);
    expect(events).toMatchObject([
      { type: "stage", stage: "run" },
      { type: "output", stream: "stdout", chunk: "1\n" },
      { type: "exit", status: "completed" },
    ]);
  });

  it("已完成会话保留窗到期后自动清理注册表", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const outcome = await startInteractiveRun(
        { language: "python", content: "print(1)" },
        {
          scheduleIdleHint: (fire) => injectedIdleFire.push(fire),
          meta: { ownerId: "u-1", codeId: "c-1" },
        },
      );
      const socket = FakePistonSocket.instances.at(-1)!;
      socket.open();
      const sessionId = outcome.ok ? outcome.sessionId : "";
      socket.message({ type: "exit", signal: null });
      socket.close();

      expect(getStreamSessionOwner(sessionId)).toBe("u-1");
      vi.advanceTimersByTime(30_000);
      expect(getStreamSessionOwner(sessionId)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("会话收束后再收元数据事件不产出(stage 让位于已退出的会话)", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    socket.message({ type: "exit", signal: null });
    await takeEvents(sessionId, 1);
    socket.message({ type: "stage", stage: "run" });

    const events = await takeEvents(sessionId, 1);
    expect(events).toHaveLength(0);
  });
});

describe("交互运行桥接:订阅与输入边界", () => {
  it("订阅取消(iterator.return)收束事件流,会话不再产出事件", async () => {
    const { sessionId, socket } = await startOpenedSession("print(1)");
    const iterator = subscribeEvents(sessionId)[Symbol.asyncIterator]();
    socket.message({ type: "data", stream: "stdout", data: "first" });
    const first = await iterator.next();
    expect(first.done).toBe(false);

    const returned = await iterator.return?.(undefined);
    expect(returned?.done).toBe(true);

    // 收束后无排队事件即迭代结束(会话不再接受输入与终止)
    const afterClose = await iterator.next();
    expect(afterClose.done).toBe(true);
  });

  it("不存在的会话订阅迭代立即结束,属主查询回空", async () => {
    const iterator = subscribeEvents("missing-session")[Symbol.asyncIterator]();
    const next = await iterator.next();
    expect(next.done).toBe(true);
    expect(getStreamSessionOwner("missing-session")).toBeNull();
  });

  it("向不存在或已收束会话提交输入折算失败", async () => {
    const { sessionId } = await startOpenedSession("input()");
    expect(await submitInput("missing", "x")).toBe(false);
    await terminateSession(sessionId);
    expect(await submitInput(sessionId, "x")).toBe(false);
  });

  it("终止不存在会话折算失败;终止后重复终止亦失败", async () => {
    const { sessionId } = await startOpenedSession("input()");
    expect(await terminateSession("missing")).toBe(false);
    await terminateSession(sessionId);
    expect(await terminateSession(sessionId)).toBe(false);
  });

  it("套接字 send 抛出时输入折算失败(套接字已断)", async () => {
    const { sessionId, socket } = await startOpenedSession("input()");
    socket.send = () => {
      throw new Error("socket dead");
    };
    expect(await submitInput(sessionId, "x")).toBe(false);
  });

  it("会话属主查询:发起即挂元数据,未挂元数据回空", async () => {
    const outcome = await startInteractiveRun(
      { language: "python", content: "x" },
      { scheduleIdleHint: () => undefined },
    );
    const socket = FakePistonSocket.instances.at(-1)!;
    socket.open();
    expect(outcome.ok && getStreamSessionOwner(outcome.sessionId)).toBe(null);
  });

  it("未配置 PISTON_URL:发起折算不可用", async () => {
    vi.stubEnv("PISTON_URL", "");
    const outcome = await startInteractiveRun({
      language: "python",
      content: "x",
    });
    expect(outcome.ok).toBe(false);
  });

  it("init 消息锁定内存限额(编译与运行同额 256MB)", async () => {
    const { socket } = await startOpenedSession("x");
    const init = socket.sentMessages()[0] as Record<string, unknown>;
    expect(init.compile_memory_limit).toBe(256 * 1024 * 1024);
    expect(init.run_memory_limit).toBe(256 * 1024 * 1024);
  });
});

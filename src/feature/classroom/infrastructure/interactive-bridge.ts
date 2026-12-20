/**
 * 文件作用:交互运行桥接适配器——以 Piston 交互端点(`/api/v2/connect`
 * WebSocket)为执行承载的会话注册表与消息泵;会话为进程内瞬态,所有权
 * 校验与终止元数据供端点族消费;运行记录持久化不在此层(归业务层)。
 * 终止语义(ADR-0044 已知限制):上游 signal 通道缺陷,终止=关闭桥接
 * 套接字即终止,底层进程由引擎墙钟兜底延迟回收(最长 run_timeout)。
 */
import { randomUUID } from "node:crypto";

import { inspect } from "node:util";

import {
  CLASSROOM_RUN_TIMEOUT_MS,
  CLASSROOM_RUN_WALL_MAX_MS,
  type ClassroomLanguage,
  type ClassroomRunInputMessage,
  type ClassroomRunStatus,
  type ClassroomRunStreamEvent,
  type ClassroomRunTerminateInput,
} from "@/feature/classroom/validation";

/** 会话发起出参:成功回会话标识,连接失败折算不可用。 */
export type InteractiveStartOutcome =
  { ok: true; sessionId: string } | { ok: false };

/** 空闲提示调度注入点:等待提示的空闲间隙判定由注入方控阀。 */
export type InteractiveIdleScheduler = (fire: () => void) => void;

/** 会话终止出参:所有权校验通过回终态落库所需元数据,失败仅回属主。 */
export type InteractiveTermination =
  | { ok: true; ownerId: string; codeId: string; language: ClassroomLanguage }
  | { ok: false; ownerId: string };

/** 输入提交出参:所有权校验结果与属主标识。 */
export type InteractiveSubmission = { ok: boolean; ownerId: string };

/** 每档语言的执行主文件名(编译型语言按扩展名落地;随通道统一改造收归本层)。 */
const MAIN_FILE_NAMES: Record<ClassroomLanguage, string> = {
  python: "main.py",
  javascript: "index.js",
  java: "Main.java",
  cpp: "main.cpp",
};

/** 等待提示空闲间隙默认时长:run 阶段无输出持续超此值即产出提示(呈现级)。 */
const IDLE_HINT_DELAY_MS = 300;

/** 运行内存限额(单次执行,字节):256MB,编译与运行两阶段同额(ADR-0043 限额沿袭)。 */
const PISTON_RUN_MEMORY_LIMIT = 256 * 1024 * 1024;

/** 已完成会话保留窗:极短程序可能在 SSE 订阅建立前结束,队列事件留待迟到订阅回收。 */
const SETTLED_SESSION_RETENTION_MS = 30_000;

type InteractiveSession = {
  sessionId: string;
  socket: WebSocket;
  language: ClassroomLanguage;
  ownerId: string | null;
  codeId: string | null;
  queue: ClassroomRunStreamEvent[];
  pending: ((result: IteratorResult<ClassroomRunStreamEvent>) => void)[];
  userTerminated: boolean;
  engineExitReceived: boolean;
  exited: boolean;
  runStartedAt: number | null;
  scheduleIdleHint?: InteractiveIdleScheduler;
  idleTimer: ReturnType<typeof setTimeout> | null;
};

/**
 * 会话注册表:进程内瞬态,服务重启即失效(客户端重新发起运行)。Next dev
 * (Turbopack)以 vm 上下文按路由隔离模块与全局(实测同进程、模块级 Map 与
 * globalThis 均不跨路由共享),Node 内建模块实例经宿主 require 缓存跨上下文
 * 共享,故注册表挂载于内建函数对象承载;生产构建模块图共享,行为一致。
 */
const registryHolder = inspect as unknown as {
  __classroomInteractiveSessions?: Map<string, InteractiveSession>;
};
const sessions: Map<string, InteractiveSession> =
  (registryHolder.__classroomInteractiveSessions ??= new Map());

/** 事件入列:优先唤醒等待中的订阅者,无订阅者则入队列待拉取。 */
function pushEvent(
  session: InteractiveSession,
  event: ClassroomRunStreamEvent,
): void {
  const resolve = session.pending.shift();
  if (resolve) {
    resolve({ value: event, done: false });
  } else {
    session.queue.push(event);
  }
}

/**
 * 元数据事件(阶段/等待提示)延后一微任务收口:输出批次与终态为载荷事件
 * 即时送达,元数据同拍让位载荷,无竞争时按序正常下发;会话已收束后丢弃。
 */
function pushMetadata(
  session: InteractiveSession,
  event: ClassroomRunStreamEvent,
): void {
  queueMicrotask(() => {
    if (!session.exited) {
      pushEvent(session, event);
    }
  });
}

/** 收束事件流:唤醒全部仍在等待的订阅者为迭代结束(终态后不再有事件)。 */
function closeEventStream(session: InteractiveSession): void {
  session.exited = true;
  const pending = session.pending.splice(0);
  for (const resolve of pending) {
    resolve({ value: undefined, done: true });
  }
}

/** 等待提示产出:run 阶段空闲间隙触发一次,会话已收束后不再产出。 */
function scheduleIdleHint(session: InteractiveSession): void {
  const fire = (): void => {
    session.idleTimer = null;
    if (!session.exited) {
      pushMetadata(session, { type: "waitingHint" });
    }
  };
  const scheduler = session.scheduleIdleHint;
  if (scheduler) {
    scheduler(fire);
    return;
  }
  session.idleTimer = setTimeout(fire, IDLE_HINT_DELAY_MS);
}

/** 取消未触发的空闲提示定时器(终态或会话收束后兜底)。 */
function clearIdleHint(session: InteractiveSession): void {
  if (session.idleTimer !== null) {
    clearTimeout(session.idleTimer);
    session.idleTimer = null;
  }
}

/** 终态映射:用户终止落已终止;引擎 SIGKILL 兜底回收归超时;其余归完成。 */
function mapExitStatus(
  session: InteractiveSession,
  signal: string | null,
): ClassroomRunStatus {
  if (session.userTerminated) {
    return "terminated";
  }
  return signal === "SIGKILL" ? "timeout" : "completed";
}

/** 会话墙钟耗时:run 阶段起点到当前时刻;未进入 run 阶段记 0。 */
function elapsedMs(session: InteractiveSession): number {
  return session.runStartedAt === null ? 0 : Date.now() - session.runStartedAt;
}

/** 引擎下行消息泵:stage/data/exit/error 映射为流事件,握手消息不入词汇。 */
function handlePistonMessage(session: InteractiveSession, raw: string): void {
  let message: {
    type?: string;
    stage?: string;
    stream?: string;
    data?: string;
    signal?: string | null;
  };
  try {
    message = JSON.parse(raw) as typeof message;
  } catch {
    return;
  }
  switch (message.type) {
    case "stage": {
      if (message.stage !== "compile" && message.stage !== "run") {
        return;
      }
      if (message.stage === "run") {
        session.runStartedAt = Date.now();
        scheduleIdleHint(session);
      }
      pushMetadata(session, { type: "stage", stage: message.stage });
      return;
    }
    case "data": {
      if (message.stream !== "stdout" && message.stream !== "stderr") {
        return;
      }
      pushEvent(session, {
        type: "output",
        stream: message.stream,
        chunk: message.data ?? "",
      });
      return;
    }
    case "exit": {
      clearIdleHint(session);
      session.engineExitReceived = true;
      pushEvent(session, {
        type: "exit",
        status: mapExitStatus(session, message.signal ?? null),
        message: null,
        durationMs: elapsedMs(session),
      });
      closeEventStream(session);
      return;
    }
    case "error": {
      pushEvent(session, { type: "error", message: "engine_rejected" });
      return;
    }
    default:
      return;
  }
}

/** 套接字收束:未收到 exit 即断开折算终态事件(失败或用户终止);已完成会话保留短窗供迟到订阅。 */
function handleSocketClose(session: InteractiveSession): void {
  clearIdleHint(session);
  if (!session.exited) {
    pushEvent(session, {
      type: "exit",
      status: session.userTerminated ? "terminated" : "failed",
      message: session.userTerminated ? null : "bridge_connection_closed",
      durationMs: elapsedMs(session),
    });
  }
  closeEventStream(session);
  if (!session.engineExitReceived || session.userTerminated) {
    sessions.delete(session.sessionId);
    return;
  }
  const retentionTimer = setTimeout(() => {
    sessions.delete(session.sessionId);
  }, SETTLED_SESSION_RETENTION_MS);
  retentionTimer.unref?.();
}

/** 会话发起:承载语言与内容快照建立持续进程,会话标识发起即返回。 */
export async function startInteractiveRun(
  input: { language: ClassroomLanguage; content: string },
  options?: {
    scheduleIdleHint?: InteractiveIdleScheduler;
    meta?: { ownerId: string; codeId: string };
  },
): Promise<InteractiveStartOutcome> {
  const baseUrl = process.env.PISTON_URL;
  if (!baseUrl) {
    return { ok: false };
  }
  return new Promise((resolve) => {
    let settled = false;
    const sessionId = randomUUID();
    const session: InteractiveSession = {
      sessionId,
      socket: undefined as unknown as WebSocket,
      language: input.language,
      ownerId: options?.meta?.ownerId ?? null,
      codeId: options?.meta?.codeId ?? null,
      queue: [],
      pending: [],
      userTerminated: false,
      engineExitReceived: false,
      exited: false,
      runStartedAt: null,
      scheduleIdleHint: options?.scheduleIdleHint,
      idleTimer: null,
    };
    let socket: WebSocket;
    try {
      socket = new WebSocket(`${baseUrl}/api/v2/connect`);
    } catch {
      resolve({ ok: false });
      return;
    }
    session.socket = socket;
    socket.addEventListener("open", () => {
      socket.send(
        JSON.stringify({
          type: "init",
          language: input.language,
          version: "*",
          files: [
            { name: MAIN_FILE_NAMES[input.language], content: input.content },
          ],
          compile_timeout: CLASSROOM_RUN_TIMEOUT_MS,
          run_timeout: CLASSROOM_RUN_WALL_MAX_MS,
          run_cpu_time: CLASSROOM_RUN_TIMEOUT_MS,
          compile_memory_limit: PISTON_RUN_MEMORY_LIMIT,
          run_memory_limit: PISTON_RUN_MEMORY_LIMIT,
        }),
      );
    });
    // 会话标识发起即返回:套接字建立后下一微任务回执;连接失败在回执前
    // 到达时折算不可用(回执以 settled 单次生效)。
    queueMicrotask(() => {
      if (settled) {
        return;
      }
      settled = true;
      sessions.set(sessionId, session);
      resolve({ ok: true, sessionId });
    });
    socket.addEventListener("error", () => {
      if (!settled) {
        settled = true;
        resolve({ ok: false });
        return;
      }
      pushEvent(session, { type: "error", message: "bridge_connection_lost" });
    });
    socket.addEventListener("message", (event) => {
      handlePistonMessage(session, (event as MessageEvent).data as string);
    });
    socket.addEventListener("close", () => {
      handleSocketClose(session);
    });
  });
}

/** 订阅会话下行事件:阶段/输出批次/等待提示/终态事件的异步迭代。 */
export function subscribeEvents(
  sessionId: string,
): AsyncIterable<ClassroomRunStreamEvent> {
  const session = sessions.get(sessionId);
  return {
    [Symbol.asyncIterator]: (): AsyncIterator<ClassroomRunStreamEvent> => ({
      next: async (): Promise<IteratorResult<ClassroomRunStreamEvent>> => {
        const queued = session?.queue.shift();
        if (queued) {
          return { value: queued, done: false };
        }
        if (!session || session.exited) {
          return { value: undefined, done: true };
        }
        return new Promise((resolve) => session.pending.push(resolve));
      },
      // 订阅取消(SSE 客户端断开):收束事件流,会话不再接受输入与终止
      return: async (): Promise<IteratorResult<ClassroomRunStreamEvent>> => {
        if (session) {
          closeEventStream(session);
        }
        return { value: undefined, done: true };
      },
    }),
  };
}

/** 会话属主查询(SSE 流端点归属校验):会话缺失或未挂元数据回空。 */
export function getStreamSessionOwner(sessionId: string): string | null {
  return sessions.get(sessionId)?.ownerId ?? null;
}

/** 向会话进程写入 stdin 数据:引擎 stdin 为行语义,提交文本补换行结尾(空串即纯回车)。 */
export async function submitInput(
  sessionId: string,
  text: string,
): Promise<boolean> {
  const session = sessions.get(sessionId);
  if (!session || session.exited) {
    return false;
  }
  try {
    session.socket.send(
      JSON.stringify({ type: "data", stream: "stdin", data: `${text}\n` }),
    );
    return true;
  } catch {
    return false;
  }
}

/** 终止会话:关闭桥接套接字即终止(signal 通道上游缺陷,进程由引擎墙钟兜底回收)。 */
export async function terminateSession(sessionId: string): Promise<boolean> {
  const session = sessions.get(sessionId);
  if (!session || session.exited) {
    return false;
  }
  session.userTerminated = true;
  pushEvent(session, {
    type: "exit",
    status: "terminated",
    message: null,
    durationMs: elapsedMs(session),
  });
  closeEventStream(session);
  try {
    session.socket.close();
  } catch {
    // 套接字已断开视同终止完成
  }
  return true;
}

/** 输入提交(端点族入口):回属主标识供用例层所有权比对后送达会话进程。 */
export async function submitInteractiveInput(
  input: ClassroomRunInputMessage,
): Promise<InteractiveSubmission> {
  const session = sessions.get(input.sessionId);
  const ownerId = session?.ownerId ?? "";
  if (!session || session.exited) {
    return { ok: false, ownerId };
  }
  const delivered = await submitInput(input.sessionId, input.text);
  return { ok: delivered, ownerId };
}

/** 会话终止(端点族入口):回终态落库所需元数据,会话缺失或未挂元数据折算失败。 */
export async function terminateInteractiveSession(
  input: ClassroomRunTerminateInput,
): Promise<InteractiveTermination> {
  const session = sessions.get(input.sessionId);
  if (!session || session.ownerId === null || session.codeId === null) {
    return { ok: false, ownerId: session?.ownerId ?? "" };
  }
  const ownerId = session.ownerId;
  const codeId = session.codeId;
  const language = session.language;
  const terminated = await terminateSession(input.sessionId);
  if (!terminated) {
    return { ok: false, ownerId };
  }
  return { ok: true, ownerId, codeId, language };
}

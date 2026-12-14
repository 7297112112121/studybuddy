/**
 * 文件作用:交互运行桥接适配器——以 Piston 交互端点(`/api/v2/connect`
 * WebSocket)为执行承载的会话注册表与消息泵;会话为进程内瞬态,所有权
 * 校验与终止元数据供端点族消费;运行记录持久化不在此层(归业务层)。
 */
import type {
  ClassroomLanguage,
  ClassroomRunInputMessage,
  ClassroomRunStreamEvent,
  ClassroomRunTerminateInput,
} from "@/feature/classroom/validation";

/** 会话发起出参:成功回会话标识,连接失败折算不可用。 */
export type InteractiveStartOutcome =
  | { ok: true; sessionId: string }
  | { ok: false };

/** 空闲提示调度注入点:等待提示的空闲间隙判定由注入方控阀。 */
export type InteractiveIdleScheduler = (fire: () => void) => void;

/** 会话终止出参:所有权校验通过回终态落库所需元数据,失败仅回属主。 */
export type InteractiveTermination =
  | { ok: true; ownerId: string; codeId: string; language: ClassroomLanguage }
  | { ok: false; ownerId: string };

/** 输入提交出参:所有权校验结果与属主标识。 */
export type InteractiveSubmission = { ok: boolean; ownerId: string };

/** 会话发起:承载语言与内容快照建立持续进程,会话标识发起即返回。 */
export async function startInteractiveRun(
  input: { language: ClassroomLanguage; content: string },
  options?: { scheduleIdleHint?: InteractiveIdleScheduler },
): Promise<InteractiveStartOutcome> {
  // TODO 实现占位:WebSocket 连接、init 消息组装与事件泵随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

/** 订阅会话下行事件:阶段/输出批次/等待提示/终态事件的异步迭代。 */
export function subscribeEvents(
  sessionId: string,
): AsyncIterable<ClassroomRunStreamEvent> {
  // TODO 实现占位:会话事件队列随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

/** 向会话进程写入 stdin 数据(空串等价回车)。 */
export async function submitInput(
  sessionId: string,
  text: string,
): Promise<boolean> {
  // TODO 实现占位:stdin data 消息发送随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

/** 终止会话进程(SIGKILL)。 */
export async function terminateSession(sessionId: string): Promise<boolean> {
  // TODO 实现占位:signal 消息发送随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

/** 输入提交(端点族入口):所有权校验后送达会话进程。 */
export async function submitInteractiveInput(
  input: ClassroomRunInputMessage,
): Promise<InteractiveSubmission> {
  // TODO 实现占位:属主校验与送达接线随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

/** 会话终止(端点族入口):所有权校验、进程终止并回终态落库元数据。 */
export async function terminateInteractiveSession(
  input: ClassroomRunTerminateInput,
): Promise<InteractiveTermination> {
  // TODO 实现占位:属主校验与终止接线随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

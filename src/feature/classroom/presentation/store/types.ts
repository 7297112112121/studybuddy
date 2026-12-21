/**
 * 课堂代码 store 切片接口:按职责拆分的状态/编排类型与合并类型;各 slice
 * 经 StateCreator<ClassroomState, [], [], XxxSlice> 组合进 index.ts。
 */
import type {
  ClassroomCodeListItem,
  ClassroomLanguage,
  ClassroomRunView,
  ClassroomTranscriptItem,
} from "@/feature/classroom/validation";
import type { ClassroomChangedData } from "@/share/ai/classroom-events";

/** 保存侧轻量错误标记语义:save=保存失败(可重试),limit=超 64KB 上限。 */
export type ClassroomSaveError = "save" | "limit" | null;

/** 新建编排 outcome:字段错误 inline 呈现,技术失败标记可重试。 */
export type CreateCodeOutcome =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; retryable?: boolean };

/** 交互输入提交编排 outcome:字段错误 inline 呈现,技术失败标记可重试。 */
export type InteractiveInputOutcome =
  | { ok: true }
  | { ok: false; fieldErrors?: Record<string, string>; retryable?: boolean };

/** 装载/列表/选中切片:恢复、新建、切换编排与对应状态。 */
export interface CodeSlice {
  /** 恢复完成标记:false 即尚未装载(页面呈现读取态/错误重试)。 */
  loaded: boolean;
  /** 恢复技术失败态:失败呈现与重试入口的依据。 */
  loadError: boolean;
  /** 名下全部课堂代码(创建序,仅元数据)。 */
  codes: ClassroomCodeListItem[];
  /** 当前选中份 id;空态(名下无代码)为 null。 */
  selectedId: string | null;
  /** 恢复编排:读列表+指针,选定打开份并载入其内容与语言;传入定位参数时优先匹配该份。 */
  hydrate: (preferredCodeId?: string | null) => Promise<void>;
  /** 新建编排:请求新建,成功追加列表并自动打开(空内容、默认语言)且写指针;失败按 outcome 分流。 */
  createCode: (name: string) => Promise<CreateCodeOutcome>;
  /** 切换编排:切换前 flush 当前份(失败停留原份),成功载入目标份并写指针(指针写失败静默降级)。 */
  selectCode: (codeId: string) => Promise<boolean>;
}

/** 编辑/保存切片:选中份内容与语言、脏态与保存编排。 */
export interface SaveSlice {
  /** 选中份内容:编辑器受控源;空态落空串。 */
  content: string;
  /** 选中份语言档位;空态默认 python。 */
  language: ClassroomLanguage;
  /** 脏标记:有未保存修改;保存成功清除,失败保留。 */
  dirty: boolean;
  /** in-flight 保存标记:保存期间禁用重复发起。 */
  saving: boolean;
  /** 保存侧轻量错误标记语义(非弹窗)。 */
  lastError: ClassroomSaveError;
  /** 编辑编排:更新内容、置脏并清除旧错误标记;防抖排程由页面装配的控制器承载。 */
  setContent: (content: string) => void;
  /** 语言切换编排:置档并即时保存;失败回退原档且置脏。 */
  setLanguage: (language: ClassroomLanguage) => Promise<void>;
  /** 手动/防抖保存编排:按选中份定位保存;in-flight 合并;成功清脏,失败保脏并落错误标记。 */
  saveNow: () => Promise<boolean>;
  /** 离开 flush 编排:应用内离开/切换前调用,返回是否保存成功(失败不离开)。 */
  flushOnLeave: () => Promise<boolean>;
}

/** 交互运行切片:会话状态、下行流事件分流与运行/输入/终止编排。 */
export interface RunSlice {
  /** 最近一次运行终态结果:null 即尚无结果。 */
  runResult: ClassroomRunView | null;
  /** 运行技术失败轻标记(非弹窗)。 */
  runError: boolean;
  /** 运行说明提示词汇:unsupported 即语言不在可运行集合,null 无。 */
  runNotice: "unsupported" | null;
  /** 交互会话标识:null 即无进行中会话。 */
  interactiveSessionId: string | null;
  /** 交互会话态词汇:idle 无会话,running 执行中,awaiting 等待输入,exited 已退场。 */
  interactiveStatus: "idle" | "running" | "awaiting" | "exited";
  /** 交错呈现条目:输入回显与程序输出按序累积。 */
  transcript: ClassroomTranscriptItem[];
  /** 交互运行编排(单入口统一通道):快照固化发起会话→订阅下行流→事件驱动交错呈现与终态;运行阶段重复发起=覆盖式重跑。 */
  runInteractive: () => Promise<void>;
  /** 输入提交编排:超限本地拒发不送达,送达会话进程;outcome 分流同新建。 */
  submitInteractiveInput: (text: string) => Promise<InteractiveInputOutcome>;
  /** 终止处置编排:终止会话并落已终止记录;覆盖式重跑与离开弹窗共用。 */
  terminateInteractive: () => Promise<boolean>;
}

/** AI 事件同步切片:整域失效、课堂变更事件与对话轮 flush 钩子。 */
export interface AiSyncSlice {
  /** AI 事件整域失效入口(D-12):重取列表与选中份内容,选中份保持。 */
  invalidateAll: () => Promise<void>;
  /** AI 课堂变更事件编排:created 重取+自动打开+指针写(BR-11);deleted
   *  重取+回落第一份(U-2-2a);updated 即时呈现;dirty 不覆盖编辑器
   *  (U-2-3a)。 */
  onClassroomChanged: (data: ClassroomChangedData) => Promise<void>;
  /** 对话轮 flush 钩子(BR-10,U-2-1a):dirty 时按选中份快照静默保存;
   *  失败静默内化不阻塞对话轮(best-effort,TR-04)。 */
  flushForAiRound: () => Promise<void>;
}

/** 合并 store 类型:四切片交叉。 */
export type ClassroomState = CodeSlice & SaveSlice & RunSlice & AiSyncSlice;

/**
 * 文件作用:Piston 执行适配器(自托管代码执行引擎,Isolate 沙箱)——执行
 * 请求组装与响应到运行出参的映射;超时与内存限额同源注入域校验常量;
 * 服务地址经环境变量 PISTON_URL 提供(仅 compose 内网,公网不可达)。
 */
import type { ClassroomLanguage } from "@/feature/classroom/validation";

/** 执行出参:终态三臂之一;输出与报错分离,失败原因经 message 承载。 */
export type PistonRunOutcome = {
  status: "completed" | "timeout" | "failed";
  stdout: string | null;
  stderr: string | null;
  durationMs: number;
  message: string | null;
};

/** 运行内存限额(单次执行,字节):256MB,编译与运行两阶段同额。 */
export const PISTON_RUN_MEMORY_LIMIT = 256 * 1024 * 1024;

/** 服务不可用词汇:网络不可达与 HTTP 异常响应归一的失败原因。 */
export const PISTON_SERVICE_UNAVAILABLE = "service_unavailable";

/**
 * 执行代码并回收出参。映射口径:RE/SG 归完成(程序报错属执行成功,报错走
 * stderr)、TO 归超时(编译与运行两阶段同口径)、引擎内部错误与网络不可达
 * 归失败;时长取执行阶段墙钟耗时。
 */
export async function executeOnPiston(input: {
  language: ClassroomLanguage;
  content: string;
}): Promise<PistonRunOutcome> {
  // 骨架占位:请求组装(run_timeout=CLASSROOM_RUN_TIMEOUT_MS、内存限额、
  // 主文件名映射)与响应映射归实施计划承接
  throw new Error("尚未实现");
}

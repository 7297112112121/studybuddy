/**
 * 文件作用:Piston 执行适配器(自托管代码执行引擎,Isolate 沙箱)——执行
 * 请求组装与响应到运行出参的映射;超时与内存限额同源注入域校验常量;
 * 服务地址经环境变量 PISTON_URL 提供(仅 compose 内网,公网不可达)。
 */
import {
  CLASSROOM_RUN_TIMEOUT_MS,
  type ClassroomLanguage,
} from "@/feature/classroom/validation";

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

/** 每档语言的执行主文件名(编译型语言按扩展名落地)。 */
const MAIN_FILE_NAMES: Record<ClassroomLanguage, string> = {
  python: "main.py",
  javascript: "index.js",
  java: "Main.java",
  cpp: "main.cpp",
};

/** Piston 单阶段执行结果(引擎 wire 形态,仅适配器内消费)。 */
type PistonStage = {
  stdout?: string;
  stderr?: string;
  status?: string | null;
  message?: string | null;
  wall_time?: number;
};

type PistonExecuteResponse = {
  compile?: PistonStage;
  run?: PistonStage;
};

const TIMEOUT_FALLBACK_MESSAGE = "timeout";
const INTERNAL_ERROR_FALLBACK_MESSAGE = "internal_error";

function unavailableOutcome(): PistonRunOutcome {
  return {
    status: "failed",
    stdout: null,
    stderr: null,
    durationMs: 0,
    message: PISTON_SERVICE_UNAVAILABLE,
  };
}

/**
 * 响应映射:RE/SG 归完成(程序报错属执行成功,报错走 stderr)、TO 归超时
 * (编译与运行两阶段同口径)、引擎内部错误归失败;时长取终末阶段墙钟耗时。
 */
function mapPistonResponse(body: PistonExecuteResponse): PistonRunOutcome {
  const stages = [body.compile, body.run].filter(
    (stage): stage is PistonStage => Boolean(stage),
  );
  const internalError = stages.find((stage) => stage.status === "XX");
  if (internalError) {
    return {
      status: "failed",
      stdout: null,
      stderr: null,
      durationMs: 0,
      message: internalError.message ?? INTERNAL_ERROR_FALLBACK_MESSAGE,
    };
  }
  const timedOut = stages.find((stage) => stage.status === "TO");
  if (timedOut) {
    return {
      status: "timeout",
      stdout: null,
      stderr: null,
      durationMs: 0,
      message: timedOut.message ?? TIMEOUT_FALLBACK_MESSAGE,
    };
  }
  const finalStage = stages[stages.length - 1];
  if (!finalStage) {
    return unavailableOutcome();
  }
  return {
    status: "completed",
    stdout: finalStage.stdout ?? null,
    stderr: finalStage.stderr ?? null,
    durationMs: finalStage.wall_time ?? 0,
    message: null,
  };
}

/**
 * 执行代码并回收出参:服务地址未配置、HTTP 异常与网络不可达统一折算为
 * 服务不可用(适配点折算第三方错误形态,不向调用侧抛异常)。
 */
export async function executeOnPiston(input: {
  language: ClassroomLanguage;
  content: string;
}): Promise<PistonRunOutcome> {
  const baseUrl = process.env.PISTON_URL;
  if (!baseUrl) {
    return unavailableOutcome();
  }
  try {
    const response = await fetch(`${baseUrl}/api/v2/execute`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: input.language,
        version: "*",
        files: [
          { name: MAIN_FILE_NAMES[input.language], content: input.content },
        ],
        compile_timeout: CLASSROOM_RUN_TIMEOUT_MS,
        run_timeout: CLASSROOM_RUN_TIMEOUT_MS,
        compile_memory_limit: PISTON_RUN_MEMORY_LIMIT,
        run_memory_limit: PISTON_RUN_MEMORY_LIMIT,
      }),
    });
    if (!response.ok) {
      return unavailableOutcome();
    }
    const body = (await response.json()) as PistonExecuteResponse;
    return mapPistonResponse(body);
  } catch {
    return unavailableOutcome();
  }
}

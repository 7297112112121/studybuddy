/**
 * Piston 执行适配器单测:请求组装(端点/超时/限额同源注入)与响应映射三
 * 臂——完成(RE/SG 归完成,报错走 stderr)、超时(TO)、失败(内部错误/网
 * 络不可达)。fetch 经 vi.stubGlobal 桩接;Piston 真实链路归接口轨桩接与
 * e2e。PISTON_URL 环境变量逐例注入。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  executeOnPiston,
  PISTON_SERVICE_UNAVAILABLE,
} from "@/feature/classroom/infrastructure/piston-client";
import { CLASSROOM_RUN_TIMEOUT_MS } from "@/feature/classroom/validation";

const { stubbedFetch } = vi.hoisted(() => ({ stubbedFetch: vi.fn() }));

function pistonBody(): Record<string, unknown> {
  const [, init] = stubbedFetch.mock.calls[0];
  return JSON.parse((init as RequestInit).body as string);
}

function pistonResponse(body: unknown) {
  return { json: async () => body, ok: true, status: 200 };
}

beforeEach(() => {
  vi.stubGlobal("fetch", stubbedFetch);
  process.env.PISTON_URL = "http://piston:2000";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.PISTON_URL;
});

describe("executeOnPiston 请求组装", () => {
  it("POST 执行端点:语言与内容快照进载荷,超时与内存限额同源注入", async () => {
    stubbedFetch.mockResolvedValueOnce(
      pistonResponse({
        run: {
          stdout: "1",
          stderr: "",
          code: 0,
          signal: null,
          status: null,
          wall_time: 120,
        },
      }),
    );

    await executeOnPiston({ language: "python", content: "print(1)" });

    expect(stubbedFetch).toHaveBeenCalledTimes(1);
    const [url, init] = stubbedFetch.mock.calls[0];
    expect(String(url)).toBe("http://piston:2000/api/v2/execute");
    expect((init as RequestInit).method).toBe("POST");
    const body = pistonBody() as {
      language: string;
      files: Array<{ content: string }>;
      run_timeout: number;
      compile_timeout: number;
      run_memory_limit: number;
      compile_memory_limit: number;
    };
    expect(body.language).toBe("python");
    expect(body.files[0].content).toBe("print(1)");
    expect(body.run_timeout).toBe(CLASSROOM_RUN_TIMEOUT_MS);
    expect(body.compile_timeout).toBe(CLASSROOM_RUN_TIMEOUT_MS);
    expect(typeof body.run_memory_limit).toBe("number");
    expect(typeof body.compile_memory_limit).toBe("number");
  });
});

describe("executeOnPiston 响应映射", () => {
  it.each([
    ["RE", "completed"],
    ["SG", "completed"],
    [null, "completed"],
  ] as const)(
    "运行阶段状态 %s 归终态 %s(程序报错属执行成功,报错走 stderr)",
    async (engineStatus, expected) => {
      stubbedFetch.mockResolvedValueOnce(
        pistonResponse({
          run: {
            stdout: "",
            stderr: "NameError: name 'x' is not defined",
            code: 1,
            signal: null,
            status: engineStatus,
            wall_time: 40,
          },
        }),
      );

      const outcome = await executeOnPiston({
        language: "python",
        content: "x",
      });

      expect(outcome.status).toBe(expected);
      expect(outcome.stderr).toBe("NameError: name 'x' is not defined");
      expect(outcome.durationMs).toBe(40);
    },
  );

  it("运行阶段 TO 归已超时,带引擎侧原因", async () => {
    stubbedFetch.mockResolvedValueOnce(
      pistonResponse({
        run: {
          stdout: "",
          stderr: "",
          code: null,
          signal: "SIGKILL",
          status: "TO",
          wall_time: 10000,
        },
      }),
    );

    const outcome = await executeOnPiston({
      language: "python",
      content: "while True: pass",
    });

    expect(outcome.status).toBe("timeout");
    expect(outcome.message).not.toBeNull();
  });

  it("编译阶段 TO 归已超时(编译型语言死循环编译保护同口径)", async () => {
    stubbedFetch.mockResolvedValueOnce(
      pistonResponse({
        compile: {
          stdout: "",
          stderr: "",
          code: null,
          signal: "SIGKILL",
          status: "TO",
          wall_time: 10000,
        },
      }),
    );

    const outcome = await executeOnPiston({
      language: "cpp",
      content: "int main(){}",
    });

    expect(outcome.status).toBe("timeout");
  });

  it("编译阶段编译错误(RE)归完成,编译报错走 stderr(语法错误属代码有错)", async () => {
    stubbedFetch.mockResolvedValueOnce(
      pistonResponse({
        compile: {
          stdout: "",
          stderr: "main.cpp:1:1: error: expected ';'",
          code: 1,
          signal: null,
          status: "RE",
          wall_time: 300,
        },
      }),
    );

    const outcome = await executeOnPiston({
      language: "cpp",
      content: "int main()",
    });

    expect(outcome.status).toBe("completed");
    expect(outcome.stderr).toBe("main.cpp:1:1: error: expected ';'");
  });

  it("引擎内部错误(XX)归已失败,带引擎侧原因", async () => {
    stubbedFetch.mockResolvedValueOnce(
      pistonResponse({
        run: {
          stdout: "",
          stderr: "",
          code: null,
          signal: null,
          status: "XX",
          wall_time: 0,
        },
      }),
    );

    const outcome = await executeOnPiston({
      language: "python",
      content: "print(1)",
    });

    expect(outcome.status).toBe("failed");
    expect(outcome.message).not.toBeNull();
  });

  it("HTTP 非 2xx 响应归已失败,原因为服务不可用词汇", async () => {
    stubbedFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => ({ message: "bad gateway" }),
    });

    const outcome = await executeOnPiston({
      language: "python",
      content: "print(1)",
    });

    expect(outcome.status).toBe("failed");
    expect(outcome.message).toBe(PISTON_SERVICE_UNAVAILABLE);
  });

  it("网络异常(fetch reject)归已失败,原因为服务不可用词汇", async () => {
    stubbedFetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const outcome = await executeOnPiston({
      language: "python",
      content: "print(1)",
    });

    expect(outcome.status).toBe("failed");
    expect(outcome.message).toBe(PISTON_SERVICE_UNAVAILABLE);
  });
});

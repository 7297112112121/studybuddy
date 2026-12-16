/**
 * AI 会话链路 e2e 共享基座(纪律「共享基座」:多消费者交互基座唯一实现,
 * 禁 spec 内私有复制):python 会话链路(LLM 与 agent-service)经 route
 * 拦截模拟——模拟端只做「python 本来会做的事」:经统一接口真端点写数据
 * /创建确认请求,再以 UI message 流回放文本与 CUSTOM 事件帧;读域、Redis
 * 确认标记与写断言全走真依赖。原自 chat-calendar.spec(AXY-35),chat-plan
 * spec(AXY-41)成为第二消费者后上提。
 */
import { readFileSync } from "node:fs";

import type { Page } from "@playwright/test";

/** 服务令牌与 webServer 同源:CI 注入进程环境(webServer env 透传同值);
    本地 shell 无注入时回退读 .env(Next webServer 同文件读取);均缺即空串。 */
export function serviceToken(): string {
  const fromProcess = process.env.AGENT_SERVICE_TOKEN;
  if (fromProcess) {
    return fromProcess.trim();
  }
  try {
    const env = readFileSync(".env", "utf8");
    const line = env
      .split("\n")
      .find((row) => row.startsWith("AGENT_SERVICE_TOKEN="));
    return line?.slice("AGENT_SERVICE_TOKEN=".length).trim() ?? "";
  } catch {
    return "";
  }
}

/** SSE 回放体:UI message chunk 帧序列(与 createUIMessageStream 同形)。 */
export function sse(chunks: unknown[]): string {
  return chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("");
}

/** 一次回复的 chunk 序列:文本链路 + 追加事件帧 + finish。 */
export function reply(text: string, extra: unknown[] = []): unknown[] {
  return [
    { type: "start", messageId: "r-1" },
    { type: "text-start", id: "t-1" },
    { type: "text-delta", id: "t-1", delta: text },
    { type: "text-end", id: "t-1" },
    ...extra,
    { type: "finish" },
  ];
}

export type TurnResult = { text: string; chunks: unknown[] };

export type CallResult = { status: number; body: unknown };

export type StubChatBackendOptions = {
  /** 历史读域桩回放的 UI message 列表(缺省空历史)。 */
  history?: unknown[];
};

/**
 * python 侧模拟端:agent/会话/历史读域桩 + /api/chat SSE 回放;onTurn
 * 收到末条用户文本与 call(真端点调用,cookie 透传保持本人会话、服务
 * 令牌透传过内网守卫),回执文本与事件帧由用例给出。
 */
export async function stubChatBackend(
  page: Page,
  onTurn: (
    userText: string,
    call: (path: string, init?: RequestInit) => Promise<CallResult>,
  ) => Promise<TurnResult>,
  options: StubChatBackendOptions = {},
): Promise<void> {
  const token = serviceToken();
  const json = (status: number, payload: unknown) => ({
    status,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

  await page.route("**/api/chat/agents", (route) =>
    route.fulfill(
      json(200, {
        ok: true,
        data: [
          { id: "agt-1", name: "学习伙伴", createdAt: "2026-12-01T00:00:00" },
        ],
      }),
    ),
  );
  await page.route("**/api/chat/sessions**", (route) =>
    route.fulfill(
      json(
        200,
        route.request().method() === "GET"
          ? { ok: true, data: [] }
          : { ok: true, data: { id: "s-1" } },
      ),
    ),
  );
  await page.route("**/api/chat/messages**", (route) =>
    route.fulfill(json(200, { ok: true, data: options.history ?? [] })),
  );

  await page.route("**/api/chat", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      return route.fulfill({ status: 405, body: "" });
    }
    const origin = new URL(request.url()).origin;
    const cookie = request.headers()["cookie"] ?? "";
    const call = async (
      path: string,
      init?: RequestInit,
    ): Promise<CallResult> => {
      const response = await fetch(`${origin}${path}`, {
        ...init,
        headers: {
          "content-type": "application/json",
          "x-service-token": token,
          ...init?.headers,
          cookie,
        },
      });
      let body: unknown = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }
      return { status: response.status, body };
    };
    const messages = request.postDataJSON() as {
      messages: Array<{
        role: string;
        parts: Array<{ type: string; text?: string }>;
      }>;
    };
    const userText =
      [...messages.messages]
        .reverse()
        .find((message) => message.role === "user")
        ?.parts.filter((part) => part.type === "text")
        .map((part) => part.text ?? "")
        .join("") ?? "";
    const turn = await onTurn(userText, call);
    await route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sse(reply(turn.text, turn.chunks)),
    });
  });
}

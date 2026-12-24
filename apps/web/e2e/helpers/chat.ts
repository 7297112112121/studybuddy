/**
 * AI 会话链路 e2e 共享基座(纪律「共享基座」:多消费者交互基座唯一实现,
 * 禁 spec 内私有复制):python 会话链路(LLM 与 agent-service)经 route
 * 拦截模拟——模拟端只做「python 本来会做的事」:经统一接口真端点写数据,
 * 再以 UI message 流回放文本、CUSTOM 事件帧与 AskUser 卡片部件(AXY-67);
 * 读域与写断言全走真依赖。原自 chat-calendar.spec(AXY-35),chat-plan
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

/** 续流文本片段(同一 assistant 消息续写,不含 start)。 */
export function continuation(text: string, extra: unknown[] = []): unknown[] {
  return [
    { type: "text-start", id: "t-1" },
    { type: "text-delta", id: "t-1", delta: text },
    { type: "text-end", id: "t-1" },
    ...extra,
    { type: "finish" },
  ];
}

/** 删除确认 AskUser 单题(与 agent-service delete_guard 服务端生成口径
 *  对齐:确认删除/取消固定选项,单选,无其他标签)。 */
export type DeleteConfirmQuestion = {
  question: string;
  header: string;
  context: string;
  options: Array<{ label: string; description: string }>;
  multi_select: boolean;
};

export function deleteConfirmQuestions(
  typeLabel: string,
  targetId: string,
  name: string,
): DeleteConfirmQuestion[] {
  return [
    {
      question: `确定删除${typeLabel}「${name}」吗?`,
      header: "删除确认",
      context: `待删除${typeLabel}:${name}(${targetId})。删除后无法恢复。`,
      options: [
        {
          label: "确认删除",
          description: `确认删除这个${typeLabel}`,
        },
        { label: "取消", description: `保留这个${typeLabel}` },
      ],
      multi_select: false,
    },
  ];
}

/** AskUser 待作答卡片部件(data part,非 transient)。 */
export function askUserPending(
  toolCallId: string,
  replyId: string,
  questions: unknown[],
): unknown {
  return {
    type: "data-ask-user",
    id: toolCallId,
    data: {
      toolCallId,
      replyId,
      status: "pending",
      questions,
      answers: null,
    },
  };
}

/** AskUser 已作答卡片部件(作答续流回传)。 */
export function askUserAnswered(
  body: AskUserRequestBody,
  questions: unknown[],
): unknown {
  return {
    type: "data-ask-user",
    id: body.toolCallId,
    data: {
      toolCallId: body.toolCallId,
      replyId: body.replyId,
      status: "answered",
      questions,
      answers: body.answers,
    },
  };
}

/** AskUser 活跃作答请求体(transport 切到 /api/chat/ask-user 后载荷)。 */
export type AskUserRequestBody = {
  agentId: string;
  sessionId: string;
  replyId: string;
  toolCallId: string;
  answers: Array<{
    question: string;
    selected: string[];
    other: string | null;
  }>;
};

export type CallResult = { status: number; body: unknown };

export type StubChatBackendOptions = {
  /** 历史读域桩回放的 UI message 列表(缺省空历史)。 */
  history?: unknown[];
  /** AskUser 活跃作答回执(模拟续流);缺省回文本空回执。 */
  onAskUser?: (
    body: AskUserRequestBody,
    call: (path: string, init?: RequestInit) => Promise<CallResult>,
  ) => Promise<TurnResult | void>;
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

  const makeCall =
    (origin: string, cookie: string) =>
    async (path: string, init?: RequestInit): Promise<CallResult> => {
      const response = await fetch(`${origin}${path}`, {
        ...init,
        headers: {
          "content-type": "application/json",
          "x-service-token": token,
          ...init?.headers,
          cookie,
        },
      });
      let responseBody: unknown = null;
      try {
        responseBody = await response.json();
      } catch {
        responseBody = null;
      }
      return { status: response.status, body: responseBody };
    };

  await page.route("**/api/chat/ask-user", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      return route.fulfill({ status: 405, body: "" });
    }
    const origin = new URL(request.url()).origin;
    const cookie = request.headers()["cookie"] ?? "";
    const body = request.postDataJSON() as AskUserRequestBody;
    const turn = options.onAskUser
      ? await options.onAskUser(body, makeCall(origin, cookie))
      : undefined;
    const chunks = turn
      ? continuation(turn.text, turn.chunks)
      : continuation("");
    await route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body: sse(chunks),
    });
  });

  await page.route("**/api/chat/interrupt", (route) =>
    route.fulfill(
      json(200, {
        ok: true,
        data: { interrupted: false, toolCallIds: [] },
      }),
    ),
  );

  await page.route("**/api/chat", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") {
      return route.fulfill({ status: 405, body: "" });
    }
    const origin = new URL(request.url()).origin;
    const cookie = request.headers()["cookie"] ?? "";
    const call = makeCall(origin, cookie);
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

/**
 * AI 日程增删改同屏三旅程 e2e(S-01/02/03/04):聊天与日历同屏((app) 壳
 * AI 侧栏 + 日历视图),python 会话链路(LLM 与 agent-service)经 route
 * 拦截模拟——模拟端只做「python 本来会做的事」:经统一接口真端点写日程
 * /创建确认请求,再以 UI message 流回放文本与 CUSTOM 事件帧;日历读域、
 * Redis 确认标记与删除断言全走真依赖。周一锚取固定字面深链,跨周分支
 * 确定性执行。
 */
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { createViaSlot, weekBlock } from "./helpers/calendar";

const WEEK_MONDAY = "2026-12-07";
const WEDNESDAY = "2026-12-09";
const AGENT_NAME = "学习伙伴";
const ENTRY_TITLE = "复习计划";

/** 服务令牌与 webServer 同源:CI 注入进程环境(webServer env 透传同值);
    本地 shell 无注入时回退读 .env(Next webServer 同文件读取);均缺即空串。 */
function serviceToken(): string {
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
function sse(chunks: unknown[]): string {
  return chunks.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("");
}

/** 一次回复的 chunk 序列:文本链路 + 追加事件帧 + finish。 */
function reply(text: string, extra: unknown[] = []): unknown[] {
  return [
    { type: "start", messageId: "r-1" },
    { type: "text-start", id: "t-1" },
    { type: "text-delta", id: "t-1", delta: text },
    { type: "text-end", id: "t-1" },
    ...extra,
    { type: "finish" },
  ];
}

const changedChunk = (action: string, entryId: string) => ({
  type: "data-calendar-changed",
  data: { action, entryId },
  transient: true,
});

type TurnResult = { text: string; chunks: unknown[] };

type CallResult = { status: number; body: unknown };

/**
 * python 侧模拟端:agent/会话/历史读域桩 + /api/chat SSE 回放;onTurn
 * 收到末条用户文本与 call(真端点调用,cookie 透传保持本人会话、服务
 * 令牌透传过内网守卫),回执文本与事件帧由用例给出。
 */
async function stubChatBackend(
  page: Page,
  onTurn: (
    userText: string,
    call: (path: string, init?: RequestInit) => Promise<CallResult>,
  ) => Promise<TurnResult>,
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
          { id: "agt-1", name: AGENT_NAME, createdAt: "2026-12-01T00:00:00" },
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
    route.fulfill(json(200, { ok: true, data: [] })),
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

/** 注册、固定周深链直达日历,并在 AI 侧栏选定学习伙伴进入线程。 */
async function openChatOnFixedWeek(page: Page): Promise<void> {
  await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
  await page.goto(`/calendar?week=${WEEK_MONDAY}`);
  await page.getByRole("option", { name: AGENT_NAME }).click();
  await expect(page.getByPlaceholder("输入消息")).toBeVisible();
}

async function send(page: Page, text: string): Promise<void> {
  await page.getByPlaceholder("输入消息").fill(text);
  await page.getByRole("button", { name: "发送" }).click();
}

test.describe("AI 日程增删改同屏三旅程", () => {
  test("AI 创建日程 → 变更事件驱动同屏色块出现,无需刷新", async ({ page }) => {
    await stubChatBackend(page, async (userText, call) => {
      expect(userText).toContain("复习");
      const created = await call("/api/calendar/entries", {
        method: "POST",
        body: JSON.stringify({
          date: WEDNESDAY,
          title: ENTRY_TITLE,
          content: null,
          startTime: "14:00",
          endTime: "15:00",
        }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status, `创建回执 ${JSON.stringify(payload)}`).toBe(200);
      expect(payload.ok).toBe(true);
      return {
        text: `已为你安排周三 14:00–15:00 的${ENTRY_TITLE}`,
        chunks: [changedChunk("created", payload.data.id)],
      };
    });
    await openChatOnFixedWeek(page);

    await send(page, "帮我周三下午安排复习计划");

    // 聊天回复与色块同屏落定(变更事件 → 日历整域重取),全程无导航
    await expect(
      page.getByText(`已为你安排周三 14:00–15:00 的${ENTRY_TITLE}`),
    ).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();
  });

  test("AI 修改日程 → 同屏色块即时更新为新标题与时段", async ({ page }) => {
    let entryId = "";
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("改到上午")) {
        expect(entryId, "前轮创建已捕获条目 id").not.toBe("");
        const updated = await call(`/api/calendar/entries/${entryId}`, {
          method: "PUT",
          body: JSON.stringify({
            date: WEDNESDAY,
            title: "复习冲刺",
            content: null,
            startTime: "10:00",
            endTime: "11:00",
          }),
        });
        expect(updated.status, `修改回执 ${JSON.stringify(updated.body)}`).toBe(
          200,
        );
        return {
          text: "已改到上午 10:00–11:00",
          chunks: [changedChunk("updated", entryId)],
        };
      }
      const created = await call("/api/calendar/entries", {
        method: "POST",
        body: JSON.stringify({
          date: WEDNESDAY,
          title: ENTRY_TITLE,
          content: null,
          startTime: "14:00",
          endTime: "15:00",
        }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status).toBe(200);
      entryId = payload.data.id;
      return {
        text: `已为你安排周三 14:00–15:00 的${ENTRY_TITLE}`,
        chunks: [changedChunk("created", entryId)],
      };
    });
    await openChatOnFixedWeek(page);

    await send(page, "帮我周三下午安排复习计划");
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();

    await send(page, "把复习计划改到上午 10:00–11:00");

    await expect(page.getByText("已改到上午 10:00–11:00")).toBeVisible();
    await expect(weekBlock(page, "复习冲刺")).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toHaveCount(0);
  });

  test("AI 删除:确认卡出现,确认后同屏色块消失", async ({ page }) => {
    let entryId = "";
    let requestId = "";
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("帮我删除")) {
        const entries = await call(`/api/calendar/entries?week=${WEEK_MONDAY}`);
        const found = (
          entries.body as {
            ok: boolean;
            data: Array<{ id: string; title: string }>;
          }
        ).data.find((entry) => entry.title === ENTRY_TITLE);
        expect(found, "周读域命中目标条目").toBeDefined();
        const session = await call("/api/auth/get-session");
        const userId = (session.body as { user: { id: string } }).user.id;
        const confirm = await call("/api/internal/calendar/confirm-requests", {
          method: "POST",
          body: JSON.stringify({ entryId: found!.id, userId }),
        });
        const payload = confirm.body as {
          ok: boolean;
          data: { requestId: string; entryId: string; title: string };
        };
        expect(confirm.status, `确认请求回执 ${JSON.stringify(payload)}`).toBe(
          200,
        );
        entryId = payload.data.entryId;
        requestId = payload.data.requestId;
        return {
          text: "确认后我才会删除这条日程",
          chunks: [
            {
              type: "data-calendar-delete-confirm",
              id: payload.data.requestId,
              data: payload.data,
            },
          ],
        };
      }
      // 确认通知轮(用户点击确认卡):经真端点携确认请求 id 删除
      // (BR-3 断言在服务端)
      expect(requestId, "前轮确认请求已捕获").not.toBe("");
      const deleted = await call(
        `/api/calendar/entries/${entryId}?confirmRequestId=${requestId}`,
        { method: "DELETE" },
      );
      expect(deleted.status, `删除回执 ${JSON.stringify(deleted.body)}`).toBe(
        200,
      );
      return {
        text: "已删除这条日程",
        chunks: [changedChunk("deleted", entryId)],
      };
    });
    await openChatOnFixedWeek(page);
    await createViaSlot(
      page,
      { title: ENTRY_TITLE, start: "14:00", end: "15:00" },
      { weekdayLabel: "周三", time: "14:00" },
    );

    await send(page, "帮我删除复习计划");

    // 确认卡留存对话流:目标标题只读呈现,未经确认不删除
    await expect(page.getByText("确认后我才会删除这条日程")).toBeVisible();
    await expect(page.getByLabel("日程标题")).toHaveValue(ENTRY_TITLE);
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();

    await page.getByRole("button", { name: "删除" }).click();

    await expect(page.getByText("已删除这条日程")).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toHaveCount(0);
  });

  test("AI 删除:取消后条目保留(仅通知未删除)", async ({ page }) => {
    await stubChatBackend(page, async (userText) => {
      if (userText.includes("帮我删除")) {
        return {
          text: "确认后我才会删除这条日程",
          chunks: [
            {
              type: "data-calendar-delete-confirm",
              id: "req-e2e-1",
              data: {
                requestId: "req-e2e-1",
                entryId: "entry-e2e-1",
                title: ENTRY_TITLE,
              },
            },
          ],
        };
      }
      // 取消通知轮(用户点击取消卡):不调任何写端点,仅文本回执
      return { text: "好的,已保留这条日程", chunks: [] };
    });
    await openChatOnFixedWeek(page);
    await createViaSlot(
      page,
      { title: ENTRY_TITLE, start: "14:00", end: "15:00" },
      { weekdayLabel: "周三", time: "14:00" },
    );

    await send(page, "帮我删除复习计划");
    await expect(page.getByLabel("日程标题")).toHaveValue(ENTRY_TITLE);

    await page.getByRole("button", { name: "取消" }).click();

    await expect(page.getByText("好的,已保留这条日程")).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();
  });
});

/**
 * AI 日程增删改同屏三旅程 e2e(S-01/02/03/04):聊天与日历同屏((app) 壳
 * AI 侧栏 + 日历视图),python 会话链路(LLM 与 agent-service)经 route
 * 拦截模拟——模拟端只做「python 本来会做的事」:经统一接口真端点写日程
 * /创建确认请求,再以 UI message 流回放文本与 CUSTOM 事件帧;日历读域、
 * Redis 确认标记与删除断言全走真依赖。周一锚取固定字面深链,跨周分支
 * 确定性执行。会话模拟基座自 helpers/chat(多消费者共享)。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { createViaSlot, weekBlock } from "./helpers/calendar";
import { stubChatBackend } from "./helpers/chat";

const WEEK_MONDAY = "2026-12-07";
const WEDNESDAY = "2026-12-09";
const AGENT_NAME = "学习伙伴";
const ENTRY_TITLE = "复习计划";

const changedChunk = (action: string, entryId: string) => ({
  type: "data-calendar-changed",
  data: { action, entryId },
  transient: true,
});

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
          startTime: `${WEDNESDAY}T14:00`,
          endTime: `${WEDNESDAY}T15:00`,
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
            startTime: `${WEDNESDAY}T10:00`,
            endTime: `${WEDNESDAY}T11:00`,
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
          startTime: `${WEDNESDAY}T14:00`,
          endTime: `${WEDNESDAY}T15:00`,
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

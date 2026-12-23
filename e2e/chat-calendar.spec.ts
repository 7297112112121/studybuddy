/**
 * AI 日程增删改同屏三旅程 e2e(S-01/02/03/04):聊天与日历同屏((app) 壳
 * AI 侧栏 + 日历视图),python 会话链路(LLM 与 agent-service)经 route
 * 拦截模拟——模拟端只做「python 本来会做的事」:经统一接口真端点写日程
 * /删除(AskUser 确认证据由真实 agent-service 删除工具承担,模拟端按
 * 服务端确认题回放 AskUser 卡片部件并在用户提交答案后续流),再以 UI
 * message 流回放文本与 CUSTOM 事件帧;日历读域与删除断言全走真依赖。
 * 周一锚取固定字面深链,跨周分支确定性执行。会话模拟基座自 helpers/chat
 * (多消费者共享)。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { createViaSlot, weekBlock } from "./helpers/calendar";
import {
  askUserAnswered,
  askUserPending,
  deleteConfirmQuestions,
  stubChatBackend,
} from "./helpers/chat";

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

  test("AI 删除:AskUser 卡片出现,确认后同屏色块消失", async ({ page }) => {
    let entryId = "";
    let questions = deleteConfirmQuestions("日程", "", ENTRY_TITLE);
    await stubChatBackend(
      page,
      async (userText, call) => {
        expect(userText).toContain("帮我删除");
        const entries = await call(`/api/calendar/entries?week=${WEEK_MONDAY}`);
        const found = (
          entries.body as {
            ok: boolean;
            data: Array<{ id: string; title: string }>;
          }
        ).data.find((entry) => entry.title === ENTRY_TITLE);
        expect(found, "周读域命中目标条目").toBeDefined();
        entryId = found!.id;
        questions = deleteConfirmQuestions("日程", entryId, ENTRY_TITLE);
        return {
          text: "确认后我才会删除这条日程",
          chunks: [askUserPending("call-1", "r-1", questions)],
        };
      },
      {
        onAskUser: async (body, call) => {
          expect(body.answers[0]?.selected).toEqual(["确认删除"]);
          const deleted = await call(`/api/calendar/entries/${entryId}`, {
            method: "DELETE",
          });
          expect(
            deleted.status,
            `删除回执 ${JSON.stringify(deleted.body)}`,
          ).toBe(200);
          return {
            text: "已删除这条日程",
            chunks: [
              askUserAnswered(body, questions),
              changedChunk("deleted", entryId),
            ],
          };
        },
      },
    );
    await openChatOnFixedWeek(page);
    await createViaSlot(
      page,
      { title: ENTRY_TITLE, start: "14:00", end: "15:00" },
      { weekdayLabel: "周三", time: "14:00" },
    );

    await send(page, "帮我删除复习计划");

    // AskUser 确认卡片留存对话流:题干写明目标名称,未经确认不删除
    await expect(page.getByText("确认后我才会删除这条日程")).toBeVisible();
    await expect(page.getByText(questions[0]!.question)).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();

    await page.getByLabel("确认删除").check();
    await page.getByRole("button", { name: "提交答案" }).click();

    await expect(page.getByText("已删除这条日程")).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toHaveCount(0);
  });

  test("AI 删除:选择取消后条目保留(零删除)", async ({ page }) => {
    const questions = deleteConfirmQuestions(
      "日程",
      "entry-e2e-1",
      ENTRY_TITLE,
    );
    await stubChatBackend(
      page,
      async () => {
        return {
          text: "确认后我才会删除这条日程",
          chunks: [askUserPending("call-1", "r-1", questions)],
        };
      },
      {
        onAskUser: async (body, call) => {
          expect(body.answers[0]?.selected).toEqual(["取消"]);
          // 取消不得调用删除端点:先真读确认条目仍在
          const entries = await call(
            `/api/calendar/entries?week=${WEEK_MONDAY}`,
          );
          expect(
            (entries.body as { data: Array<{ title: string }> }).data.some(
              (entry) => entry.title === ENTRY_TITLE,
            ),
          ).toBe(true);
          return {
            text: "好的,已保留这条日程",
            chunks: [askUserAnswered(body, questions)],
          };
        },
      },
    );
    await openChatOnFixedWeek(page);
    await createViaSlot(
      page,
      { title: ENTRY_TITLE, start: "14:00", end: "15:00" },
      { weekdayLabel: "周三", time: "14:00" },
    );

    await send(page, "帮我删除复习计划");
    await expect(page.getByText(questions[0]!.question)).toBeVisible();

    await page.getByLabel("取消").check();
    await page.getByRole("button", { name: "提交答案" }).click();

    await expect(page.getByText("好的,已保留这条日程")).toBeVisible();
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();
  });
});

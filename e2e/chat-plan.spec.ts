/**
 * AI 计划增删改同屏旅程 e2e(S-01/02/04,S-06/07/08):聊天与计划视图同屏
 * ((app) 壳 AI 侧栏 + /calendar 计划视图),python 会话链路(LLM 与
 * agent-service)经 route 拦截模拟——模拟端只做「python 本来会做的事」:
 * 经统一接口真端点写计划/日程/创建确认请求,再以 UI message 流回放文本
 * 与 CUSTOM 事件帧;计划读域、Redis 确认标记与删除断言全走真依赖。
 * 周一锚取固定字面深链,确定性执行;删除计划不清日程(BR-10)以日历视图
 * 色块保留直证。会话模拟基座自 helpers/chat(多消费者共享)。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { weekBlock } from "./helpers/calendar";
import { stubChatBackend } from "./helpers/chat";
import { attachIssueCollector } from "./helpers/console";

const WEEK_MONDAY = "2026-12-07";
const WEDNESDAY = "2026-12-09";
const AGENT_NAME = "学习伙伴";
const PLAN_NAME = "三周复习计划";
const ENTRY_TITLE = "英语晨读";

const planChangedChunk = (
  action: string,
  planId: string,
  entryId: string | null = null,
) => ({
  type: "data-plan-changed",
  data: { action, planId, entryId },
  transient: true,
});

/** 注册、固定周深链直达日历页,选定学习伙伴进入线程。 */
async function openChatOnFixedWeek(page: Page): Promise<void> {
  await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
  await page.goto(`/calendar?week=${WEEK_MONDAY}`);
  await page.getByRole("option", { name: AGENT_NAME }).click();
  await expect(page.getByPlaceholder("输入消息")).toBeVisible();
}

/** 切到计划视图(页内视图开关)。 */
async function openPlanView(page: Page): Promise<void> {
  await page.getByRole("button", { name: "计划视图" }).click();
}

async function send(page: Page, text: string): Promise<void> {
  await page.getByPlaceholder("输入消息").fill(text);
  await page.getByRole("button", { name: "发送" }).click();
}

test.describe("AI 计划增删改同屏旅程", () => {
  test("AI 创建计划 → 变更事件驱动计划胶囊出现,无需刷新(S-01)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    let planId = "";
    await stubChatBackend(page, async (userText, call) => {
      expect(userText).toContain("三周");
      const created = await call("/api/plans", {
        method: "POST",
        body: JSON.stringify({ name: PLAN_NAME }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status, `创建回执 ${JSON.stringify(payload)}`).toBe(200);
      expect(payload.ok).toBe(true);
      planId = payload.data.id;
      return {
        text: `已创建计划「${PLAN_NAME}」`,
        chunks: [planChangedChunk("created", planId)],
      };
    });
    await openChatOnFixedWeek(page);
    await openPlanView(page);

    // 前置:计划集合为空(空态引导),创建后同屏出现胶囊
    await expect(
      page.getByText("还没有计划,创建第一个计划开始整理日程"),
    ).toBeVisible();

    await send(page, `帮我建个${PLAN_NAME}`);

    await expect(page.getByText(`已创建计划「${PLAN_NAME}」`)).toBeVisible();
    await expect(page.getByRole("tab", { name: PLAN_NAME })).toBeVisible();
    collector.expectClean();
  });

  test("AI 计划内新建日程 → 线性视图即时出现成员日程(S-02)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    let planId = "";
    let entryId = "";
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("英语晨读")) {
        expect(planId, "前轮创建已捕获计划 id").not.toBe("");
        const created = await call("/api/calendar/entries", {
          method: "POST",
          body: JSON.stringify({
            planId,
            date: WEDNESDAY,
            title: ENTRY_TITLE,
            content: null,
            startTime: `${WEDNESDAY}T07:00`,
            endTime: `${WEDNESDAY}T08:00`,
          }),
        });
        const payload = created.body as { ok: boolean; data: { id: string } };
        expect(created.status, `建日程回执 ${JSON.stringify(payload)}`).toBe(
          200,
        );
        entryId = payload.data.id;
        return {
          text: `已在计划内安排${ENTRY_TITLE}`,
          chunks: [planChangedChunk("collected", planId, entryId)],
        };
      }
      const created = await call("/api/plans", {
        method: "POST",
        body: JSON.stringify({ name: PLAN_NAME }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status).toBe(200);
      planId = payload.data.id;
      return {
        text: `已创建计划「${PLAN_NAME}」`,
        chunks: [planChangedChunk("created", planId)],
      };
    });
    await openChatOnFixedWeek(page);
    await openPlanView(page);

    await send(page, `帮我建个${PLAN_NAME}`);
    await expect(page.getByRole("tab", { name: PLAN_NAME })).toBeVisible();
    await page.getByRole("tab", { name: PLAN_NAME }).click();

    await send(page, `在计划里安排周三早上${ENTRY_TITLE}`);

    await expect(page.getByText(`已在计划内安排${ENTRY_TITLE}`)).toBeVisible();
    await expect(page.getByText(ENTRY_TITLE, { exact: true })).toBeVisible();
    collector.expectClean();
  });

  test("AI 删除计划:确认卡出现,确认后计划消失且成员日程保留(S-06/07,BR-10)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    let planId = "";
    let entryId = "";
    let requestId = "";
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("帮我删除")) {
        const session = await call("/api/auth/get-session");
        const userId = (session.body as { user: { id: string } }).user.id;
        const confirm = await call("/api/internal/plan/confirm-requests", {
          method: "POST",
          body: JSON.stringify({ planId, userId }),
        });
        const payload = confirm.body as {
          ok: boolean;
          data: { requestId: string; planId: string; planName: string };
        };
        expect(confirm.status, `确认请求回执 ${JSON.stringify(payload)}`).toBe(
          200,
        );
        requestId = payload.data.requestId;
        return {
          text: "确认后我才会删除这个计划",
          chunks: [
            {
              type: "data-plan-delete-confirm",
              id: payload.data.requestId,
              data: payload.data,
            },
          ],
        };
      }
      if (userText.includes("我确认删除这个计划")) {
        // 确认通知轮(用户点击确认卡):经真端点携确认请求 id 删除
        // (BR-5 断言在服务端)
        expect(requestId, "前轮确认请求已捕获").not.toBe("");
        const deleted = await call(
          `/api/plans/${planId}?confirmRequestId=${requestId}`,
          { method: "DELETE" },
        );
        expect(deleted.status, `删除回执 ${JSON.stringify(deleted.body)}`).toBe(
          200,
        );
        return {
          text: "已删除这个计划,日程已保留",
          chunks: [planChangedChunk("deleted", planId, entryId)],
        };
      }
      if (userText.includes("英语晨读")) {
        const created = await call("/api/calendar/entries", {
          method: "POST",
          body: JSON.stringify({
            planId,
            date: WEDNESDAY,
            title: ENTRY_TITLE,
            content: null,
            startTime: `${WEDNESDAY}T07:00`,
            endTime: `${WEDNESDAY}T08:00`,
          }),
        });
        const payload = created.body as { ok: boolean; data: { id: string } };
        expect(created.status).toBe(200);
        entryId = payload.data.id;
        return {
          text: `已在计划内安排${ENTRY_TITLE}`,
          chunks: [planChangedChunk("collected", planId, entryId)],
        };
      }
      const created = await call("/api/plans", {
        method: "POST",
        body: JSON.stringify({ name: PLAN_NAME }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status).toBe(200);
      planId = payload.data.id;
      return {
        text: `已创建计划「${PLAN_NAME}」`,
        chunks: [planChangedChunk("created", planId)],
      };
    });
    await openChatOnFixedWeek(page);
    await openPlanView(page);

    await send(page, `帮我建个${PLAN_NAME}`);
    await page.getByRole("tab", { name: PLAN_NAME }).click();
    await send(page, `在计划里安排周三早上${ENTRY_TITLE}`);
    await expect(page.getByText(ENTRY_TITLE, { exact: true })).toBeVisible();

    await send(page, `帮我删除${PLAN_NAME}`);

    // 确认卡留存对话流:计划名只读呈现,未经确认不删除
    await expect(page.getByText("确认后我才会删除这个计划")).toBeVisible();
    await expect(page.getByLabel("计划名称")).toHaveValue(PLAN_NAME);
    await expect(page.getByRole("tab", { name: PLAN_NAME })).toBeVisible();

    // 卡片删除按钮收窄到 AI 侧栏:计划切换器的删除{name} 图标按钮同名
    // (降级根因:重名 aria-label,根因注释留痕)
    await page
      .getByTestId("ai-rail")
      .getByRole("button", { name: "删除" })
      .click();

    await expect(page.getByText("已删除这个计划,日程已保留")).toBeVisible();
    await expect(page.getByRole("tab", { name: PLAN_NAME })).toHaveCount(0);

    // BR-10:成员日程不被删除,切回日历视图色块仍在
    await page.getByRole("button", { name: "日历视图" }).click();
    await expect(weekBlock(page, ENTRY_TITLE)).toBeVisible();
    collector.expectClean();
  });

  test("AI 删除计划:取消后计划保留(S-08)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    let planId = "";
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("帮我删除")) {
        const session = await call("/api/auth/get-session");
        const userId = (session.body as { user: { id: string } }).user.id;
        const confirm = await call("/api/internal/plan/confirm-requests", {
          method: "POST",
          body: JSON.stringify({ planId, userId }),
        });
        const payload = confirm.body as {
          ok: boolean;
          data: { requestId: string; planId: string; planName: string };
        };
        expect(confirm.status).toBe(200);
        return {
          text: "确认后我才会删除这个计划",
          chunks: [
            {
              type: "data-plan-delete-confirm",
              id: payload.data.requestId,
              data: payload.data,
            },
          ],
        };
      }
      // 取消通知轮(用户点击取消卡):不调任何写端点,仅文本回执
      if (userText.includes("先不删除这个计划")) {
        return { text: "好的,已保留这个计划", chunks: [] };
      }
      const created = await call("/api/plans", {
        method: "POST",
        body: JSON.stringify({ name: PLAN_NAME }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status).toBe(200);
      planId = payload.data.id;
      return {
        text: `已创建计划「${PLAN_NAME}」`,
        chunks: [planChangedChunk("created", planId)],
      };
    });
    await openChatOnFixedWeek(page);
    await openPlanView(page);

    await send(page, `帮我建个${PLAN_NAME}`);
    await page.getByRole("tab", { name: PLAN_NAME }).click();

    await send(page, `帮我删除${PLAN_NAME}`);
    await expect(page.getByLabel("计划名称")).toHaveValue(PLAN_NAME);

    await page.getByRole("button", { name: "取消" }).click();

    await expect(page.getByText("好的,已保留这个计划")).toBeVisible();
    await expect(page.getByRole("tab", { name: PLAN_NAME })).toBeVisible();
    collector.expectClean();
  });
});

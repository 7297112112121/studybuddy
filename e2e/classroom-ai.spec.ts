/**
 * 课堂代码 AI 助手同屏旅程 e2e(AXY-39,S-1/S-2/S-5):聊天与课堂编辑器
 * 同屏((app) 壳 AI 侧栏 + /classroom),python 会话链路(LLM 与
 * agent-service)经 route 拦截模拟——模拟端只做「python 本来会做的事」:
 * 经统一接口真端点写代码/创建确认请求/携确认 id 删除,再以 UI message
 * 流回放文本与 CUSTOM 事件帧;课堂读域、Redis 确认标记与删除断言全走
 * 真依赖。会话模拟基座自 helpers/chat(多消费者共享),课堂交互基座自
 * helpers/classroom;确认卡片只读呈现与未经确认不删除(BR-5)负空间直证。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { stubChatBackend, type CallResult } from "./helpers/chat";
import {
  createCode,
  editorContent,
} from "./helpers/classroom";
import { attachIssueCollector } from "./helpers/console";

const AGENT_NAME = "学习伙伴";

type CallFn = (path: string, init?: RequestInit) => Promise<CallResult>;

const classroomChangedChunk = (action: string, codeId: string) => ({
  type: "data-classroom-changed",
  data: { action, codeId },
  transient: true,
});

/** 注册直达课堂页,选定学习伙伴进入线程。 */
async function openChatOnClassroom(page: Page): Promise<void> {
  await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
  await page.goto("/classroom");
  await expect(page.getByTestId("draft-editor")).toBeVisible();
  await page.getByRole("option", { name: AGENT_NAME }).click();
  await expect(page.getByPlaceholder("输入消息")).toBeVisible();
}

async function send(page: Page, text: string): Promise<void> {
  await page.getByPlaceholder("输入消息").fill(text);
  await page.getByRole("button", { name: "发送" }).click();
}

/** 经真列表端点按名称定位代码 id(python 查询工具的等价动作)。 */
async function findCodeIdByName(
  call: CallFn,
  name: string,
): Promise<string> {
  const list = await call("/api/classroom/codes");
  const payload = list.body as {
    ok: boolean;
    data: { items: Array<{ id: string; name: string }> };
  };
  const item = payload.data.items.find((row) => row.name === name);
  expect(item, `列表含 ${name}:${JSON.stringify(payload)}`).toBeTruthy();
  return item!.id;
}

test.describe("课堂代码 AI 助手同屏旅程", () => {
  test("AI 创建代码 → 列表出现并自动打开新份,无需刷新(S-2,AC-1)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    let codeId = "";
    await stubChatBackend(page, async (userText, call) => {
      expect(userText).toContain("冒泡排序");
      const created = await call("/api/classroom/codes", {
        method: "POST",
        body: JSON.stringify({ name: "冒泡排序" }),
      });
      const payload = created.body as { ok: boolean; data: { id: string } };
      expect(created.status, `创建回执 ${JSON.stringify(payload)}`).toBe(200);
      codeId = payload.data.id;
      return {
        text: "已创建代码「冒泡排序」",
        chunks: [classroomChangedChunk("created", codeId)],
      };
    });
    await openChatOnClassroom(page);

    // 前置:名下无代码(空态引导在场),创建后同屏出现并自动打开
    await expect(page.getByTestId("draft-empty-hint")).toBeVisible();

    await send(page, "帮我建一份冒泡排序的代码");

    await expect(page.getByText("已创建代码「冒泡排序」")).toBeVisible();
    const option = page.getByRole("option", { name: "冒泡排序" });
    await expect(option).toBeVisible();
    await expect(option).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("draft-editor")).toBeVisible();
    collector.expectClean();
  });

  test("AI 改写选中份 → 编辑器即时呈现 AI 版,无需刷新(S-1,AC-2)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async (_userText, call) => {
      const codeId = await findCodeIdByName(call, "排序练习");
      const saved = await call(`/api/classroom/codes/${codeId}`, {
        method: "PUT",
        body: JSON.stringify({
          content: "def bubble_sort(nums):\n    return sorted(nums)",
          language: "python",
        }),
      });
      expect(saved.status, `改写回执 ${JSON.stringify(saved.body)}`).toBe(200);
      return {
        text: "已把冒泡排序写入这份代码",
        chunks: [classroomChangedChunk("updated", codeId)],
      };
    });
    await openChatOnClassroom(page);
    await createCode(page, "排序练习");

    await send(page, "帮我写一个冒泡排序");

    await expect(page.getByText("已把冒泡排序写入这份代码")).toBeVisible();
    await expect(editorContent(page)).toContainText("def bubble_sort");
    collector.expectClean();
  });

  test("AI 删除代码:确认卡出现,确认后代码消失并回落第一份(S-5,U-2-2a)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    let requestId = "";
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("帮我删除")) {
        const codeId = await findCodeIdByName(call, "目标份");
        const session = await call("/api/auth/get-session");
        const userId = (session.body as { user: { id: string } }).user.id;
        const confirm = await call(
          "/api/internal/classroom/confirm-requests",
          {
            method: "POST",
            body: JSON.stringify({ codeId, userId }),
          },
        );
        const payload = confirm.body as {
          ok: boolean;
          data: { requestId: string; codeId: string; codeName: string };
        };
        expect(confirm.status, `确认请求回执 ${JSON.stringify(payload)}`).toBe(
          200,
        );
        requestId = payload.data.requestId;
        return {
          text: "确认后我才会删除这份代码",
          chunks: [
            {
              type: "data-classroom-delete-confirm",
              id: payload.data.requestId,
              data: payload.data,
            },
          ],
        };
      }
      if (userText.includes("我确认删除这份代码")) {
        // 确认通知轮(用户点击确认卡):经真端点携确认请求 id 删除
        // (BR-5 断言在服务端)
        expect(requestId, "前轮确认请求已捕获").not.toBe("");
        const codeId = await findCodeIdByName(call, "目标份");
        const deleted = await call(
          `/api/classroom/codes/${codeId}?confirmRequestId=${requestId}`,
          { method: "DELETE" },
        );
        expect(deleted.status, `删除回执 ${JSON.stringify(deleted.body)}`).toBe(
          200,
        );
        return {
          text: "已删除这份代码",
          chunks: [classroomChangedChunk("deleted", codeId)],
        };
      }
      return { text: "", chunks: [] };
    });
    await openChatOnClassroom(page);
    await createCode(page, "第一份");
    await editorContent(page).fill("first = 1");
    await page.getByTestId("draft-save-button").click();
    await createCode(page, "目标份");
    await editorContent(page).fill("target = 2");
    await page.getByTestId("draft-save-button").click();

    await send(page, "帮我删除目标份");

    // 确认卡留存对话流:代码名只读呈现,未经确认不删除(BR-5 负空间)
    await expect(page.getByText("确认后我才会删除这份代码")).toBeVisible();
    await expect(page.getByLabel("代码名称")).toHaveValue("目标份");
    await expect(page.getByRole("option", { name: "目标份" })).toBeVisible();

    // 卡片删除按钮收窄到 AI 侧栏:编辑器保存钮等无同名冲突
    await page
      .getByTestId("ai-rail")
      .getByRole("button", { name: "删除" })
      .click();

    await expect(page.getByText("已删除这份代码")).toBeVisible();
    await expect(page.getByRole("option", { name: "目标份" })).toHaveCount(0);
    // U-2-2a:当前打开份被删,回落列表第一份
    await expect(page.getByRole("option", { name: "第一份" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(editorContent(page)).toContainText("first = 1");
    collector.expectClean();
  });

  test("AI 删除代码:取消后代码保留(S-5 取消分支)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async (userText, call) => {
      if (userText.includes("帮我删除")) {
        const codeId = await findCodeIdByName(call, "保留份");
        const session = await call("/api/auth/get-session");
        const userId = (session.body as { user: { id: string } }).user.id;
        const confirm = await call(
          "/api/internal/classroom/confirm-requests",
          {
            method: "POST",
            body: JSON.stringify({ codeId, userId }),
          },
        );
        const payload = confirm.body as {
          ok: boolean;
          data: { requestId: string; codeId: string; codeName: string };
        };
        expect(confirm.status).toBe(200);
        return {
          text: "确认后我才会删除这份代码",
          chunks: [
            {
              type: "data-classroom-delete-confirm",
              id: payload.data.requestId,
              data: payload.data,
            },
          ],
        };
      }
      // 取消通知轮(用户点击取消卡):不调任何写端点,仅文本回执
      if (userText.includes("先不删除这份代码")) {
        return { text: "好的,已保留这份代码", chunks: [] };
      }
      return { text: "", chunks: [] };
    });
    await openChatOnClassroom(page);
    await createCode(page, "保留份");

    await send(page, "帮我删除保留份");
    await expect(page.getByLabel("代码名称")).toHaveValue("保留份");

    await page
      .getByTestId("ai-rail")
      .getByRole("button", { name: "取消" })
      .click();

    await expect(page.getByText("好的,已保留这份代码")).toBeVisible();
    await expect(page.getByRole("option", { name: "保留份" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    collector.expectClean();
  });
});

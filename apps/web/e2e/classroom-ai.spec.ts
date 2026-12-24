/**
 * 课堂代码 AI 助手同屏旅程 e2e(AXY-39,S-1/S-2/S-5):聊天与课堂编辑器
 * 同屏((app) 壳 AI 侧栏 + /classroom),python 会话链路(LLM 与
 * agent-service)经 route 拦截模拟——模拟端只做「python 本来会做的事」:
 * 经统一接口真端点写代码/删除(AskUser 确认证据由真实 agent-service 删除
 * 工具承担,模拟端按服务端确认题回放 AskUser 卡片部件并在用户提交答案
 * 后续流),再以 UI message 流回放文本与 CUSTOM 事件帧;课堂读域与删除
 * 断言全走真依赖。会话模拟基座自 helpers/chat(多消费者共享),课堂交互
 * 基座自 helpers/classroom;确认卡片题干呈现目标名称与未经确认不删除
 * (BR-5)负空间直证。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import {
  askUserAnswered,
  askUserPending,
  deleteConfirmQuestions,
  stubChatBackend,
  type CallResult,
} from "./helpers/chat";
import { createCode, editorContent } from "./helpers/classroom";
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
async function findCodeIdByName(call: CallFn, name: string): Promise<string> {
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

  test("AI 删除代码:AskUser 卡片出现,确认后代码消失并回落第一份(S-5,U-2-2a)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    let codeId = "";
    let questions = deleteConfirmQuestions("课堂代码", "", "目标份");
    await stubChatBackend(
      page,
      async (userText, call) => {
        expect(userText).toContain("帮我删除");
        codeId = await findCodeIdByName(call, "目标份");
        questions = deleteConfirmQuestions("课堂代码", codeId, "目标份");
        return {
          text: "确认后我才会删除这份代码",
          chunks: [askUserPending("call-1", "r-1", questions)],
        };
      },
      {
        onAskUser: async (body, call) => {
          expect(body.answers[0]?.selected).toEqual(["确认删除"]);
          const deleted = await call(`/api/classroom/codes/${codeId}`, {
            method: "DELETE",
          });
          expect(
            deleted.status,
            `删除回执 ${JSON.stringify(deleted.body)}`,
          ).toBe(200);
          return {
            text: "已删除这份代码",
            chunks: [
              askUserAnswered(body, questions),
              classroomChangedChunk("deleted", codeId),
            ],
          };
        },
      },
    );
    await openChatOnClassroom(page);
    await createCode(page, "第一份");
    await editorContent(page).fill("first = 1");
    await page.getByTestId("draft-save-button").click();
    await createCode(page, "目标份");
    await editorContent(page).fill("target = 2");
    await page.getByTestId("draft-save-button").click();

    await send(page, "帮我删除目标份");

    // AskUser 确认卡片留存对话流:题干写明代码名,未经确认不删除(BR-5)
    await expect(page.getByText("确认后我才会删除这份代码")).toBeVisible();
    await expect(page.getByText(questions[0]!.question)).toBeVisible();
    await expect(page.getByRole("option", { name: "目标份" })).toBeVisible();

    await page.getByLabel("确认删除").check();
    await page.getByRole("button", { name: "提交答案" }).click();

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

  test("AI 删除代码:选择取消后代码保留(S-5 取消分支)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    let questions = deleteConfirmQuestions("课堂代码", "", "保留份");
    await stubChatBackend(
      page,
      async (_userText, call) => {
        const codeId = await findCodeIdByName(call, "保留份");
        questions = deleteConfirmQuestions("课堂代码", codeId, "保留份");
        return {
          text: "确认后我才会删除这份代码",
          chunks: [askUserPending("call-1", "r-1", questions)],
        };
      },
      {
        onAskUser: async (body) => {
          expect(body.answers[0]?.selected).toEqual(["取消"]);
          return {
            text: "好的,已保留这份代码",
            chunks: [askUserAnswered(body, questions)],
          };
        },
      },
    );
    await openChatOnClassroom(page);
    await createCode(page, "保留份");

    await send(page, "帮我删除保留份");
    await expect(page.getByText(questions[0]!.question)).toBeVisible();

    await page.getByLabel("取消").check();
    await page.getByRole("button", { name: "提交答案" }).click();

    await expect(page.getByText("好的,已保留这份代码")).toBeVisible();
    await expect(page.getByRole("option", { name: "保留份" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    collector.expectClean();
  });
});

/**
 * 对话传文档旅程 e2e(S-1 附件气泡/S-6 读取失败提示/S-7 移除重附重发/
 * S-9 重登录历史附件):python 会话链路(LLM 与 agent-service)经 route
 * 拦截模拟——模拟端只做「python 本来会做的事」:以 UI message 流回放文本
 * 与附件失败状态事件帧;账号注册、登录与会话目标选择全走真依赖。
 * 会话模拟基座自 helpers/chat(多消费者共享),历史回放经 options.history。
 */
import { expect, test, type Page } from "@playwright/test";

import {
  E2E_PASSWORD,
  fillLoginForm,
  registerViaUI,
  uniqueUsername,
} from "./helpers/auth";
import { stubChatBackend } from "./helpers/chat";
import { attachIssueCollector } from "./helpers/console";

const WEEK_MONDAY = "2026-12-07";
const AGENT_NAME = "学习伙伴";

const MD_MARKDOWN = "## 第三章 复习要点\n二叉树的遍历有前序、中序与后序三种。";
const DOC_BINARY = Buffer.from("PK\x03\x04 fake docx payload for e2e");

/** 输入区已选附件 chip(气泡内附件为 span,非 listitem,天然区分)。 */
function pendingChip(page: Page, filename: string) {
  return page.getByRole("listitem").filter({ hasText: filename });
}

/** 附件读取失败提示块(alert 语义,按文件名收窄)。 */
function failedAlert(page: Page, filename: string) {
  return page.getByRole("alert").filter({ hasText: filename });
}

/** 注册、固定周深链直达日历页,选定学习伙伴进入线程;返回注册账号名
    供重登录用例复用。 */
async function openChatOnFixedWeek(
  page: Page,
  username: string = uniqueUsername(),
): Promise<string> {
  await registerViaUI(page, username, E2E_PASSWORD);
  await page.goto(`/calendar?week=${WEEK_MONDAY}`);
  await page.getByRole("option", { name: AGENT_NAME }).click();
  await expect(page.getByPlaceholder("输入消息")).toBeVisible();
  return username;
}

/** 隐藏文件输入装配多个缓冲文件(不触真实文件系统)。 */
async function attachFiles(
  page: Page,
  files: Array<{ name: string; mimeType: string; buffer: Buffer }>,
): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(files);
}

test.describe("对话传文档旅程", () => {
  test("附件随消息发送,用户气泡呈现附件名(S-1)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async (userText) => {
      expect(userText).toContain("帮我出题");
      return { text: "已收到文件,我来帮你出几道复习题", chunks: [] };
    });
    await openChatOnFixedWeek(page);

    await attachFiles(page, [
      {
        name: "notes.md",
        mimeType: "text/markdown",
        buffer: Buffer.from(MD_MARKDOWN),
      },
    ]);
    await expect(pendingChip(page, "notes.md")).toBeVisible();

    await page.getByPlaceholder("输入消息").fill("请根据这份文件帮我出题");
    await page.getByRole("button", { name: "发送" }).click();

    await expect(
      page.getByText("已收到文件,我来帮你出几道复习题"),
    ).toBeVisible();
    // 发送后输入区 chip 清空,附件名随用户气泡留存
    await expect(pendingChip(page, "notes.md")).toHaveCount(0);
    await expect(page.getByText("notes.md", { exact: true })).toBeVisible();
    collector.expectClean();
  });

  test("读取失败提示与移除重附重发:原失败块保留(S-6/S-7,BR-06)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async (userText) => {
      if (userText.includes("帮我出题")) {
        return {
          text: "已收到 notes.md,paper.doc 读不出来",
          chunks: [
            {
              type: "data-attachment-status",
              data: { failed: [{ filename: "paper.doc", index: 1 }] },
              transient: true,
            },
          ],
        };
      }
      return { text: "好,继续按可读文件出题", chunks: [] };
    });
    await openChatOnFixedWeek(page);

    await attachFiles(page, [
      {
        name: "notes.md",
        mimeType: "text/markdown",
        buffer: Buffer.from(MD_MARKDOWN),
      },
      { name: "paper.doc", mimeType: "application/msword", buffer: DOC_BINARY },
    ]);
    await page.getByPlaceholder("输入消息").fill("请根据这份文件帮我出题");
    await page.getByRole("button", { name: "发送" }).click();

    // S-6:失败块 alert 呈现文件名与失败文案,可读附件无失败块
    const alert = failedAlert(page, "paper.doc");
    await expect(alert).toBeVisible();
    await expect(
      alert.getByText("这个文件无法读取,移除后重新附上再发送"),
    ).toBeVisible();
    await expect(failedAlert(page, "notes.md")).toHaveCount(0);
    await expect(page.getByText("notes.md", { exact: true })).toBeVisible();

    // S-7:移除重试预填可读附件(失败附件不预填)
    await alert.getByRole("button", { name: "移除重试" }).click();
    await expect(pendingChip(page, "notes.md")).toBeVisible();
    await expect(pendingChip(page, "paper.doc")).toHaveCount(0);

    await attachFiles(page, [
      {
        name: "notes2.md",
        mimeType: "text/markdown",
        buffer: Buffer.from(MD_MARKDOWN),
      },
    ]);
    await expect(pendingChip(page, "notes2.md")).toBeVisible();
    await page.getByPlaceholder("输入消息").fill("换个文件再试一次");
    await page.getByRole("button", { name: "发送" }).click();

    await expect(page.getByText("好,继续按可读文件出题")).toBeVisible();
    // BR-06:原消息失败标记保留,不因重发消失
    await expect(failedAlert(page, "paper.doc")).toBeVisible();
    collector.expectClean();
  });

  test("重登录历史回放:附件气泡与失败态呈现(S-9)", async ({
    page,
    browser,
  }) => {
    const history = [
      {
        id: "m-1",
        role: "user",
        parts: [
          {
            type: "file",
            mediaType: "application/msword",
            filename: "paper.doc",
            status: "failed",
          },
          { type: "file", mediaType: "text/markdown", filename: "notes.md" },
          { type: "text", text: "请根据这份文件帮我出题" },
        ],
      },
      {
        id: "m-2",
        role: "assistant",
        parts: [{ type: "text", text: "已收到文件,题目稍后生成" }],
      },
    ];

    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async () => ({ text: "", chunks: [] }), {
      history,
    });
    const username = await openChatOnFixedWeek(page);
    await expect(page.getByText("已收到文件,题目稍后生成")).toBeVisible();
    await expect(failedAlert(page, "paper.doc")).toBeVisible();
    await expect(page.getByText("notes.md", { exact: true })).toBeVisible();
    collector.expectClean();

    // 同账号新浏览器上下文重登录,历史读域桩回放同一历史
    const context2 = await browser.newContext();
    const page2 = await context2.newPage();
    const collector2 = attachIssueCollector(page2);
    await stubChatBackend(page2, async () => ({ text: "", chunks: [] }), {
      history,
    });
    await page2.goto("/login");
    await fillLoginForm(page2, username);
    await page2.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page2).toHaveURL(/\/workbench$/);

    await page2.goto(`/calendar?week=${WEEK_MONDAY}`);
    await page2.getByRole("option", { name: AGENT_NAME }).click();
    await expect(page2.getByPlaceholder("输入消息")).toBeVisible();
    await expect(page2.getByText("已收到文件,题目稍后生成")).toBeVisible();
    await expect(failedAlert(page2, "paper.doc")).toBeVisible();
    await expect(page2.getByText("notes.md", { exact: true })).toBeVisible();
    collector2.expectClean();
    await context2.close();
  });
});

/**
 * AI 出题入库关键旅程 e2e(S-01/S-03/S-06):对话出题 → 题库页清单 →
 * 两段式清除,python 会话链路(LLM 与 agent-service)经 route 拦截模拟
 * ——模拟端只做「python 本来会做的事」:经统一接口真端点写题库,再以
 * UI message 流回放文本与 quiz CUSTOM 事件帧;题库读域与删除断言全走
 * 真依赖。会话模拟基座自 helpers/chat(多消费者共享);负空间直证:失败
 * 旅程不入库,题库保持空态。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { stubChatBackend } from "./helpers/chat";
import { attachIssueCollector } from "./helpers/console";

const AGENT_NAME = "学习伙伴";
const SUBJECT = "计算机网络";
const CHAPTER = "第三章";

const quizStartedChunk = {
  type: "data-quiz-started",
  data: { subject: SUBJECT, chapter: CHAPTER },
  transient: true,
};

const quizChangedChunk = {
  type: "data-quiz-changed",
  data: { subject: SUBJECT, chapter: CHAPTER, count: 2 },
  transient: true,
};

const quizFailedChunk = {
  type: "data-quiz-failed",
  data: { reason: "STORE_FAILED" },
  transient: true,
};

/** 两道入参合规的题目(选择题带完整选项且答案命中;简答带要点)。 */
function questionBatch() {
  return [
    {
      type: "choice",
      stem: "OSI 参考模型共分为几层?",
      options: ["四层", "五层", "六层", "七层"],
      answer: "七层",
      keyPoints: null,
    },
    {
      type: "short_answer",
      stem: "简述 TCP 三次握手的过程。",
      options: null,
      answer: "客户端发 SYN,服务端回 SYN+ACK,客户端再回 ACK。",
      keyPoints: ["SYN", "SYN+ACK", "ACK"],
    },
  ];
}

/** 注册后直达 /bank,选定学习伙伴进入线程。 */
async function openChatOnBank(page: Page): Promise<void> {
  await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
  await page.goto("/bank");
  await page.getByRole("option", { name: AGENT_NAME }).click();
  await expect(page.getByPlaceholder("输入消息")).toBeVisible();
}

async function send(page: Page, text: string): Promise<void> {
  await page.getByPlaceholder("输入消息").fill(text);
  await page.getByRole("button", { name: "发送" }).click();
}

test.describe("AI 出题入库旅程", () => {
  test("对话出题入库 → 题库页清单呈现,变更事件先行入库经真端点(S-01/S-03)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async (_userText, call) => {
      const created = await call("/api/bank/questions", {
        method: "POST",
        body: JSON.stringify({
          subject: SUBJECT,
          chapter: CHAPTER,
          questions: questionBatch(),
        }),
      });
      const payload = created.body as {
        ok: boolean;
        data: { insertedCount: number };
      };
      expect(created.status, `入库回执 ${JSON.stringify(payload)}`).toBe(200);
      expect(payload.ok).toBe(true);
      expect(payload.data.insertedCount).toBe(2);
      return {
        text: `已为「${SUBJECT}·${CHAPTER}」出好 2 道题,存入题库了`,
        chunks: [quizStartedChunk, quizChangedChunk],
      };
    });
    await openChatOnBank(page);

    await send(page, `帮我为${SUBJECT}${CHAPTER}出几道期末复习题`);
    await expect(
      page.getByText(`已为「${SUBJECT}·${CHAPTER}」出好 2 道题,存入题库了`),
    ).toBeVisible();
    // 出题提示随完成事件清除(quiz_changed 置空)
    await expect(page.getByTestId("chat-quiz-notice")).toHaveCount(0);

    await page.getByTestId("nav-bank").click();
    await expect(page.getByTestId("bank-page")).toBeVisible();
    // 侧树呈现科目与章节计数
    const tree = page.getByTestId("bank-nav-tree");
    await expect(tree.getByText(SUBJECT)).toBeVisible();
    await expect(tree.getByText(`${CHAPTER}(2)`)).toBeVisible();
    // 章节装载:点击章节节点 → 题目条目呈现题型与题干
    await page.getByTestId("bank-chapter-node").click();
    await expect(page.getByTestId("bank-question-item")).toHaveCount(2);
    await expect(page.getByText("OSI 参考模型共分为几层?")).toBeVisible();
    // 题型标记随题干锚定(追加序非确定性,首题不固定)
    const osiItem = page
      .getByTestId("bank-question-item")
      .filter({ hasText: "OSI 参考模型共分为几层?" });
    await expect(osiItem.getByTestId("bank-question-type")).toHaveText("选择");
    await collector.expectClean();
  });

  test("出题未完成 → 对话内失败提示,题库保持空态(S-06 负空间直证)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    // 模拟端失败旅程:不写题库,只回放失败事件帧
    await stubChatBackend(page, async () => ({
      text: "这次没能把题存进题库",
      chunks: [quizStartedChunk, quizFailedChunk],
    }));
    await openChatOnBank(page);

    await send(page, `帮我为${SUBJECT}${CHAPTER}出几道期末复习题`);
    await expect(page.getByTestId("chat-quiz-notice")).toHaveText(
      "出题未完成(STORE_FAILED),可以再试一次",
    );

    // 负空间:题库无残题——侧树空态文案在场
    await page.getByTestId("nav-bank").click();
    await expect(page.getByTestId("bank-page")).toBeVisible();
    await expect(
      page.getByText("题库还是空的,去和 AI 聊天让它出题吧"),
    ).toBeVisible();
    await collector.expectClean();
  });

  test("清除两段式:取消不动库,确认后题目消失且树计数更新(S-05)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await stubChatBackend(page, async (_userText, call) => {
      const created = await call("/api/bank/questions", {
        method: "POST",
        body: JSON.stringify({
          subject: SUBJECT,
          chapter: CHAPTER,
          questions: questionBatch(),
        }),
      });
      expect(created.status).toBe(200);
      return {
        text: "出好 2 道题",
        chunks: [quizChangedChunk],
      };
    });
    await openChatOnBank(page);

    await send(page, `帮我为${SUBJECT}${CHAPTER}出几道期末复习题`);
    await expect(page.getByText("出好 2 道题")).toBeVisible();

    await page.getByTestId("nav-bank").click();
    await page.getByTestId("bank-chapter-node").click();
    await expect(page.getByTestId("bank-question-item")).toHaveCount(2);

    // 取消分支:确认层呈现,取消后题目仍在
    await page.getByTestId("bank-question-delete").first().click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("确认清除这道题?")).toBeVisible();
    await dialog.getByRole("button", { name: "取消" }).click();
    await expect(page.getByTestId("bank-question-item")).toHaveCount(2);

    // 确认分支:题目消失,树计数 2 → 1
    await page.getByTestId("bank-question-delete").first().click();
    await page
      .getByRole("alertdialog")
      .getByTestId("bank-question-confirm-delete")
      .click();
    await expect(page.getByTestId("bank-question-item")).toHaveCount(1);
    await expect(page.getByText(`${CHAPTER}(1)`)).toBeVisible();
    await collector.expectClean();
  });
});

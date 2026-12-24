/**
 * 主观题(简答)批改关键旅程 e2e(F4,AXY-46):选章 → 简答作答 → 批改
 * 回执呈现(三值判定+逐点点评)→ 批改失败原样重试(BR-05)→ 空章空态
 * 指引。真依赖:生产构建产物、统一接口真端点造数(bank)与登录链路;
 * AI 批改链路经浏览器层 route 拦截模拟(chat 域先例同缝——e2e 环境不
 * 运行 python agent-service,批改落定写链的真依赖断言归接口轨
 * practice-grade.test.ts 真库直调,本 spec 只证 UI 旅程与 wire 契约)。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { attachIssueCollector } from "./helpers/console";

const SUBJECT = "计算机网络";
const CHAPTER = "第五章";

const GRADING_POINTS = [
  { answered: true, pointText: "要点A:七层结构", comment: "已答上,表述清晰。" },
  {
    answered: false,
    pointText: "要点B:自下而上排序",
    comment: "未答上,需补充排序说明。",
  },
];

/** 经统一接口真端点造客观题+简答题(要点承载批改输入契约);题干缀唯一
 *  造号片段,导航定位按题干锚定(批内顺序无关纪律)。 */
async function seedQuestions(page: Page, tag: string): Promise<void> {
  const response = await page.request.post("/api/bank/questions", {
    data: {
      subject: SUBJECT,
      chapter: CHAPTER,
      questions: [
        {
          type: "choice",
          stem: `OSI 参考模型共分为几层?(${tag})`,
          options: ["四层", "七层"],
          answer: "七层",
          keyPoints: null,
        },
        {
          type: "short_answer",
          stem: `简述 OSI 参考模型的分层结构。(${tag})`,
          options: null,
          answer: "共七层,自下而上为物理层到应用层。",
          keyPoints: ["要点A:七层结构", "要点B:自下而上排序"],
        },
      ],
    },
  });
  expect(response.status()).toBe(200);
}

/** 题库页选章 → 章节栏练习入口深链进入练习页并开始练习(与客观题旅程
 *  同路径);返回题目卡与双题导航(呈现顺序不依赖入库序,按题干定位)。 */
async function enterPracticeRound(page: Page, tag: string) {
  await page.goto("/bank");
  await page.getByTestId("bank-chapter-node").click();
  await page.getByTestId("bank-practice-entry").click();
  await expect(page).toHaveURL(new RegExp("/practice\\?"));
  await page
    .getByTestId("practice-round-entry")
    .getByRole("button", { name: "开始练习" })
    .click();
  const card = page.getByTestId("practice-question-card");
  await expect(card).toBeVisible();
  return {
    card,
    choiceNav: page.getByRole("button", {
      name: new RegExp(`OSI 参考模型共分为几层.*${tag}`),
    }),
    shortAnswerNav: page.getByRole("button", {
      name: new RegExp(`简述 OSI 参考模型的分层结构.*${tag}`),
    }),
  };
}

/** 批改端点 wire 契约回放:POST /api/practice/grade 请求携范围+题目引用
 *  +作答(practiceGradeInputSchema),回执 echo questionId(回执形对齐
 *  practiceGradeResultSchema:三值判定+逐点点评+轮状态)。 */
async function stubGradingReceipt(page: Page, result: string): Promise<void> {
  await page.route("**/api/practice/grade", async (route) => {
    expect(route.request().method()).toBe("POST");
    const body = route.request().postDataJSON() as {
      subject: string;
      chapter: string;
      questionId: string;
      answer: string;
    };
    expect(body.subject).toBe(SUBJECT);
    expect(body.chapter).toBe(CHAPTER);
    expect(body.answer.length).toBeGreaterThan(0);
    await route.fulfill({
      status: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ok: true,
        data: {
          questionId: body.questionId,
          result,
          points: GRADING_POINTS,
          status: "in_progress",
        },
      }),
    });
  });
}

test.describe("主观题批改旅程", () => {
  test("简答作答 → 批改回执逐点点评呈现(F4)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    const tag = uniqueUsername().slice(-8);
    await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
    await seedQuestions(page, tag);
    await stubGradingReceipt(page, "partial");

    // 导航定位简答题 → 作答 → 提交批改 → 回执:partial 徽标 + 逐点点评
    // (要点A 答上/要点B 未答上);判定词由前端按三值渲染
    const { shortAnswerNav } = await enterPracticeRound(page, tag);
    await shortAnswerNav.click();
    await page.getByTestId("practice-answer-textarea").fill("OSI 共七层。");
    await page.getByTestId("practice-grade-submit").click();
    const feedback = page.getByTestId("practice-grading-feedback");
    await expect(feedback).toContainText("回答未答全");
    const points = page.getByTestId("practice-grading-point");
    await expect(points).toHaveCount(2);
    await expect(points.first()).toContainText("要点A:七层结构");
    await expect(points.nth(1)).toContainText("要点B:自下而上排序");

    await collector.expectClean();
  });

  test("批改失败 → 原样重试后回执呈现(F4/BR-05)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    const tag = uniqueUsername().slice(-8);
    await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
    await seedQuestions(page, tag);

    // 首试 503(AI_GRADING_FAILED),复试回执——用例层豁免:有意模拟的
    // 失败分支,UI 由重试态承接(BR-05)
    let failed = false;
    await page.route("**/api/practice/grade", async (route) => {
      const body = route.request().postDataJSON() as { questionId: string };
      if (!failed) {
        failed = true;
        await route.fulfill({
          status: 503,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ok: false, error: "AI_GRADING_FAILED" }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ok: true,
          data: {
            questionId: body.questionId,
            result: "correct",
            points: GRADING_POINTS,
            status: "in_progress",
          },
        }),
      });
    });

    const { shortAnswerNav } = await enterPracticeRound(page, tag);
    await shortAnswerNav.click();
    const textarea = page.getByTestId("practice-answer-textarea");
    await textarea.fill(`OSI 共七层。(${tag})`);
    await page.getByTestId("practice-grade-submit").click();

    // 失败落态:批改暂不可用提示 + 重试入口,作答保留不落定(BR-05)
    const retryFeedback = page.getByTestId("practice-judgment-feedback");
    await expect(retryFeedback).toContainText(
      "批改暂不可用,已保留作答,可稍后重试",
    );
    await expect(textarea).toHaveValue(`OSI 共七层。(${tag})`);

    // 原样重试(不清作答)→ 批改回执呈现
    await page.getByTestId("practice-retry-button").click();
    const feedback = page.getByTestId("practice-grading-feedback");
    await expect(feedback).toContainText("回答正确");
    await expect(page.getByTestId("practice-grading-point")).toHaveCount(2);

    await collector.expectClean([
      {
        source: /\/api\/practice\/grade/,
        status: 503,
        reason:
          "批改失败重试旅程有意模拟 503,UI 由「批改暂不可用,已保留作答,可稍后重试」落态承接(BR-05)",
      },
    ]);
  });

  test("空章进入练习 → 空态指引出题(F4)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);

    await page.goto(
      `/practice?subject=${encodeURIComponent(SUBJECT)}&chapter=${encodeURIComponent("第八章")}`,
    );
    await expect(page.getByText("本章还没有题目,先让 AI 出题")).toBeVisible();

    await collector.expectClean();
  });
});

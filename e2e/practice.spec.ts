/**
 * 客观题练习关键旅程 e2e(E-1/A-3):题库章选入 → 开始练习 → 逐题作答
 * 判定落定 → 完成态 → 再刷一轮重置。全链真依赖(统一接口真端点造数与
 * 写进度,判定为确定性比对零 AI),负空间断言随 collector 收尾。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { attachIssueCollector } from "./helpers/console";

const SUBJECT = "计算机网络";
const CHAPTER = "第三章";

/** 经统一接口真端点造两道客观题(选择题+判断题,判定靶子)。 */
async function seedQuestions(page: Page): Promise<void> {
  const response = await page.request.post("/api/bank/questions", {
    data: {
      subject: SUBJECT,
      chapter: CHAPTER,
      questions: [
        {
          type: "choice",
          stem: "OSI 参考模型共分为几层?",
          options: ["四层", "七层"],
          answer: "七层",
          keyPoints: null,
        },
        {
          type: "true_false",
          stem: "UDP 是面向连接的传输层协议。",
          options: null,
          answer: "对",
          keyPoints: null,
        },
      ],
    },
  });
  expect(response.status()).toBe(200);
}

test.describe("客观题练习旅程", () => {
  test("题库选章 → 开始练习 → 两题判定落定 → 完成态 → 再刷一轮(E-1/A-3)", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
    await seedQuestions(page);

    // 题库页选章 → 章节栏练习入口透传 scope 深链进入练习页
    await page.goto("/bank");
    await page.getByTestId("bank-chapter-node").click();
    const entry = page.getByTestId("bank-practice-entry");
    await expect(entry).toBeVisible();
    await entry.click();
    await expect(page).toHaveURL(new RegExp("/practice\\?"));

    // 未开始态:开始练习入口 → 题目卡与双题导航呈现(呈现顺序不依赖
    // 入库序:批内 createdAt 同值,uuid 兜底序随机,旅程按题干定位)
    await page
      .getByTestId("practice-round-entry")
      .getByRole("button", { name: "开始练习" })
      .click();
    const card = page.getByTestId("practice-question-card");
    const choiceNav = page.getByRole("button", {
      name: /OSI 参考模型共分为几层/,
    });
    const trueFalseNav = page.getByRole("button", {
      name: /UDP 是面向连接的传输层协议/,
    });
    await expect(card).toBeVisible();
    await expect(choiceNav).toBeVisible();
    await expect(trueFalseNav).toBeVisible();

    // 导航定位选择题 → 点选正确答案 → 提交 → 本地即时判定与服务端
    // 复核一致(回答正确)
    await choiceNav.click();
    await expect(card.getByText(/第 \d\/2 题/)).toBeVisible();
    await page.getByRole("radio", { name: "七层" }).click();
    await page.getByRole("button", { name: "提交作答" }).click();
    const feedback = page.getByTestId("practice-judgment-feedback");
    await expect(feedback).toContainText("回答正确");
    await expect(feedback).toContainText("正确答案:七层");

    // 导航跳判断题 → 点「对」提交 → 全部判定完成转完成态
    await trueFalseNav.click();
    await page.getByRole("button", { name: "对", exact: true }).click();
    await page.getByRole("button", { name: "提交作答" }).click();
    await expect(page.getByTestId("practice-completed")).toBeVisible();
    await expect(page.getByText("本轮已完成")).toBeVisible();

    // 再刷一轮:重置新一轮,题目重新可答(BR-08,上轮不带入)
    await page.getByRole("button", { name: "再刷一轮" }).click();
    await expect(card).toBeVisible();
    await choiceNav.click();
    await expect(page.getByRole("radio", { name: "七层" })).toBeEnabled();

    await collector.expectClean();
  });
});

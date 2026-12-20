/**
 * 工作台可定制卡片 e2e(AXY-55):新账户默认三卡与空态入口、卡片移除/
 * 添加/上移与刷新持久化。每例独立账户造号,并行安全;进入路径经 UI
 * 注册落工作台(helpers/auth);收尾负断言三来源(helpers/console)。
 */
import { expect, test, type Page } from "@playwright/test";

import { registerViaUI, uniqueUsername } from "./helpers/auth";
import { attachIssueCollector } from "./helpers/console";

const CARD_TESTID_PREFIX = "workbench-card-";

/** 定位某张卡片的操作按钮。 */
function cardAction(page: Page, cardType: string, name: string) {
  return page
    .getByTestId(`${CARD_TESTID_PREFIX}${cardType}`)
    .getByRole("button", { name });
}

/** 点击触发保存的动作并等待 PUT /api/workbench/layout 成功响应。 */
async function clickAndAwaitLayoutSave(
  page: Page,
  clickAction: () => Promise<void>,
): Promise<void> {
  const [response] = await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().includes("/api/workbench/layout") &&
        res.request().method() === "PUT",
    ),
    clickAction(),
  ]);
  expect(response.ok()).toBe(true);
}

test.describe("AXY-55 工作台可定制卡片", () => {
  test("新账户进入工作台:默认三卡按序呈现,各卡空态与对应入口在场", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    const username = uniqueUsername();
    await registerViaUI(page, username);

    const cards = page.getByTestId(/^workbench-card-/);
    await expect(cards).toHaveCount(3);
    await expect(cards.nth(0)).toHaveAttribute(
      "data-testid",
      "workbench-card-today_schedule",
    );
    await expect(cards.nth(1)).toHaveAttribute(
      "data-testid",
      "workbench-card-recent_classroom",
    );
    await expect(cards.nth(2)).toHaveAttribute(
      "data-testid",
      "workbench-card-recommended_practice",
    );

    await expect(page.getByText("今天还没有安排")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "前往日程安排" }),
    ).toHaveAttribute("href", "/calendar");
    await expect(page.getByText("还没有课堂代码")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "前往我的课堂" }),
    ).toHaveAttribute("href", "/classroom");
    await expect(page.getByText("题库还没有题目")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "前往题库生成题目" }),
    ).toHaveAttribute("href", "/bank");
    guard.expectClean();
  });

  test("卡片移除至空态、添加与上移即时生效,刷新后摆放保留", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    const username = uniqueUsername();
    await registerViaUI(page, username);

    await clickAndAwaitLayoutSave(page, async () => {
      await cardAction(page, "today_schedule", "移除").click();
    });
    await expect(page.getByTestId(/^workbench-card-/)).toHaveCount(2);

    await clickAndAwaitLayoutSave(page, async () => {
      await cardAction(page, "recent_classroom", "移除").click();
    });
    await clickAndAwaitLayoutSave(page, async () => {
      await cardAction(page, "recommended_practice", "移除").click();
    });
    await expect(page.getByTestId(/^workbench-card-/)).toHaveCount(0);
    await expect(
      page.getByText("工作台还没有卡片,点「添加卡片」挑一张开始吧"),
    ).toBeVisible();
    await expect(page.getByTestId("add-card-open")).toBeVisible();

    await page.getByTestId("add-card-open").click();
    await expect(page.getByText("选择要添加到工作台的卡片")).toBeVisible();
    await clickAndAwaitLayoutSave(page, async () => {
      await page.getByTestId("add-card-recommended_practice").click();
    });
    await expect(page.getByTestId(/^workbench-card-/)).toHaveCount(1);

    await page.getByTestId("add-card-open").click();
    await clickAndAwaitLayoutSave(page, async () => {
      await page.getByTestId("add-card-today_schedule").click();
    });
    const cardsAfterAdd = page.getByTestId(/^workbench-card-/);
    await expect(cardsAfterAdd).toHaveCount(2);
    await expect(cardsAfterAdd.nth(0)).toHaveAttribute(
      "data-testid",
      "workbench-card-recommended_practice",
    );
    await expect(cardsAfterAdd.nth(1)).toHaveAttribute(
      "data-testid",
      "workbench-card-today_schedule",
    );

    await clickAndAwaitLayoutSave(page, async () => {
      await cardAction(page, "today_schedule", "上移").click();
    });
    await expect(cardsAfterAdd.nth(0)).toHaveAttribute(
      "data-testid",
      "workbench-card-today_schedule",
    );
    await expect(cardsAfterAdd.nth(1)).toHaveAttribute(
      "data-testid",
      "workbench-card-recommended_practice",
    );

    await page.reload();
    const cardsAfterReload = page.getByTestId(/^workbench-card-/);
    await expect(cardsAfterReload).toHaveCount(2);
    await expect(cardsAfterReload.nth(0)).toHaveAttribute(
      "data-testid",
      "workbench-card-today_schedule",
    );
    await expect(cardsAfterReload.nth(1)).toHaveAttribute(
      "data-testid",
      "workbench-card-recommended_practice",
    );
    guard.expectClean();
  });
});

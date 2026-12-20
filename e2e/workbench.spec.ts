/**
 * 工作台可定制卡片 e2e(AXY-55):新账户默认三卡与空态入口、卡片移除/
 * 添加/上移与刷新持久化;课堂代码卡片 e2e(AXY-56):添加/上移/移除、
 * 只读代码展示、去课堂运行定位与课堂切换后回工作台更新、失败重试。
 * 每例独立账户造号,并行安全;进入路径经 UI 注册落工作台(helpers/auth)
 * 或直达我的课堂(helpers/classroom);收尾负断言三来源(helpers/console)。
 */
import { expect, test, type Page } from "@playwright/test";

import { registerViaUI, uniqueUsername } from "./helpers/auth";
import {
  createCode,
  editorContent,
  isCodePut,
  registerAndOpenClassroom,
} from "./helpers/classroom";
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

/** 经添加卡片弹窗添加指定卡片并等待布局保存成功。 */
async function addCard(page: Page, cardType: string): Promise<void> {
  await page.getByTestId("add-card-open").click();
  await expect(page.getByText("选择要添加到工作台的卡片")).toBeVisible();
  await clickAndAwaitLayoutSave(page, async () => {
    await page.getByTestId(`add-card-${cardType}`).click();
  });
}

test.describe("AXY-56 工作台课堂代码卡片", () => {
  test("添加课堂代码卡片:空态入口在场,可上移持久化并可移除", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerViaUI(page, uniqueUsername());

    await addCard(page, "classroom_code");
    const card = page.getByTestId("workbench-card-classroom_code");
    await expect(card).toBeVisible();
    await expect(card.getByText("还没有课堂代码")).toBeVisible();
    await expect(
      card.getByRole("link", { name: "前往我的课堂" }),
    ).toHaveAttribute("href", "/classroom");

    await clickAndAwaitLayoutSave(page, async () => {
      await cardAction(page, "classroom_code", "上移").click();
    });
    const cards = page.getByTestId(/^workbench-card-/);
    await expect(cards).toHaveCount(4);
    await expect(cards.nth(2)).toHaveAttribute(
      "data-testid",
      "workbench-card-classroom_code",
    );

    await page.reload();
    await expect(page.getByTestId(/^workbench-card-/).nth(2)).toHaveAttribute(
      "data-testid",
      "workbench-card-classroom_code",
    );

    await clickAndAwaitLayoutSave(page, async () => {
      await cardAction(page, "classroom_code", "移除").click();
    });
    await expect(page.getByTestId("workbench-card-classroom_code")).toHaveCount(
      0,
    );
    guard.expectClean();
  });

  test("课堂代码卡片显示上次打开代码只读视图,去课堂运行定位同一份,课堂切换后回工作台更新", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);

    await createCode(page, "链表反转");
    await editorContent(page).fill("console.log(1)\nconsole.log(2)");
    const languageSaved = page.waitForResponse(
      (res) =>
        isCodePut(res.url()) && res.request().method() === "PUT" && res.ok(),
    );
    await page.getByTestId("language-option-javascript").click();
    await languageSaved;
    await expect(page.getByTestId("draft-save-button")).toBeEnabled();

    await createCode(page, "排序练习");
    await editorContent(page).fill("print(1)");
    const secondSaved = page.waitForResponse(
      (res) =>
        isCodePut(res.url()) && res.request().method() === "PUT" && res.ok(),
    );
    await page.getByTestId("draft-save-button").click();
    await secondSaved;
    await expect(page.getByTestId("draft-save-button")).toBeEnabled();

    await page.getByRole("option", { name: "链表反转" }).click();
    await expect(editorContent(page)).toContainText("console.log(1)");

    await page.goto("/workbench");
    await expect(page).toHaveURL(/\/workbench$/);
    await addCard(page, "classroom_code");

    const card = page.getByTestId("workbench-card-classroom_code");
    await expect(card.getByText("链表反转")).toBeVisible();
    await expect(card.getByText("JavaScript")).toBeVisible();
    const viewerContent = card
      .getByTestId("code-viewer")
      .locator(".cm-content");
    await expect(viewerContent).toContainText("console.log(1)");
    await expect(viewerContent).not.toHaveAttribute("contenteditable", "true");
    await expect(card.locator(".cm-lineNumbers")).toBeVisible();
    await expect(card.getByRole("button", { name: "保存" })).toHaveCount(0);

    const runLink = card.getByRole("link", { name: "去课堂运行" });
    await expect(runLink).toHaveAttribute("href", /^\/classroom\?codeId=/);
    await runLink.click();
    await expect(page).toHaveURL(/\/classroom\?codeId=/);
    await expect(
      page.getByRole("option", { name: "链表反转" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(editorContent(page)).toContainText("console.log(1)");

    await page.getByRole("option", { name: "排序练习" }).click();
    await expect(editorContent(page)).toContainText("print(1)");

    await page.goto("/workbench");
    await expect(card.getByText("排序练习")).toBeVisible();
    await expect(card.getByText("Python")).toBeVisible();
    await expect(
      card.getByTestId("code-viewer").locator(".cm-content"),
    ).toContainText("print(1)");
    guard.expectClean();
  });

  test("课堂代码卡片读取失败:卡片内失败提示与重试,重试成功后呈现代码", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCode(page, "失败重试份");
    await editorContent(page).fill("print('retry')");
    const savePut = page.waitForResponse(
      (res) =>
        isCodePut(res.url()) && res.request().method() === "PUT" && res.ok(),
    );
    await page.getByTestId("draft-save-button").click();
    await savePut;
    await expect(page.getByTestId("draft-save-button")).toBeEnabled();

    await page.goto("/workbench");
    let failOnce = true;
    await page.route("**/api/classroom/codes/*", async (route) => {
      if (failOnce) {
        failOnce = false;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ ok: false, error: "LOAD_FAILED" }),
        });
        return;
      }
      await route.continue();
    });

    await addCard(page, "classroom_code");
    const card = page.getByTestId("workbench-card-classroom_code");
    await expect(card.getByText("读取失败,请重试")).toBeVisible();
    await card.getByRole("button", { name: "重试" }).click();
    await expect(card.getByText("失败重试份")).toBeVisible();
    await expect(
      card.getByTestId("code-viewer").locator(".cm-content"),
    ).toContainText("print('retry')");
    guard.expectClean([
      {
        source: /\/api\/classroom\/codes\//,
        status: 500,
        reason: "用例层路由拦截有意注入按份读取 500,由卡片失败态与重试承接",
      },
    ]);
  });
});

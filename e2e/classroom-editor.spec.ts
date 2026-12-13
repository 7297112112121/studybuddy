/**
 * 我的课堂编辑器 e2e(AXY-36):单一草稿旅程——空态引导、静默保存与
 * 手动保存、语言记忆、换设备恢复、应用内离开 flush(无提示框形态)、
 * 未登录守卫。造号唯一实现经 helpers/auth(每例独立账户,并行安全);
 * 进入路径取最短直达(e2e 纪律)。CodeMirror 内部 DOM 无产品语义锚,
 * 取 .cm-content 库渲染契约定位(降级根因:编辑区内容由库节点承载)。
 */
import { expect, test, type Page } from "@playwright/test";

import {
  E2E_PASSWORD,
  fillLoginForm,
  registerViaUI,
  signOut,
  uniqueUsername,
} from "./helpers/auth";

/** 编辑区内容(CodeMirror 内容节点,库渲染契约锚)。 */
function editorContent(page: Page) {
  return page.getByTestId("draft-editor").locator(".cm-content");
}

/** 注册并直达我的课堂(账户名显式传入,供换设备例同号登录复用)。 */
async function registerAndOpenClassroom(
  page: Page,
  username: string = uniqueUsername(),
): Promise<void> {
  await registerViaUI(page, username, E2E_PASSWORD);
  await page.goto("/classroom");
  await expect(page).toHaveURL(/\/classroom$/);
  await expect(page.getByTestId("draft-editor")).toBeVisible();
}

test.describe("AXY-36 我的课堂编辑器", () => {
  test("未登录直达 /classroom → 重定向 /login,响应不含编辑器内容", async ({
    page,
  }) => {
    await page.goto("/classroom");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId("draft-editor")).toHaveCount(0);
  });

  test("导航段位入口 → 空态引导在场且无点击门槛(无按钮)", async ({ page }) => {
    await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
    await page.getByTestId("nav-classroom").click();
    await expect(page).toHaveURL(/\/classroom$/);
    await expect(page.getByTestId("draft-empty-hint")).toBeVisible();
    expect(await page.getByRole("button").count()).toBeGreaterThan(0); // 工具条保存按钮在场
    // 空态引导本身不是点击门槛:引导层内无按钮(pointer-events-none 形态)
    expect(
      await page.getByTestId("draft-empty-hint").getByRole("button").count(),
    ).toBe(0);
  });

  test("书写并手动保存 → 成功无提示(无 alert/status),刷新后内容仍在", async ({
    page,
  }) => {
    await registerAndOpenClassroom(page);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => dialogs.push(dialog.message()));

    await editorContent(page).fill('print("hello")');
    await page.getByTestId("draft-save-button").click();
    // 成功静默:无弹窗、无错误标记(负空间直证)
    expect(dialogs).toHaveLength(0);
    await expect(page.getByTestId("draft-error-marker")).toHaveCount(0);

    await page.reload();
    await expect(editorContent(page)).toContainText('print("hello")');
  });

  test("切换语言即时保存 → 刷新后选中态保持(语言记忆)", async ({ page }) => {
    await registerAndOpenClassroom(page);

    await editorContent(page).fill("System.out.println(1);");
    // 监听先于动作:切语言即存,PUT 在 click await 期间即发出,后置监听会漏接
    const putPromise = page.waitForRequest(
      (req) =>
        req.url().includes("/api/classroom/draft") && req.method() === "PUT",
    );
    await page.getByTestId("language-option-java").click();
    await putPromise;

    await page.reload();
    await expect(page.getByTestId("draft-editor")).toBeVisible();
    expect(page.getByTestId("language-option-java")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(editorContent(page)).toContainText("System.out.println(1);");
  });

  test("输入后防抖到点自动保存(事件等待,无手动点击)", async ({ page }) => {
    await registerAndOpenClassroom(page);

    await editorContent(page).fill("x = 1");
    // 防抖 1.5s 到点触发 PUT:事件等待(非 waitForTimeout),超时即红
    await page.waitForRequest(
      (req) =>
        req.url().includes("/api/classroom/draft") && req.method() === "PUT",
    );
  });

  test("换设备恢复:退出后新 context 登录,内容与语言一致(AC-1/AC-4)", async ({
    page,
    browser,
  }) => {
    const username = uniqueUsername();
    await registerAndOpenClassroom(page, username);
    await editorContent(page).fill("# my draft");
    await page.getByTestId("draft-save-button").click();
    await expect(page.getByTestId("draft-error-marker")).toHaveCount(0);

    await signOut(page);
    const device2 = await browser.newContext();
    const page2 = await device2.newPage();
    await page2.goto("/login");
    await fillLoginForm(page2, username, E2E_PASSWORD);
    await page2.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page2).toHaveURL(/\/workbench$/);

    await page2.goto("/classroom");
    await expect(page2.getByTestId("draft-editor")).toBeVisible();
    await expect(page2.getByTestId("draft-empty-hint")).toHaveCount(0);
    await expect(editorContent(page2)).toContainText("# my draft");
    await device2.close();
  });

  test("有未保存修改时应用内导航 → 无提示框,先完成保存再离开(AC-5)", async ({
    page,
  }) => {
    await registerAndOpenClassroom(page);
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => dialogs.push(dialog.message()));

    await editorContent(page).fill("flush-me");
    await page.getByTestId("nav-workbench").click();
    await expect(page).toHaveURL(/\/workbench$/);
    expect(dialogs).toHaveLength(0);

    await page.goto("/classroom");
    await expect(editorContent(page)).toContainText("flush-me");
  });

  test("无修改时应用内导航 → 直接跳转,无额外保存请求(AC-5 负例)", async ({
    page,
  }) => {
    await registerAndOpenClassroom(page);
    let putCount = 0;
    page.on("request", (req) => {
      if (
        req.url().includes("/api/classroom/draft") &&
        req.method() === "PUT"
      ) {
        putCount += 1;
      }
    });

    await page.getByTestId("nav-workbench").click();
    await expect(page).toHaveURL(/\/workbench$/);
    expect(putCount).toBe(0);
  });
});

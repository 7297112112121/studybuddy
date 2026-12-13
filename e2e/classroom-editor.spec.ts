/**
 * 我的课堂编辑器 e2e(AXY-37 多份代码):多份创建与命名门(必填/超长/
 * 重名 inline)、选中切换与上次打开指针(刷新与换设备)、静默保存与手动
 * 保存、语言记忆、应用内离开 flush、未登录守卫。每例独立账户造号,并行
 * 安全;进入路径取最短直达;收尾负断言三来源(守卫唯一实现经 helpers/
 * console)。CodeMirror 内部 DOM 无产品语义锚,取 .cm-content 库渲染契约
 * 定位(降级根因:编辑区内容由库节点承载)。
 */
import { expect, test, type Page } from "@playwright/test";

import {
  E2E_PASSWORD,
  fillLoginForm,
  registerViaUI,
  signOut,
  uniqueUsername,
} from "./helpers/auth";
import { attachIssueCollector } from "./helpers/console";

/** 编辑区内容(CodeMirror 内容节点,库渲染契约锚)。 */
function editorContent(page: Page) {
  return page.getByTestId("draft-editor").locator(".cm-content");
}

/** 保存/切语言目标端点:排除 last-opened 指针端点(同为 PUT)。 */
function isCodePut(url: string): boolean {
  return /\/api\/classroom\/codes\/(?!last-opened)/.test(url);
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

/** 经对话框新建一份代码并断言列表选中与空态退场。 */
async function createCode(page: Page, name: string): Promise<void> {
  await page.getByTestId("create-code-open").click();
  await expect(page.getByTestId("create-code-dialog")).toBeVisible();
  await page.getByTestId("create-code-name-input").fill(name);
  await page.getByTestId("create-code-confirm").click();
  await expect(page.getByTestId("create-code-dialog")).toBeHidden();

  const option = page.getByRole("option", { name });
  await expect(option).toBeVisible();
  await expect(option).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("draft-empty-hint")).toHaveCount(0);
}

test.describe("AXY-37 我的课堂多份代码", () => {
  test("未登录直达 /classroom → 重定向 /login,响应不含编辑器内容", async ({
    page,
  }) => {
    await page.goto("/classroom");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId("draft-editor")).toHaveCount(0);
  });

  test("新账户进入 → 空态引导在场,列表无条目,新建入口在场", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);

    await expect(page.getByTestId("draft-empty-hint")).toBeVisible();
    // 空列表容器零高度不满足可见判定,以在计数直证在场(空态呈现归组合层)
    await expect(page.getByTestId("code-list")).toHaveCount(1);
    await expect(page.getByTestId("code-list").getByRole("option")).toHaveCount(
      0,
    );
    await expect(page.getByTestId("create-code-open")).toBeVisible();
    guard.expectClean();
  });

  test("新建代码 → 列表出现该份且选中,名称去首尾空白入库", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);

    await createCode(page, "  排序练习  ");

    await expect(
      page.getByRole("option", { name: "排序练习" }),
    ).toBeVisible();
    guard.expectClean();
  });

  test("命名门:空名与超 50 字符不发新建请求,inline 呈现错误", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);

    let postCount = 0;
    page.on("request", (req) => {
      if (req.url().includes("/api/classroom/codes") && req.method() === "POST") {
        postCount += 1;
      }
    });

    await page.getByTestId("create-code-open").click();
    await expect(page.getByTestId("create-code-dialog")).toBeVisible();

    await page.getByTestId("create-code-name-input").fill("   ");
    await page.getByTestId("create-code-confirm").click();
    await expect(page.getByTestId("create-code-name-error")).toHaveText(
      "名称不能为空",
    );

    await page
      .getByTestId("create-code-name-input")
      .fill("a".repeat(51));
    await page.getByTestId("create-code-confirm").click();
    await expect(page.getByTestId("create-code-name-error")).toHaveText(
      "名称不能超过 50 个字符",
    );

    await expect(page.getByTestId("create-code-dialog")).toBeVisible();
    expect(postCount).toBe(0);
    guard.expectClean();
  });

  test("重名新建 → inline 呈现已存在同名,对话框保留", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);

    await createCode(page, "第一份");

    await page.getByTestId("create-code-open").click();
    await page.getByTestId("create-code-name-input").fill("第一份");
    await page.getByTestId("create-code-confirm").click();
    await expect(page.getByTestId("create-code-name-error")).toHaveText(
      "已存在同名代码",
    );
    await expect(page.getByTestId("create-code-dialog")).toBeVisible();

    // 用例层豁免:重名负例有意触发 409(network 与 console 镜像同源),
    // UI 以 inline 错误承接
    guard.expectClean([
      {
        source: /\/api\/classroom\/codes/,
        status: 409,
        reason: "重名负例有意触发域码冲突,inline 错误承接为预期分支",
      },
    ]);
  });

  test("书写并手动保存 → 成功无提示(无 alert/status),刷新后内容仍在", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCode(page, "手存份");
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => dialogs.push(dialog.message()));

    await editorContent(page).fill('print("hello")');
    const putPromise = page.waitForRequest(
      (req) => isCodePut(req.url()) && req.method() === "PUT",
    );
    await page.getByTestId("draft-save-button").click();
    await putPromise;
    // 成功静默:无弹窗、无错误标记(负空间直证)
    expect(dialogs).toHaveLength(0);
    await expect(page.getByTestId("draft-error-marker")).toHaveCount(0);

    await page.reload();
    await expect(editorContent(page)).toContainText('print("hello")');
    guard.expectClean();
  });

  test("切换语言即时保存 → 刷新后选中态保持(语言记忆)", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCode(page, "语言份");

    await editorContent(page).fill("System.out.println(1);");
    // 监听先于动作:切语言即存,PUT 在 click await 期间即发出,后置监听会漏接
    const putPromise = page.waitForRequest(
      (req) => isCodePut(req.url()) && req.method() === "PUT",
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
    guard.expectClean();
  });

  test("两份代码点选切换 → 编辑区载对应份;刷新后默认打开上次打开那份", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);

    await createCode(page, "第一份");
    await editorContent(page).fill("first = 1");
    const firstPut = page.waitForRequest(
      (req) => isCodePut(req.url()) && req.method() === "PUT",
    );
    await page.getByTestId("draft-save-button").click();
    await firstPut;

    await createCode(page, "第二份");
    await editorContent(page).fill("second = 2");
    const secondPut = page.waitForRequest(
      (req) => isCodePut(req.url()) && req.method() === "PUT",
    );
    await page.getByTestId("draft-save-button").click();
    await secondPut;

    // 切回第一份再切到第二份:最后打开=第二份
    await page.getByRole("option", { name: "第一份" }).click();
    await expect(editorContent(page)).toContainText("first = 1");
    await page.getByRole("option", { name: "第二份" }).click();
    await expect(editorContent(page)).toContainText("second = 2");

    await page.reload();
    await expect(page.getByTestId("draft-editor")).toBeVisible();
    await expect(page.getByRole("option", { name: "第二份" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(editorContent(page)).toContainText("second = 2");
    guard.expectClean();
  });

  test("换设备恢复:退出后新 context 登录,默认打开上次那份且内容一致", async ({
    page,
    browser,
  }) => {
    const guard = attachIssueCollector(page);
    const username = uniqueUsername();
    await registerAndOpenClassroom(page, username);

    await createCode(page, "第一份");
    await editorContent(page).fill("first = 1");
    const firstPut = page.waitForRequest(
      (req) => isCodePut(req.url()) && req.method() === "PUT",
    );
    await page.getByTestId("draft-save-button").click();
    await firstPut;

    await createCode(page, "第二份");
    await editorContent(page).fill("# second draft");
    const secondPut = page.waitForRequest(
      (req) => isCodePut(req.url()) && req.method() === "PUT",
    );
    await page.getByTestId("draft-save-button").click();
    await secondPut;

    await signOut(page);
    const device2 = await browser.newContext();
    const page2 = await device2.newPage();
    const guard2 = attachIssueCollector(page2);
    await page2.goto("/login");
    await fillLoginForm(page2, username, E2E_PASSWORD);
    await page2.getByRole("button", { name: "登录", exact: true }).click();
    await expect(page2).toHaveURL(/\/workbench$/);

    await page2.goto("/classroom");
    await expect(page2.getByTestId("draft-editor")).toBeVisible();
    await expect(page2.getByTestId("draft-empty-hint")).toHaveCount(0);
    await expect(
      page2.getByRole("option", { name: "第二份" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(editorContent(page2)).toContainText("# second draft");
    guard.expectClean();
    guard2.expectClean();
    await device2.close();
  });

  test("有未保存修改时应用内导航 → 无提示框,先完成保存再离开", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCode(page, "离开份");
    const dialogs: string[] = [];
    page.on("dialog", (dialog) => dialogs.push(dialog.message()));

    await editorContent(page).fill("flush-me");
    await page.getByTestId("nav-workbench").click();
    await expect(page).toHaveURL(/\/workbench$/);
    expect(dialogs).toHaveLength(0);

    await page.goto("/classroom");
    await expect(page.getByRole("option", { name: "离开份" })).toBeVisible();
    await expect(editorContent(page)).toContainText("flush-me");
    guard.expectClean();
  });

  test("无修改时应用内导航 → 直接跳转,无额外保存请求", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCode(page, "直通份");

    let putCount = 0;
    page.on("request", (req) => {
      if (isCodePut(req.url()) && req.method() === "PUT") {
        putCount += 1;
      }
    });

    await page.getByTestId("nav-workbench").click();
    await expect(page).toHaveURL(/\/workbench$/);
    expect(putCount).toBe(0);
    guard.expectClean();
  });
});

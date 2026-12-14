/**
 * 我的课堂交互基座(纪律「共享基座与用例形态」):注册直达、新建建条、
 * 编辑区定位与保存端点判别——多消费者唯一实现落 helpers,spec 不私有复制;
 * 单消费者定位器留各 spec 文件内。
 */
import { expect, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./auth";

/** 编辑区内容(CodeMirror 内容节点,库渲染契约锚)。 */
export function editorContent(page: Page) {
  return page.getByTestId("draft-editor").locator(".cm-content");
}

/** 保存/切语言目标端点:排除 last-opened 指针端点(同为 PUT)。 */
export function isCodePut(url: string): boolean {
  return /\/api\/classroom\/codes\/(?!last-opened)/.test(url);
}

/** 注册并直达我的课堂(账户名显式传入,供换设备例同号登录复用)。 */
export async function registerAndOpenClassroom(
  page: Page,
  username: string = uniqueUsername(),
): Promise<void> {
  await registerViaUI(page, username, E2E_PASSWORD);
  await page.goto("/classroom");
  await expect(page).toHaveURL(/\/classroom$/);
  await expect(page.getByTestId("draft-editor")).toBeVisible();
}

/** 经对话框新建一份代码并断言列表选中与空态退场。 */
export async function createCode(page: Page, name: string): Promise<void> {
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

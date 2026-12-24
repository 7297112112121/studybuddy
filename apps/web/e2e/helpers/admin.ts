/**
 * 管理端 e2e 共享基座(多消费者唯一实现):根管理员凭据经环境变量注入
 * (根管理员环境变量 ROOT_ADMIN_USERNAME/ROOT_ADMIN_PASSWORD,服务启动
 * 引导注册,见 src/instrumentation),管理员登录页全真登录。单消费者
 * 定位器留各 spec 文件内。
 */
import { expect, type Page } from "@playwright/test";

import { registerViaUI, uniqueUsername } from "./auth";

export { registerViaUI, uniqueUsername };

/** 根管理员凭据:环境变量注入,未注入即抛错暴露配置缺口,不静默兜底。 */
export function rootAdminCredentials(): { username: string; password: string } {
  const username = process.env.ROOT_ADMIN_USERNAME;
  const password = process.env.ROOT_ADMIN_PASSWORD;
  if (!username || !password) {
    throw new Error(
      "根管理员环境变量未注入(ROOT_ADMIN_USERNAME/ROOT_ADMIN_PASSWORD)",
    );
  }
  return { username, password };
}

/** 管理员登录页全真登录:成功落 /admin 并呈现退出登录入口。 */
export async function adminLogin(
  page: Page,
  username: string,
  password: string = rootAdminCredentials().password,
): Promise<void> {
  await page.goto("/admin/login");
  await page.locator("#admin-username").fill(username);
  await page.locator("#admin-password").fill(password);
  // 按钮文案在 pending 态变「登录中…」,name 用前缀匹配跨两态稳定定位
  await page.getByRole("button", { name: /^登录/ }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("button", { name: "退出登录" })).toBeVisible();
}

/**
 * 管理端 e2e 共享基座(多消费者唯一实现):管理员造号(UI 全真注册 +
 * postgres 直连真库提权,真依赖不桩接)、管理员登录页全真登录。单消费者
 * 定位器留各 spec 文件内。
 */
import { expect, type Page } from "@playwright/test";
import postgres from "postgres";

import { E2E_PASSWORD, registerViaUI, signOut, uniqueUsername } from "./auth";

export { E2E_PASSWORD, registerViaUI, signOut, uniqueUsername };

/**
 * 提权至管理员:postgres 直连真库 UPDATE role 列(管理员身份无公开注册
 * 通道,DB 直连是唯一真依赖路径)。连接串兜底与 tests/endpoint/global-setup
 * 保持一致。
 */
export async function promoteToAdmin(username: string): Promise<void> {
  const client = postgres(
    process.env.DATABASE_URL ??
      "postgresql://studybuddy:studybuddy@localhost:5432/studybuddy",
    { max: 1 },
  );
  try {
    await client`UPDATE "user" SET role = 'admin' WHERE username = ${username}`;
  } finally {
    await client.end();
  }
}

/** 造管理员号:UI 全真注册 → 退出(会话失效)→ 提权。号即唯一造号,不清理。 */
export async function createAdminViaUI(page: Page): Promise<string> {
  const username = uniqueUsername();
  await registerViaUI(page, username);
  await signOut(page);
  await promoteToAdmin(username);
  return username;
}

/** 管理员登录页全真登录:成功落 /admin 并呈现退出登录入口。 */
export async function adminLogin(
  page: Page,
  username: string,
  password: string = E2E_PASSWORD,
): Promise<void> {
  await page.goto("/admin/login");
  await page.locator("#admin-username").fill(username);
  await page.locator("#admin-password").fill(password);
  // 按钮文案在 pending 态变「登录中…」,name 用前缀匹配跨两态稳定定位
  await page.getByRole("button", { name: /^登录/ }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("button", { name: "退出登录" })).toBeVisible();
}

import { expect, test, type Page } from "@playwright/test";

import {
  adminLogin,
  rootAdminCredentials,
  uniqueUsername,
} from "./helpers/admin";

const { username: adminUsername } = rootAdminCredentials();

test.describe("工具管理面板", () => {
  test("必填拦截:空名保存就地呈现提示不发请求,输入后解除", async ({ page }) => {
    await adminLogin(page, adminUsername);
    await page.goto("/admin/tools");
    await page.getByRole("button", { name: "新建 MCP 工具" }).click();
    await page.locator("#tool-name").fill("");

    await page.getByRole("button", { name: "保存", exact: true }).click();

    await expect(page.locator("#tool-name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.getByText("请填写工具名称")).toBeVisible();

    await page.locator("#tool-name").fill("e2e-named-tool");
    await expect(page.locator("#tool-name")).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  test("创建-启停全旅程:stdio 表单保存落清单,启停无绑定直接生效不开弹窗", async ({
    page,
  }) => {
    await adminLogin(page, adminUsername);
    const toolName = `e2e-tool-${uniqueUsername()}`;

    await page.goto("/admin/tools");
    await page.getByRole("button", { name: "新建 MCP 工具" }).click();
    await expect(
      page.getByText("新工具创建后默认禁用,启用后方可配置到 Agent"),
    ).toBeVisible();
    await page.locator("#tool-name").fill(toolName);
    await page.locator("#tool-transport").selectOption("stdio");
    await page.locator("#tool-command").fill("docker");
    await page.locator("#tool-args").fill('["run", "--rm", "srv"]');

    await page.getByRole("button", { name: "保存", exact: true }).click();
    const item = page.getByRole("button", { name: new RegExp(toolName) });
    await expect(item).toBeVisible();

    // 选中持久项:草稿还原,启停开关在场且默认未启用
    await item.click();
    await expect(page.locator("#tool-command")).toHaveValue("docker");
    const stateSwitch = page.locator("#tool-mcp-state");
    await expect(stateSwitch).toHaveAttribute("data-state", "unchecked");

    // 启用 → 禁用:无绑定路径不开确认弹窗
    await stateSwitch.click();
    await expect(stateSwitch).toHaveAttribute("data-state", "checked");
    await stateSwitch.click();
    await expect(stateSwitch).toHaveAttribute("data-state", "unchecked");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  });

  // 「禁用已配置工具」踢出旅程用例已随 AXY-29 收敛退役:其造数依赖已
  // 移除的「新建 Agent」入口;踢出语义由工具域单测覆盖,将来可用装配
  // 出的管家 agent 恢复此类旅程。
});

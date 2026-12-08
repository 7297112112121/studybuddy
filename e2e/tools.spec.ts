import { expect, test, type Page } from "@playwright/test";

import { adminLogin, rootAdminCredentials, uniqueUsername } from "./helpers/admin";

const { username: adminUsername } = rootAdminCredentials();

test.describe("工具管理面板", () => {
  test("必填拦截:空名保存就地呈现提示不发请求,输入后解除", async ({
    page,
  }) => {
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

  test("禁用已配置工具:确认弹窗列受影响 agent,确认踢出后 agent 工具区段复选消失", async ({
    page,
  }) => {
    await adminLogin(page, adminUsername);
    const toolName = `e2e-tool-${uniqueUsername()}`;
    const agentName = `e2e-agent-${uniqueUsername()}`;
    const modelName = `e2e-model-${uniqueUsername()}`;

    // 前置:启用中的工具 + 已保存 agent(绑定模型必填)
    await createEnabledStdioTool(page, toolName);

    await page.getByRole("link", { name: "模型配置" }).click();
    await page.getByRole("button", { name: "新建模型配置" }).click();
    await page.locator("#mc-name").fill(modelName);
    await page
      .locator("#mc-provider-type")
      .selectOption({ label: "DeepSeek API" });
    await page.locator("#mc-model").fill("deepseek-chat");
    await page.locator("#mc-api-key").fill("sk-e2e-placeholder");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(
      page.getByRole("button", { name: new RegExp(modelName) }),
    ).toBeVisible();

    await page.getByRole("link", { name: "Agent 设置" }).click();
    await page.getByRole("button", { name: "新建 Agent", exact: true }).click();
    await page.locator("#agent-name").fill(agentName);
    await page.locator("#agent-prompt").fill("工具配置旅程提示词");
    await page.locator("#agent-model").selectOption({ label: modelName });

    // 工具区段勾选启用中的工具,随保存整组提交
    await page
      .getByRole("checkbox", { name: new RegExp(toolName) })
      .check();
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(
      page.getByRole("button", { name: new RegExp(agentName) }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("checkbox", { name: new RegExp(toolName) })
        .and(page.locator(":checked")),
    ).toBeVisible();

    // 工具页禁用:确认弹窗列 agent 名,确认踢出
    await page.getByRole("link", { name: "工具管理" }).click();
    await page
      .getByRole("button", { name: new RegExp(toolName) })
      .first()
      .click();
    await page.locator("#tool-mcp-state").click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("确认禁用并踢出该工具?")).toBeVisible();
    await expect(dialog.getByText(new RegExp(agentName))).toBeVisible();
    await dialog.getByRole("button", { name: "确认踢出" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator("#tool-mcp-state")).toHaveAttribute(
      "data-state",
      "unchecked",
    );

    // agent 页复选消失:禁用即踢出,重新配置需逐 agent 重设
    await page.getByRole("link", { name: "Agent 设置" }).click();
    await page
      .getByRole("button", { name: new RegExp(agentName) })
      .first()
      .click();
    await expect(
      page.getByRole("checkbox", { name: new RegExp(toolName) }),
    ).toHaveCount(0);
  });
});

/** 前置造数:深链工具页创建 stdio 工具并选中启用(仅本 spec 消费)。 */
async function createEnabledStdioTool(page: Page, toolName: string) {
  await page.goto("/admin/tools");
  await page.getByRole("button", { name: "新建 MCP 工具" }).click();
  await page.locator("#tool-name").fill(toolName);
  await page.locator("#tool-transport").selectOption("stdio");
  await page.locator("#tool-command").fill("docker");
  await page.locator("#tool-args").fill('["run", "--rm", "srv"]');
  await page.getByRole("button", { name: "保存", exact: true }).click();
  const item = page.getByRole("button", { name: new RegExp(toolName) });
  await expect(item).toBeVisible();
  await item.click();
  await page.locator("#tool-mcp-state").click();
  await expect(page.locator("#tool-mcp-state")).toHaveAttribute(
    "data-state",
    "checked",
  );
}

import { expect, test } from "@playwright/test";

import {
  adminLogin,
  registerViaUI,
  rootAdminCredentials,
  uniqueUsername,
} from "./helpers/admin";

const { username: adminUsername, password: adminPassword } =
  rootAdminCredentials();

test.describe("管理端守卫", () => {
  test("未登录直访 /admin → 落 /admin/login 并呈现管理员登录表单", async ({
    page,
  }) => {
    await page.goto("/admin");

    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.locator("#admin-username")).toBeVisible();
    await expect(page.locator("#admin-password")).toBeVisible();
  });

  test("非管理员已登录直访 /admin → 落 /admin/login 并呈现无权限提示", async ({
    page,
  }) => {
    const username = uniqueUsername();
    await registerViaUI(page, username);

    await page.goto("/admin");

    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByText("该账户没有管理权限")).toBeVisible();
  });
});

test.describe("管理员登录", () => {
  test("错误密码呈现「用户名或密码错误」并留在登录页", async ({ page }) => {
    await page.goto("/admin/login");
    await page.locator("#admin-username").fill(adminUsername);
    await page.locator("#admin-password").fill("wrongPass123");
    await page.getByRole("button", { name: /^登录/ }).click();

    await expect(page.getByText("用户名或密码错误")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("管理员登录成功落 /admin:顶栏身份与 Agent 设置导航呈现", async ({
    page,
  }) => {
    await adminLogin(page, adminUsername, adminPassword);

    await expect(page.getByRole("link", { name: "Agent 设置" })).toBeVisible();
    await expect(page.getByText(adminUsername)).toBeVisible();
  });

  test("管理员已登录直访 /admin/login → 直进 /admin", async ({ page }) => {
    await adminLogin(page, adminUsername);

    await page.goto("/admin/login");

    await expect(page).toHaveURL(/\/admin$/);
  });
});

test.describe("Agent 设置面板", () => {
  test("创建-编辑-保存全旅程:绑定模型后保存,清单落持久项", async ({ page }) => {
    await adminLogin(page, adminUsername);
    const agentName = `e2e-agent-${uniqueUsername()}`;
    const modelName = `e2e-model-${uniqueUsername()}`;

    // 前置:模型配置页种一份配置(agent 保存必选绑定模型)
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

    // Agent 设置:占位创建置顶并选中,从栏名称随占位值落定
    await page.getByRole("link", { name: "Agent 设置" }).click();
    await page.getByRole("button", { name: "新建 Agent", exact: true }).click();
    await expect(page.locator("#agent-name")).toHaveValue("新建 Agent");
    await expect(page.locator("#agent-prompt")).toBeVisible();

    // 编辑:改名 + 提示词 + 绑定模型;草稿偏离即呈现未保存改动条
    await page.locator("#agent-name").fill(agentName);
    await page.locator("#agent-prompt").fill("第一行\n第二行");
    await page.locator("#agent-model").selectOption({ label: modelName });
    await expect(page.locator("#agent-prompt")).toHaveValue("第一行\n第二行");
    await expect(page.getByText("有未保存改动")).toBeVisible();

    // 保存:占位项走创建换持久 id,清单项更新为唯一名
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.locator("#agent-name")).toHaveValue(agentName);
    await expect(
      page.getByRole("button", { name: new RegExp(agentName) }),
    ).toBeVisible();

    // 删除:确认层警示级联删会话,确认后清单项消失、详情回空态
    await page.getByRole("button", { name: "删除", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(new RegExp(agentName))).toBeVisible();
    await dialog.getByRole("button", { name: "删除", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: new RegExp(agentName) }),
    ).toHaveCount(0);
    await expect(
      page.getByText("从左侧选择一个 Agent,或新建一个"),
    ).toBeVisible();

    // 收尾:配置已无绑定,删除模型配置收敛
    await page.getByRole("link", { name: "模型配置" }).click();
    await page.getByRole("button", { name: "删除", exact: true }).click();
    const modelDialog = page.getByRole("alertdialog");
    await expect(modelDialog).toBeVisible();
    await modelDialog
      .getByRole("button", { name: "删除", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: new RegExp(modelName) }),
    ).toHaveCount(0);

    // 退出后会话失效:直访 /admin 回登录页
    await page.getByRole("button", { name: "退出登录" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("空名保存前置拦截:呈现必填提示不发请求,输入后解除", async ({ page }) => {
    await adminLogin(page, adminUsername);

    await page.getByRole("button", { name: "新建 Agent", exact: true }).click();
    await page.locator("#agent-name").fill("");
    await page.locator("#agent-prompt").fill("提示词");

    await page.getByRole("button", { name: "保存", exact: true }).click();

    await expect(page.locator("#agent-name")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(page.getByText("请填写 agent 名称")).toBeVisible();

    await page.locator("#agent-name").fill("e2e-named");
    await expect(page.locator("#agent-name")).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });
});

test.describe("模型配置面板", () => {
  test("创建-删除全旅程:必填拦截、清单落项与删除收敛", async ({ page }) => {
    await adminLogin(page, adminUsername);
    const modelName = `e2e-model-${uniqueUsername()}`;

    await page.goto("/admin/model-configs");

    // 必填拦截:名称清空 + Key 留空,保存不发请求就地呈现
    await page.getByRole("button", { name: "新建模型配置" }).click();
    await page.locator("#mc-name").fill("");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(page.getByText("请填写配置名称")).toBeVisible();
    await expect(page.getByText("新建须填写 API Key")).toBeVisible();

    // 填全保存:密钥入框架凭据,清单落项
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

    // 删除:确认层警示删框架凭据,确认后清单项消失、详情回空态
    await page.getByRole("button", { name: "删除", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(new RegExp(modelName))).toBeVisible();
    await dialog.getByRole("button", { name: "删除", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    // 收敛断言只对本用例条目(清单可能含其他遗留配置)
    await expect(
      page.getByRole("button", { name: new RegExp(modelName) }),
    ).toHaveCount(0);
    await expect(
      page.getByText("从左侧选择一个模型配置,或新建一个"),
    ).toBeVisible();
  });
});

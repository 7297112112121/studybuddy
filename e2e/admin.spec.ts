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

// Agent 设置面板的创建/删除旅程用例已随 AXY-29 收敛退役(新建入口与
// 删除确认层移除,实例存在性归 python 启动装配);管理面收敛断言见
// admin-permission.spec.ts,修改/发布回归由接口轨与单元轨覆盖。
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

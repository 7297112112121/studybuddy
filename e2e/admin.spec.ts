import { expect, test } from "@playwright/test";

import {
  E2E_PASSWORD,
  adminLogin,
  createAdminViaUI,
  registerViaUI,
  uniqueUsername,
} from "./helpers/admin";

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
    const username = await createAdminViaUI(page);

    await page.goto("/admin/login");
    await page.locator("#admin-username").fill(username);
    await page.locator("#admin-password").fill("wrongPass123");
    await page.getByRole("button", { name: /^登录/ }).click();

    await expect(page.getByText("用户名或密码错误")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("管理员登录成功落 /admin:顶栏身份与 Agent 设置导航呈现", async ({
    page,
  }) => {
    const username = await createAdminViaUI(page);

    await adminLogin(page, username, E2E_PASSWORD);

    await expect(page.getByRole("link", { name: "Agent 设置" })).toBeVisible();
    await expect(page.getByText(username)).toBeVisible();
  });

  test("管理员已登录直访 /admin/login → 直进 /admin", async ({ page }) => {
    const username = await createAdminViaUI(page);
    await adminLogin(page, username);

    await page.goto("/admin/login");

    await expect(page).toHaveURL(/\/admin$/);
  });
});

test.describe("Agent 设置面板", () => {
  test("创建-编辑-对比-保存全旅程:输入不切对比视图,保存后清单落持久项", async ({
    page,
  }) => {
    const username = await createAdminViaUI(page);
    await adminLogin(page, username);
    const agentName = `e2e-agent-${uniqueUsername()}`;

    // 占位创建置顶并选中,从栏名称随占位值落定
    await page.getByRole("button", { name: "新建 Agent", exact: true }).click();
    await expect(page.locator("#agent-name")).toHaveValue("新建 Agent");
    await expect(page.locator("#agent-prompt")).toBeVisible();

    // 编辑:改名 + 提示词输入多行——编辑器不被对比视图抢占(回归锚),
    // 「对比」入口随草稿偏离出现
    await page.locator("#agent-name").fill(agentName);
    await page.locator("#agent-prompt").fill("第一行\n第二行");
    await expect(page.locator("#agent-prompt")).toHaveValue("第一行\n第二行");
    await expect(page.locator("#agent-prompt")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "对比", exact: true }),
    ).toBeVisible();

    // 对比:双栏呈现修改前/修改后,返回编辑回到编辑器
    await page.getByRole("button", { name: "对比", exact: true }).click();
    await expect(page.getByText("修改前")).toBeVisible();
    await expect(page.getByText("修改后")).toBeVisible();
    await page.getByRole("button", { name: "返回编辑", exact: true }).click();
    await expect(page.locator("#agent-prompt")).toBeVisible();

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

    // 退出后会话失效:直访 /admin 回登录页
    await page.getByRole("button", { name: "退出登录" }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("空名保存前置拦截:呈现必填提示不发请求,输入后解除", async ({
    page,
  }) => {
    const username = await createAdminViaUI(page);
    await adminLogin(page, username);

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

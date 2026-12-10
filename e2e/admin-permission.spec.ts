/**
 * AXY-29 平台角色管理收敛 e2e:对生产构建产物验证管理面收敛
 * (AC-1 入口移除与通道关闭、AC-3 引导区段退役)。
 * 场景编号对照《场景测试用例表》(product_design 场景建模与测试先行步骤产出)。
 */
import { expect, test } from "@playwright/test";

import { adminLogin, rootAdminCredentials } from "./helpers/admin";

const { username: adminUsername, password: adminPassword } =
  rootAdminCredentials();

test.describe("AXY-29 平台角色管理收敛", () => {
  test("AC-1 管理页不存在新建入口与删除按钮(预期红)", async ({ page }) => {
    await adminLogin(page, adminUsername, adminPassword);
    await page.goto("/admin");

    await expect(
      page.getByRole("button", { name: "新建 Agent" }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "删除" })).toHaveCount(0);
  });

  test("AC-1 创建/删除通道服务端关闭:直调被拒(预期红)", async ({
    page,
  }) => {
    await adminLogin(page, adminUsername, adminPassword);

    const createResponse = await page.request.post("/api/admin/agents", {
      data: {},
    });
    expect([404, 405]).toContain(createResponse.status());

    const deleteResponse = await page.request.delete("/api/admin/agents/agt-x");
    expect([404, 405]).toContain(deleteResponse.status());
  });

  test("AC-3 编辑区不呈现引导配置区段(预期红)", async ({ page }) => {
    await adminLogin(page, adminUsername, adminPassword);
    await page.goto("/admin");

    await expect(page.getByText("引导配置")).toHaveCount(0);
  });
});

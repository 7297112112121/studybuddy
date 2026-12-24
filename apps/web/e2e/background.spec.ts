/**
 * 全站背景候选 E2E(AXY-48:登录前后同一套背景 + 静止降级)。
 * 被测面:登录页回归星点无极光覆盖(AC-1)、登录后页面同候选(AC-1)、
 * reduce-motion 静止降级(AC-4)。极光候选走查(AC-2)为构建期切换
 * 默认候选常量后的人工逐页走查,不在此轨(默认候选恒星点)。
 */
import { expect, test } from "@playwright/test";

import { registerViaUI, uniqueUsername } from "./helpers/auth";
import { attachIssueCollector } from "./helpers/console";

test.describe("全站背景候选(AXY-48)", () => {
  test("未登录打开登录页呈现星点候选,无极光覆盖层", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await page.goto("/login");

    await expect(page.getByTestId("stars-sky")).toBeVisible();
    // 极光覆盖移除的负断言:aurora-veil 为极光层唯一装饰结构锚(装饰层
    // aria-hidden 无角色可依,定位器降级 CSS 类,纪律允许并留根因)
    await expect(page.locator(".aurora-veil")).toHaveCount(0);
    collector.expectClean();
  });

  test("注册落工作台后背景与登录页同一候选(星点)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await registerViaUI(page, uniqueUsername());

    await expect(page.getByTestId("stars-sky")).toBeVisible();
    await expect(page.locator(".aurora-veil")).toHaveCount(0);
    collector.expectClean();
  });

  test("系统减少动态效果开启时背景静止(动画关停)", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");

    await expect(page.getByTestId("stars-sky")).toBeVisible();
    // reduce-motion 为 CSS 媒体查询行为,唯一可观测锚为动画属性(降级
    // CSS 定位器,根因同上);web-first 断言等待客户端烘焙后取属性
    await expect(page.locator(".stars-layer").first()).toHaveCSS(
      "animation-name",
      "none",
    );
    collector.expectClean();
  });
});

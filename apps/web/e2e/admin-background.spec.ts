/**
 * 页面背景管理 E2E(AXY-49:管理员配置全站默认背景与动画开关)。
 * 被测面:管理员切换默认背景后新开页面呈现新候选(AC-2/AC-5)、动画
 * 开关开启播放/关闭静止(AC-3)。reduce-motion 叠加(AC-4)归
 * background.spec(静态降级既有覆盖)。
 * UI-1 显式启用交互:候选点击仅本地选中供预览,启用/动画切换均走
 * 「使用本背景」/开关 → 确认弹窗 → 整页刷新生效;aria-pressed 语义为
 * 预览选中态,当前配置以 candidate-current-* 徽标为真源。
 *
 * 隔离说明:背景配置为全站单例,候选/开关切换互斥——本文件用例串行,
 * 每例断言后立即恢复出厂值(候选=星点、开关=关)缩小并行暴露窗;
 * 与 background.spec 的星点断言并行仍存在理论暴露窗(CI retries 承接)。
 */
import { expect, test, type Page } from "@playwright/test";

import { adminLogin, rootAdminCredentials } from "./helpers/admin";
import { attachIssueCollector } from "./helpers/console";

test.describe.configure({ mode: "serial" });

/** 显式启用候选:预览选中 → 使用本背景 → 确认弹窗(整页刷新生效)。 */
async function applyCandidate(
  page: Page,
  candidate: "stars" | "aurora",
): Promise<void> {
  await page.getByTestId(`candidate-${candidate}`).click();
  await page.getByTestId("use-background").click();
  await page.getByTestId("background-confirm").click();
  await expect(
    page.getByTestId(`candidate-current-${candidate}`),
  ).toBeVisible();
}

/** 前置就位:当前配置候选归位(不依赖遗留状态,逐例独立)。 */
async function ensureCurrentCandidate(
  page: Page,
  candidate: "stars" | "aurora",
): Promise<void> {
  // 面板装载落定:当前配置徽标必出现其一(装载前列表未渲染,立即判空会误点)
  await expect(page.locator('[data-testid^="candidate-current-"]')).toHaveCount(
    1,
  );
  if (
    (await page.getByTestId(`candidate-current-${candidate}`).count()) === 0
  ) {
    await applyCandidate(page, candidate);
  }
  await expect(
    page.getByTestId(`candidate-current-${candidate}`),
  ).toBeVisible();
}

/** 动画开关切换:开关 → 确认弹窗(整页刷新生效,期望态断言自旋穿越刷新)。 */
async function toggleAnimation(page: Page): Promise<void> {
  await page.getByTestId("animation-switch").click();
  await page.getByTestId("background-confirm").click();
}

test.describe("页面背景管理(AXY-49)", () => {
  test("管理员切换默认背景为极光后,新开页面呈现极光候选", async ({ page }) => {
    const collector = attachIssueCollector(page);
    await adminLogin(page, rootAdminCredentials().username);
    await page.goto("/admin/background");

    // 前置就位:候选先确保星点(不依赖遗留状态,逐例独立)
    await ensureCurrentCandidate(page, "stars");

    // 显式启用极光:预览选中 → 使用本背景 → 确认 → 刷新生效
    await applyCandidate(page, "aurora");

    // 访客走未登录全新 context 访问登录页(未登录可达页面呈现新候选,
    // AC-2「任意访客」语义;不带管理员会话避开 agent 清单代理既有噪音)
    const visitor = await page
      .context()
      .browser()!
      .newContext()
      .then((c) => c.newPage());
    const visitorCollector = attachIssueCollector(visitor);
    await visitor.goto("/login");
    await expect(visitor.getByTestId("aurora-sky")).toBeVisible();
    await visitorCollector.expectClean();
    await visitor.context().close();

    // 恢复出厂候选(全局单例,立即还原缩小并行暴露窗)
    await applyCandidate(page, "stars");
    collector.expectClean();
  });

  test("动画开关开启时星点漂移播放,关闭后新开页面背景静止", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await adminLogin(page, rootAdminCredentials().username);
    await page.goto("/admin/background");

    const animationSwitch = page.getByTestId("animation-switch");
    // 前置就位:候选确保星点(动画锚依赖星点候选呈现;非动画候选开关禁用)
    await ensureCurrentCandidate(page, "stars");
    // 前置就位:开关先确保开启(出厂为关,逐例独立前置不依赖遗留状态;
    // 切换走确认弹窗并整页刷新,期望态断言自旋穿越刷新)
    if ((await animationSwitch.getAttribute("data-state")) === "unchecked") {
      await toggleAnimation(page);
    }
    await expect(animationSwitch).toHaveAttribute("data-state", "checked");

    const playing = await page
      .context()
      .browser()!
      .newContext()
      .then((c) => c.newPage());
    const playingCollector = attachIssueCollector(playing);
    await playing.goto("/login");
    await expect(playing.getByTestId("stars-sky")).toBeVisible();
    // 动画播放唯一可观测锚为动画属性(降级 CSS 定位器,纪律允许并留根因)
    await expect(playing.locator(".stars-layer").first()).toHaveCSS(
      "animation-name",
      "star-drift",
    );
    await playingCollector.expectClean();
    await playing.context().close();

    // 关闭动画:新开页面背景静止
    await toggleAnimation(page);
    await expect(animationSwitch).toHaveAttribute("data-state", "unchecked");
    const still = await page
      .context()
      .browser()!
      .newContext()
      .then((c) => c.newPage());
    const stillCollector = attachIssueCollector(still);
    await still.goto("/login");
    await expect(still.getByTestId("stars-sky")).toBeVisible();
    await expect(still.locator(".stars-layer").first()).toHaveCSS(
      "animation-name",
      "none",
    );
    await stillCollector.expectClean();
    await still.context().close();

    // 恢复出厂开关状态(关)
    await expect(animationSwitch).toHaveAttribute("data-state", "unchecked");
    collector.expectClean();
  });
});

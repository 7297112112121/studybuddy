/**
 * 全站界面风格 E2E(AXY-61:管理员单独切换界面风格,与背景独立组合,
 * 下次打开生效)。被测面:管理面板界面风格单选/当前标识/确认提交(AC-1),
 * 极简白新开页面呈现纯白非毛玻璃卡面(AC-2/AC-3),切换背景不改变风格
 * (AC-4),下次打开生效(AC-6)。
 *
 * 隔离说明:界面风格与背景均为全站单例——本文件串行,每例断言后恢复
 * 出厂值(风格=毛玻璃、候选=星点)缩小并行暴露窗。
 */
import { expect, test, type Page } from "@playwright/test";

import { adminLogin, rootAdminCredentials } from "./helpers/admin";
import { attachIssueCollector } from "./helpers/console";

test.describe.configure({ mode: "serial" });

async function applySkin(
  page: Page,
  skin: "glass" | "minimal-white",
): Promise<void> {
  await page.getByTestId(`skin-${skin}`).click();
  await page.getByTestId("background-confirm").click();
  await expect(page.getByTestId(`skin-current-${skin}`)).toBeVisible();
}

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

async function ensureSkin(
  page: Page,
  skin: "glass" | "minimal-white",
): Promise<void> {
  await expect(page.locator('[data-testid^="skin-current-"]')).toHaveCount(1);
  if ((await page.getByTestId(`skin-current-${skin}`).count()) === 0) {
    await applySkin(page, skin);
  }
  await expect(page.getByTestId(`skin-current-${skin}`)).toBeVisible();
}

async function ensureCandidate(
  page: Page,
  candidate: "stars" | "aurora",
): Promise<void> {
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

test.describe("全站界面风格(AXY-61)", () => {
  test("管理员切换界面风格为极简白后,新开页面按极简白呈现", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await adminLogin(page, rootAdminCredentials().username);
    await page.goto("/admin/background");

    // 前置就位:风格归位毛玻璃(不依赖遗留状态,逐例独立)
    await ensureSkin(page, "glass");
    await applySkin(page, "minimal-white");

    const visitor = await page
      .context()
      .browser()!
      .newContext()
      .then((c) => c.newPage());
    const visitorCollector = attachIssueCollector(visitor);
    await visitor.goto("/login");
    await expect(visitor.locator('[data-skin="minimal-white"]')).toHaveCount(1);
    // 极简白卡面:纯白实底、无毛玻璃模糊(计算样式锚,不锚实现类名)
    await expect(visitor.locator(".glass-card")).toHaveCSS(
      "background-color",
      "rgb(255, 255, 255)",
    );
    await expect(visitor.locator(".glass-card")).toHaveCSS(
      "backdrop-filter",
      "none",
    );
    await visitorCollector.expectClean();
    await visitor.context().close();

    // 恢复出厂风格(全局单例,立即还原缩小并行暴露窗)
    await applySkin(page, "glass");
    collector.expectClean();
  });

  test("界面风格与背景独立:极简白下切换背景后风格保持,还原后回毛玻璃", async ({
    page,
  }) => {
    const collector = attachIssueCollector(page);
    await adminLogin(page, rootAdminCredentials().username);
    await page.goto("/admin/background");

    await ensureSkin(page, "glass");
    await ensureCandidate(page, "stars");
    await applySkin(page, "minimal-white");

    // 切换背景候选为极光:界面风格保持极简白
    await applyCandidate(page, "aurora");
    await expect(page.getByTestId("skin-current-minimal-white")).toBeVisible();

    // 还原背景候选为星点:界面风格仍保持极简白
    await applyCandidate(page, "stars");
    await expect(page.getByTestId("skin-current-minimal-white")).toBeVisible();

    // 还原出厂风格
    await applySkin(page, "glass");
    collector.expectClean();
  });
});

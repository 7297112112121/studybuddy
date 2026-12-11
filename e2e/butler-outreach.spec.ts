/**
 * 管家主动开口·新用户引导(AXY-30)e2e:AC-1/AC-3 全链路——新用户进入
 * 应用观察到管家主动打招呼(story DoD 行 3)。
 *
 * 真依赖门控(e2e 测试纪律):全链路依赖 python 服务运行时(启动装配/
 * 触达投递/LLM 生成),超出 webServer(仅 Next build+start)编排边界——
 * 经环境变量 BUTLER_E2E=1 显式门控,仅 webServer 进程注入;门控关闭态
 * 本文件整体 skip(收口验证只证门控与跳过语义),真链路冒烟归部署期。
 */
import { expect, test } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";

const BUTLER_E2E_ENABLED = process.env.BUTLER_E2E === "1";
const BUTLER_NAME = "爱学伴角色管家";

test.describe("管家主动开口·新用户引导", () => {
  test("AC-1/AC-3 新用户首次进入:管家主动开口可看见、可无视、点开即已读", async ({
    page,
  }) => {
    if (!BUTLER_E2E_ENABLED) {
      // 真依赖门控:仅在 webServer 进程注入 BUTLER_E2E=1(且 python 服务
      // 在跑)时执行,关闭态跳过——真链路冒烟归部署期
      test.skip();
      return;
    }
    const username = uniqueUsername();
    await registerViaUI(page, username, E2E_PASSWORD);

    // AC-1:进入应用即触发开口链路——管家行呈现于平台角色组并带未读标记
    const butlerRow = page.getByRole("option", { name: BUTLER_NAME });
    await expect(butlerRow).toBeVisible({ timeout: 30_000 });
    await expect(
      butlerRow.locator('[data-testid="chat-unread-dot"]'),
    ).toBeVisible({ timeout: 120_000 });

    // AC-3 可无视:不点开管家会话,应用其余功能照常可达
    await page.goto("/calendar");
    await expect(page).toHaveURL(/\/calendar$/);

    // AC-3 点开管家会话:未读标记消除,管家消息以自身口吻在场
    // (LLM 生成措辞不可预测,断言空态退场=消息到达;接口轨已证无伪用户消息)
    await page.goto("/workbench");
    await butlerRow.click();
    await expect(
      butlerRow.locator('[data-testid="chat-unread-dot"]'),
    ).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByText(/嗨,我是你的学习伙伴/)).toBeHidden({
      timeout: 120_000,
    });
  });
});

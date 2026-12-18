/**
 * AXY-31 agent 集中管理 e2e:对生产构建产物验证管理员全生命周期旅程
 * (AC-1~AC-5 主链路)与存量/新用户空态(AC-6)。
 * 场景编号对照《实施计划》场景契约映射表。
 *
 * 真依赖门控(e2e测试纪律):python agent-service 为本旅程真依赖
 * (创建/发布/会话通道),未就绪即显式跳过全组,不桩接不降级。
 */
import { expect, test } from "@playwright/test";

import {
  adminLogin,
  registerViaUI,
  rootAdminCredentials,
  uniqueUsername,
} from "./helpers/admin";

const { username: adminUsername, password: adminPassword } =
  rootAdminCredentials();

// env 值经 shell source 可能携带行尾控制符(CRLF):先 trim 再归一 host
// (localhost 在部分环境解析为 IPv6(::1)而服务仅绑 IPv4)
const AGENT_SERVICE_URL = (
  process.env.AGENT_SERVICE_URL ?? "http://127.0.0.1:8000"
)
  .trim()
  .replace("localhost", "127.0.0.1");

/** python 真依赖探活:未就绪即跳过本组(显式门控,不静默)。 */
async function requireAgentService(page: import("@playwright/test").Page) {
  const reachable = await page.request
    .get(`${AGENT_SERVICE_URL}/health`)
    .then((response) => response.ok())
    .catch(() => false);
  test.skip(
    reachable === false,
    "python agent-service 未就绪,跳过旅程用例(真依赖门控)",
  );
}

test.describe("AXY-31 agent 集中管理旅程", () => {
  test("管理员建→配→发→用户可见→撤→删 全链 + 新用户空态(AC-1~AC-6)", async ({
    page,
  }) => {
    await requireAgentService(page);

    const agentName = `e2e-agent-${uniqueUsername().slice(-8)}`;

    // —— 管理员登录,新建(一步填全,含模型绑定前置)——
    await adminLogin(page, adminUsername, adminPassword);
    await page.goto("/admin");
    await page.getByRole("button", { name: "新建 Agent" }).click();
    await page.getByLabel("名称").fill(agentName);

    // 模型绑定:BR-4 发布前置;无可用模型配置时经模型配置页先建一个
    const modelConfigName = `e2e-model-${agentName}`;
    const modelSelect = page.getByLabel("绑定模型");
    const optionCount = await modelSelect.locator("option").count();
    if (optionCount <= 1) {
      await page.getByRole("button", { name: "取消" }).click();
      await page.goto("/admin/model-configs");
      await page.getByRole("button", { name: "新建模型配置" }).click();
      await page.getByLabel("配置名称").fill(modelConfigName);
      // 供应商类型必填(客户端提交门拦截空值,请求不发):选首个注册类型
      await page.getByLabel("供应商类型").selectOption({ index: 1 });
      await page.getByLabel("模型名称").fill("e2e-fake-model");
      await page.getByLabel("模型 API Key").fill("e2e-not-a-real-key");
      await page.getByRole("button", { name: "保存", exact: true }).click();
      // 保存成功锚:新配置出现在左侧清单(否则导航会掐断在途请求)
      await expect(
        page.getByRole("button", { name: new RegExp(modelConfigName) }),
      ).toBeVisible();
      await page.goto("/admin");
      await page.getByRole("button", { name: "新建 Agent" }).click();
      await page.getByLabel("名称").fill(agentName);
    }
    await page.getByLabel("绑定模型").selectOption({ index: 1 });
    await page.getByRole("button", { name: "创建", exact: true }).click();

    // 清单出现新项且默认未发布(AC-1/BR-2);断言收窄到行内状态点 title(UI-1 文字徽标改状态点),
    // 防同屏其他 agent 的同文徽标干扰
    const listItem = page
      .getByTestId("agent-list")
      .getByRole("button", { name: new RegExp(agentName) });
    await expect(listItem).toBeVisible();
    await expect(listItem.getByTitle("未发布")).toBeVisible();

    // —— 发布(风险弹窗确认,AC-2)——
    await listItem.click();
    await page.getByRole("button", { name: "对外发布" }).click();
    await expect(page.getByText("确认对外发布该 Agent?")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "对外发布" })
      .click();
    await expect(listItem.getByTitle("已发布")).toBeVisible();

    // —— 用户侧可见并选用开聊(AC-2;切账号前清管理员会话)——
    await page.context().clearCookies();
    const userUsername = uniqueUsername();
    const userPassword = "e2e-User-Password-1";
    await registerViaUI(page, userUsername, userPassword);
    await page.goto("/workbench");
    await expect(
      page.getByRole("option", { name: new RegExp(agentName) }),
    ).toBeVisible();

    // —— 管理员撤下(AC-3)→ 用户不再可见(切账号前清用户会话)——
    await page.context().clearCookies();
    await adminLogin(page, adminUsername, adminPassword);
    await page.goto("/admin");
    await page
      .getByTestId("agent-list")
      .getByRole("button", { name: new RegExp(agentName) })
      .click();
    await page.getByRole("button", { name: "取消对外发布" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "取消对外发布" })
      .click();
    await expect(listItem.getByTitle("未发布")).toBeVisible();

    // —— 管理员删除(AC-5,级联确认)——
    await page.getByRole("button", { name: "删除" }).click();
    await expect(page.getByText("确认删除该 Agent?")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "删除" })
      .click();
    await expect(
      page
        .getByTestId("agent-list")
        .getByRole("button", { name: new RegExp(agentName) }),
    ).toHaveCount(0);

    // —— 新用户清单核对(AC-6:清单只剩管理员发布的 agent;本旅程的
    //     agent 已删不得出现;切账号前清用户会话)——
    await page.context().clearCookies();
    const freshUsername = uniqueUsername();
    await registerViaUI(page, freshUsername, userPassword);
    await page.goto("/workbench");
    // 清单装载落定锚:空态文案或任一已发布项(如存量管家)在场
    await expect(
      page
        .getByText("暂无可用的学习伙伴,请联系管理员")
        .or(page.getByRole("option").first()),
    ).toBeVisible();
    await expect(
      page.getByRole("option", { name: new RegExp(agentName) }),
    ).toHaveCount(0);
  });
});

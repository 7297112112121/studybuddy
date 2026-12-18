/**
 * AXY-32 管理员投送 e2e:对生产构建产物验证管理员投送配置旅程。
 * 场景编号对照《实施计划》场景契约映射表。
 *
 * - 用例 1(S-1/S-2/S-3 + AC-4 状态机):管理员为已发布 agent 配置一次性
 *   投送(创建即启用),停用⇄启用风险确认翻动,删除级联收口;
 * - 用例 2(S-4/AC-1/INV-3):用户与已发布 agent 建立会话即开通注册——
 *   经框架公开 /schedule/ REST 以用户自身凭据核对注册真值(确定性断言,
 *   不依赖模型推理);
 * - 用例 3(AC-3 greet 臂·到点触达):真依赖门控——需真实模型凭据
 *   (E2E_DISPATCH_MODEL_PROVIDER/E2E_DISPATCH_MODEL_MODEL/E2E_DISPATCH_MODEL_KEY,
 *   供应商以配置页选项文案为准),未注入即显式跳过。
 *
 * 真依赖门控(e2e测试纪律):python agent-service 为本旅程真依赖
 * (创建/发布/会话/调度通道),未就绪即显式跳过全组,不桩接不降级。
 */
import { expect, test, type Page } from "@playwright/test";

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
async function requireAgentService(page: Page) {
  const reachable = await page.request
    .get(`${AGENT_SERVICE_URL}/health`)
    .then((response) => response.ok())
    .catch(() => false);
  test.skip(
    reachable === false,
    "python agent-service 未就绪,跳过旅程用例(真依赖门控)",
  );
}

/** datetime-local 输入值:本地时区偏移给定分钟后的 "YYYY-MM-DDTHH:mm"。 */
function localDatetimeAfterMinutes(minutes: number): string {
  const at = new Date(Date.now() + minutes * 60_000);
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}` +
    `T${pad(at.getHours())}:${pad(at.getMinutes())}`
  );
}

/** 浏览器上下文 cookie 头(凭据转发:框架 REST 以 Next 会话 cookie 鉴权)。 */
async function cookieHeader(page: Page): Promise<string> {
  const origin = new URL(page.url()).origin;
  const cookies = await page.context().cookies(origin);
  return cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");
}

/** 引导已发布 agent(AXY-31 全链复用):建模型配置(缺省臂)→建 agent→
 *  绑定→发布;回 agent 名与未发布前置后的发布落定。 */
async function bootstrapPublishedAgent(
  page: Page,
  adminUsername: string,
): Promise<string> {
  const agentName = `e2e-agent-${uniqueUsername().slice(-8)}`;
  await adminLogin(page, adminUsername);
  await page.goto("/admin");
  await page.getByRole("button", { name: "新建 Agent" }).click();
  await page.getByLabel("名称").fill(agentName);

  const modelConfigName = `e2e-model-${agentName}`;
  const modelSelect = page.getByLabel("绑定模型");
  const optionCount = await modelSelect.locator("option").count();
  if (optionCount <= 1) {
    await page.getByRole("button", { name: "取消" }).click();
    await page.goto("/admin/model-configs");
    await page.getByRole("button", { name: "新建模型配置" }).click();
    await page.getByLabel("配置名称").fill(modelConfigName);
    await page.getByLabel("供应商类型").selectOption({ index: 1 });
    await page.getByLabel("模型名称").fill("e2e-fake-model");
    await page.getByLabel("模型 API Key").fill("e2e-not-a-real-key");
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(
      page.getByRole("button", { name: new RegExp(modelConfigName) }),
    ).toBeVisible();
    await page.goto("/admin");
    await page.getByRole("button", { name: "新建 Agent" }).click();
    await page.getByLabel("名称").fill(agentName);
  }
  await page.getByLabel("绑定模型").selectOption({ index: 1 });
  await page.getByRole("button", { name: "创建", exact: true }).click();

  const listItem = page
    .getByTestId("agent-list")
    .getByRole("button", { name: new RegExp(agentName) });
  await expect(listItem).toBeVisible();
  await expect(listItem.getByTitle("未发布")).toBeVisible();

  await listItem.click();
  await page.getByRole("button", { name: "对外发布" }).click();
  await expect(page.getByText("确认对外发布该 Agent?")).toBeVisible();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "对外发布" })
    .click();
  await expect(listItem.getByTitle("已发布")).toBeVisible();
  return agentName;
}

test.describe("AXY-32 管理员投送旅程", () => {
  test("管理员为已发布 agent 配置一次性投送:创建即启用→停用⇄启用确认→删除(AC-1/AC-4)", async ({
    page,
  }) => {
    await requireAgentService(page);
    test.setTimeout(120_000);
    const agentName = await bootstrapPublishedAgent(page, adminUsername);
    const contentText = `e2e-投送-${uniqueUsername().slice(-8)}`;

    // —— 新建投送(闹钟式一次性,创建即启用)——
    await page.getByRole("button", { name: "新建投送" }).click();
    await page.getByLabel("重复方式").selectOption({ label: "仅一次" });
    await page.getByLabel("具体时间").fill(localDatetimeAfterMinutes(60));
    await page.getByLabel("动作").selectOption({ label: "主动开口" });
    await page.getByLabel("内容").fill(contentText);
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "创建并启用" })
      .click();

    // 规则行落定:动作/内容在场且开关呈启用态
    const section = page.getByTestId("dispatch-section");
    const ruleRow = section.locator("li", { hasText: contentText });
    await expect(ruleRow).toBeVisible();
    await expect(ruleRow.getByRole("switch")).toBeChecked();

    // —— 停用(风险确认)→ 开关翻回停用态 ——
    await ruleRow.getByRole("switch").click();
    await expect(page.getByText("确认停用该投送?")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "确认停用" })
      .click();
    await expect(ruleRow.getByRole("switch")).not.toBeChecked();

    // —— 再启用(风险确认)→ 开关翻回启用态 ——
    await ruleRow.getByRole("switch").click();
    await expect(page.getByText("确认启用该投送?")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "确认启用" })
      .click();
    await expect(ruleRow.getByRole("switch")).toBeChecked();

    // —— 删除(确认级联)→ 规则行移除,空态回归 ——
    await ruleRow.getByRole("button", { name: "删除" }).click();
    await expect(page.getByText("确认删除该投送规则?")).toBeVisible();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "删除" })
      .click();
    await expect(ruleRow).toHaveCount(0);
    await expect(section.getByText("暂无投送规则")).toBeVisible();

    // 收口:旅程 agent 撤下并删除,不污染其他用例清单
    await page.getByRole("button", { name: "取消对外发布" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "取消对外发布" })
      .click();
    await page.getByRole("button", { name: "删除" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "删除" })
      .click();
    await expect(
      page
        .getByTestId("agent-list")
        .getByRole("button", { name: new RegExp(agentName) }),
    ).toHaveCount(0);
  });

  test("用户建立会话即开通注册:框架 /schedule/ 以用户凭据可核(AC-1/S-4)", async ({
    page,
  }) => {
    await requireAgentService(page);
    test.setTimeout(120_000);
    const agentName = await bootstrapPublishedAgent(page, adminUsername);

    // 管理员配置启用态投送(一次性远时刻,旅程内不触发);记下 agent id
    const contentText = `e2e-开通-${uniqueUsername().slice(-8)}`;
    const agentsResponse = await page.request.get("/api/admin/agents");
    const agentsPayload = (await agentsResponse.json()) as {
      data?: Array<{ id: string; name: string }>;
    };
    const agentId = agentsPayload.data?.find(
      (agent) => agent.name === agentName,
    )?.id;
    expect(agentId).toBeDefined();

    await page.getByRole("button", { name: "新建投送" }).click();
    await page.getByLabel("重复方式").selectOption({ label: "仅一次" });
    await page.getByLabel("具体时间").fill(localDatetimeAfterMinutes(24 * 60));
    await page.getByLabel("内容").fill(contentText);
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "创建并启用" })
      .click();
    await expect(
      page
        .getByTestId("dispatch-section")
        .locator("li", { hasText: contentText }),
    ).toBeVisible();

    // —— 用户侧:建立会话(开通注册钩子随会话创建触发)——
    await page.context().clearCookies();
    const userUsername = uniqueUsername();
    const userPassword = "e2e-User-Password-1";
    await registerViaUI(page, userUsername, userPassword);
    await page.goto("/workbench");
    await page.getByRole("option", { name: new RegExp(agentName) }).click();
    // 会话建立落定:聊天面板切入(发送框在场)
    await expect(page.getByRole("textbox").first()).toBeVisible();

    // —— 框架公开 REST 核对注册真值(用户自身凭据;注册为会话建立后的
    //     fire-and-forget 异步臂,轮询等待落定)——
    await expect
      .poll(
        async () => {
          const schedulesResponse = await page.request.get(
            `${AGENT_SERVICE_URL}/schedule/`,
            { headers: { cookie: await cookieHeader(page) } },
          );
          if (!schedulesResponse.ok()) return 0;
          const schedulesPayload = (await schedulesResponse.json()) as {
            schedules?: Array<{
              agent_id: string;
              data?: { enabled?: boolean };
            }>;
          };
          return (
            schedulesPayload.schedules?.filter(
              (schedule) =>
                schedule.agent_id === agentId &&
                schedule.data?.enabled === true,
            ).length ?? 0
          );
        },
        { timeout: 20_000, intervals: [1_000, 2_000, 5_000] },
      )
      .toBeGreaterThanOrEqual(1);

    // 收口:撤下并删除旅程 agent(注册 schedule 随框架级联/对账收敛,
    // 不污染其他用例)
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
    await page.getByRole("button", { name: "删除" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "删除" })
      .click();
    await expect(
      page
        .getByTestId("agent-list")
        .getByRole("button", { name: new RegExp(agentName) }),
    ).toHaveCount(0);
  });

  test("到点触达:一次性投送触发 Agent 主动开口(AC-3 greet 臂,真模型凭据门控)", async ({
    page,
  }) => {
    await requireAgentService(page);
    const provider = process.env.E2E_DISPATCH_MODEL_PROVIDER?.trim();
    const modelName = process.env.E2E_DISPATCH_MODEL_MODEL?.trim();
    const modelKey = process.env.E2E_DISPATCH_MODEL_KEY?.trim();
    test.skip(
      !provider || !modelName || !modelKey,
      "真实模型凭据未注入(E2E_DISPATCH_MODEL_PROVIDER/MODEL/KEY),跳过到点触达用例",
    );
    test.setTimeout(360_000);
    const agentName = await bootstrapPublishedAgent(page, adminUsername);

    // 真模型配置:供应商选项文案以配置页实值为准
    await page.goto("/admin/model-configs");
    await page.getByRole("button", { name: "新建模型配置" }).click();
    await page.getByLabel("配置名称").fill(`e2e-real-${agentName}`);
    await page
      .getByLabel("供应商类型")
      .selectOption({ label: provider as string });
    await page.getByLabel("模型名称").fill(modelName as string);
    await page.getByLabel("模型 API Key").fill(modelKey as string);
    await page.getByRole("button", { name: "保存", exact: true }).click();
    await expect(
      page.getByRole("button", { name: new RegExp(`e2e-real-${agentName}`) }),
    ).toBeVisible();

    // 到点触达:一次性投送于 2 分钟后触发,greet 内容自携可辨识文案
    const contentText = `e2e-触达-${uniqueUsername().slice(-8)}`;
    await page.goto("/admin");
    await page
      .getByTestId("agent-list")
      .getByRole("button", { name: new RegExp(agentName) })
      .click();
    await page.getByRole("button", { name: "新建投送" }).click();
    await page.getByLabel("重复方式").selectOption({ label: "仅一次" });
    await page.getByLabel("具体时间").fill(localDatetimeAfterMinutes(2));
    await page.getByLabel("动作").selectOption({ label: "主动开口" });
    await page.getByLabel("内容").fill(contentText);
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "创建并启用" })
      .click();
    await expect(
      page
        .getByTestId("dispatch-section")
        .locator("li", { hasText: contentText }),
    ).toBeVisible();

    // 用户建会话(开通注册);定时触达由框架自动建会话承载,到点后重进
    // 该 agent 会话(最近会话即定时会话)核对主动开口内容
    await page.context().clearCookies();
    const userUsername = uniqueUsername();
    const userPassword = "e2e-User-Password-1";
    await registerViaUI(page, userUsername, userPassword);
    await page.goto("/workbench");
    await page.getByRole("option", { name: new RegExp(agentName) }).click();
    await expect(page.getByRole("textbox").first()).toBeVisible();

    // 等过触发时刻(+缓冲)后重进会话,断言触达内容在场
    await page.waitForTimeout(3 * 60_000);
    await page.goto("/workbench");
    await page.getByRole("option", { name: new RegExp(agentName) }).click();
    await expect(page.getByText(contentText).first()).toBeVisible({
      timeout: 120_000,
    });
  });
});

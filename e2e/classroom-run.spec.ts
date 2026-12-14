/**
 * 我的课堂代码运行 e2e(AXY-38 运行关键旅程):真依赖自托管 Piston
 * (ADR-0043,仅内网)。环境门控:beforeAll 探活 PISTON_URL 且 python
 * 运行时就位,失败即整组跳过并登记;可达则真跑。覆盖:运行成功 stdout、
 * 运行态单飞(慢响应窗口经 route 拦截于服务端侧放大,请求仍达真
 * Piston)、语法错误走 stderr 归完成态、超 10 秒终止呈超时文案、快照
 * 执行(内容未落库仍可运行)。收尾负断言三来源经 helpers/console。
 */
import { expect, test, type Page } from "@playwright/test";

import {
  createCode,
  editorContent,
  isCodePut,
  registerAndOpenClassroom,
} from "./helpers/classroom";
import { attachIssueCollector } from "./helpers/console";

const PISTON_URL = process.env.PISTON_URL ?? "http://127.0.0.1:2000";
/** 运行端点(URL 结尾锚,避免误伤同前缀路径)。 */
const RUN_ENDPOINT = /\/api\/classroom\/run$/;

test.beforeAll(async () => {
  let ready = false;
  try {
    const response = await fetch(`${PISTON_URL}/api/v2/runtimes`);
    if (response.ok) {
      const runtimes = (await response.json()) as Array<{ language: string }>;
      ready = runtimes.some((runtime) => runtime.language === "python");
    }
  } catch {
    ready = false;
  }
  test.skip(
    !ready,
    `自托管 Piston(${PISTON_URL})不可达或缺 python 运行时,运行关键旅程跳过并登记`,
  );
});

/** 新建一份并写入代码内容(运行用例公共前置)。 */
async function createCodeWithContent(
  page: Page,
  name: string,
  content: string,
): Promise<void> {
  await createCode(page, name);
  await editorContent(page).fill(content);
}

test.describe("AXY-38 课堂代码运行", () => {
  test("Python 代码运行 → 输出面板呈 stdout,无技术失败标记", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "运行份", 'print("hello axy38")');

    await page.getByTestId("draft-run-button").click();

    await expect(page.getByTestId("run-output-panel")).toBeVisible();
    await expect(page.getByTestId("run-stdout")).toContainText("hello axy38");
    await expect(page.getByTestId("run-error-marker")).toHaveCount(0);
    await expect(page.getByTestId("draft-error-marker")).toHaveCount(0);
    guard.expectClean();
  });

  test("运行期间按钮呈运行态并禁用,完成后恢复并呈结果", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "单飞份", 'print("single flight")');

    // 慢响应窗口:人为延迟只在 route 拦截的服务端侧,请求仍达真 Piston
    await page.route(RUN_ENDPOINT, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fulfill({ response: await route.fetch() });
    });

    const runButton = page.getByTestId("draft-run-button");
    await runButton.click();
    await expect(runButton).toHaveText("运行中");
    await expect(runButton).toBeDisabled();
    await expect(page.getByTestId("run-output-panel")).toContainText(
      "运行中…",
    );

    await expect(page.getByTestId("run-stdout")).toContainText("single flight");
    await expect(runButton).toHaveText("运行");
    await expect(runButton).toBeEnabled();
    guard.expectClean();
  });

  test("语法错误代码 → stderr 呈报错且归完成态,无技术失败标记", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "报错份", "print(");

    await page.getByTestId("draft-run-button").click();

    await expect(page.getByTestId("run-stderr")).toContainText("SyntaxError");
    await expect(page.getByTestId("run-status-message")).toHaveCount(0);
    await expect(page.getByTestId("run-error-marker")).toHaveCount(0);
    guard.expectClean();
  });

  test("死循环超 10 秒 → 终态呈运行超时文案,无输出残留", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "超时份", "while True:\n    pass");

    await page.getByTestId("draft-run-button").click();

    // Piston 真实击杀在 10 秒,断言等待窗须大于运行时长(默认 5s 不够)
    await expect(page.getByTestId("run-status-message")).toContainText(
      "运行超时",
      { timeout: 15_000 },
    );
    await expect(page.getByTestId("run-stdout")).toHaveCount(0);
    await expect(page.getByTestId("run-stderr")).toHaveCount(0);
    guard.expectClean();
  });

  test("快照执行:内容未保存(无 PUT)仍按编辑器当前内容运行", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCode(page, "快照份");

    let putCount = 0;
    page.on("request", (req) => {
      if (isCodePut(req.url()) && req.method() === "PUT") {
        putCount += 1;
      }
    });

    await editorContent(page).fill('print("snapshot")');
    await page.getByTestId("draft-run-button").click();
    await expect(page.getByTestId("run-stdout")).toContainText("snapshot");
    expect(putCount).toBe(0);
    guard.expectClean();
  });
});

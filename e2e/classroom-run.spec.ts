/**
 * 我的课堂交互运行 e2e(AXY-42 交互关键旅程,D-11 单入口统一通道):
 * 真依赖自托管 Piston(ADR-0043/0044,仅内网)。环境门控:beforeAll 探活
 * PISTON_URL 且 python 运行时就位,失败即整组跳过并登记;可达则真跑。
 * 覆盖:运行成功输出经交错呈现(stdout 批次)、运行中输入提交与输出继续、
 * 结束后输入入口停用、语法错误走 stderr 条目、超 10 秒 CPU 上限呈超时、
 * 运行阶段重跑=终止旧会话并重置呈现、切换弹窗终止处置。收尾负断言三来
 * 源经 helpers/console。
 */
import { expect, test, type Page } from "@playwright/test";

import {
  createCode,
  editorContent,
  registerAndOpenClassroom,
} from "./helpers/classroom";
import { attachIssueCollector } from "./helpers/console";

const PISTON_URL = process.env.PISTON_URL ?? "http://127.0.0.1:2000";

// 交互旅程含多次 10 秒级容忍窗(等待提示/CPU 上限),整体预算提到 60s
test.setTimeout(60_000);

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
    `自托管 Piston(${PISTON_URL})不可达或缺 python 运行时,交互关键旅程跳过并登记`,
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

test.describe("AXY-42 课堂交互运行", () => {
  test("运行成功:输出批次经交错呈现,无技术失败标记", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "交互份", 'print("hello axy42")');

    await page.getByTestId("draft-run-button").click();

    await expect(page.getByTestId("run-output-panel")).toBeVisible();
    await expect(page.getByTestId("run-transcript")).toContainText(
      "hello axy42",
    );
    await expect(page.getByTestId("run-error-marker")).toHaveCount(0);
    await expect(page.getByTestId("draft-error-marker")).toHaveCount(0);
    guard.expectClean();
  });

  test("运行中输入提交:回显与后续输出继续,结束后输入入口停用", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    // 单行程序避开 CodeMirror fill 的换行折行;读入一行并原样带回输出
    await createCodeWithContent(page, "输入份", 'print("hi", input())');

    await page.getByTestId("draft-run-button").click();

    // 等待输入:呈现级提示由桥接事件流推导(空闲间隙)
    await expect(page.getByTestId("run-awaiting")).toBeVisible({
      timeout: 10_000,
    });
    await page.getByTestId("run-interactive-input").fill("小明");
    await page.getByTestId("run-interactive-submit").click();

    await expect(page.getByTestId("transcript-input")).toContainText("小明");
    await expect(page.getByTestId("run-transcript")).toContainText("hi 小明");

    // 程序结束:输入入口停用
    await expect(page.getByTestId("run-interactive-input")).toHaveCount(0, {
      timeout: 10_000,
    });
    guard.expectClean();
  });

  test("语法错误代码 → stderr 条目呈报错,无技术失败标记", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "报错份", "print(");

    await page.getByTestId("draft-run-button").click();

    // stderr 分块送达呈多条目,容器级断言收口
    await expect(page.getByTestId("run-transcript")).toContainText(
      "SyntaxError",
      { timeout: 10_000 },
    );
    await expect(page.getByTestId("run-error-marker")).toHaveCount(0);
    guard.expectClean();
  });

  test("死循环超 10 秒 CPU 上限 → 终态呈运行超时文案", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "超时份", "while True:\n    pass");

    await page.getByTestId("draft-run-button").click();

    // run_cpu_time=10000 承载 10 秒累计执行上限(ADR-0043),引擎 SIGKILL 后
    // exit 事件归超时;断言等待窗须大于运行时长
    await expect(page.getByTestId("run-status-message")).toContainText(
      "运行超时",
      { timeout: 20_000 },
    );
    guard.expectClean();
  });

  test("运行阶段重跑:终止旧会话,交错呈现重置且新输出呈现", async ({ page }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "重跑份", "input()");

    await page.getByTestId("draft-run-button").click();
    await expect(page.getByTestId("run-awaiting")).toBeVisible({
      timeout: 10_000,
    });

    // 覆盖式重跑(BR-09):改写内容再次发起,旧会话终止、新会话承载
    await editorContent(page).fill('print("second run")');
    await page.getByTestId("draft-run-button").click();

    await expect(page.getByTestId("run-awaiting")).toHaveCount(0);
    await expect(page.getByTestId("run-transcript")).toContainText(
      "second run",
      { timeout: 10_000 },
    );
    guard.expectClean();
  });

  test("运行阶段切换代码份:弹窗提醒终止处置,确认后终止并完成切换", async ({
    page,
  }) => {
    const guard = attachIssueCollector(page);
    await registerAndOpenClassroom(page);
    await createCodeWithContent(page, "甲份", "input()");
    await createCode(page, "乙份");

    // 回到甲份并发起交互运行
    await page.getByRole("option", { name: "甲份" }).click();
    await editorContent(page).fill("input()");
    await page.getByTestId("draft-run-button").click();
    await expect(page.getByTestId("run-awaiting")).toBeVisible({
      timeout: 10_000,
    });

    // 运行阶段切换(C-08):弹窗提醒,确认终止并继续
    await page.getByRole("option", { name: "乙份" }).click();
    await expect(page.getByTestId("terminate-confirm")).toBeVisible();
    await page.getByTestId("terminate-confirm").click();

    // 切换完成且终止落已终止记录,呈现已终止文案
    await expect(page.getByTestId("run-status-message")).toContainText(
      "运行已终止",
      { timeout: 10_000 },
    );
    guard.expectClean();
  });
});

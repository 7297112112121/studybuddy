/**
 * 课表日程 e2e(AXY-63):新建弹窗分类栏默认普通日程/切课表两种创建方式;
 * 手动录入整学期重复生成、按周跨周展示;课程编辑/删除整门生效(确认提示
 * 全部周次);PDF 上传失败就地字段提示且弹窗保持打开。
 */
import { expect, test, type Page } from "@playwright/test";

import { E2E_PASSWORD, registerViaUI, uniqueUsername } from "./helpers/auth";
import { weekBlock } from "./helpers/calendar";

/** 固定周一锚点(2027-03-01 为周一,避开实时今日读域干扰)。 */
const FIRST_MONDAY = "2027-03-01";
const WEEK_TWO_MONDAY = "2027-03-08";
const WEEK_SEVENTEEN_MONDAY = "2027-06-21";

async function registerAndOpenWeek(page: Page, monday: string): Promise<void> {
  await registerViaUI(page, uniqueUsername(), E2E_PASSWORD);
  await page.goto(`/calendar?week=${monday}`);
  await expect(page).toHaveURL(/\/calendar/);
}

test.describe("AXY-63 日程课表", () => {
  test("新建弹窗默认普通日程;切课表手动录入生成整学期重复课程日程;跨周可见与第 17 周不出现", async ({
    page,
  }) => {
    await registerAndOpenWeek(page, FIRST_MONDAY);

    await page.getByRole("button", { name: "新建日程" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // 默认普通日程分类:事项字段在场
    await expect(dialog.getByLabel("事项")).toBeVisible();

    await dialog.getByRole("tab", { name: "课表" }).click();
    await expect(
      dialog.getByRole("tab", { name: "上传 PDF 课表" }),
    ).toBeVisible();
    await dialog.getByRole("tab", { name: "手动输入" }).click();

    await dialog.getByLabel("课程名").fill("高等数学");
    await dialog.getByLabel("地点/老师").fill("场地:A101 教师:张三");
    await dialog.getByLabel("上课日").selectOption("3");
    await dialog.getByLabel("开始时间").fill("08:00");
    await dialog.getByLabel("结束时间").fill("09:40");
    await dialog.getByLabel("开始周").fill("1");
    await dialog.getByLabel("结束周").fill("16");
    await dialog.getByLabel("第 1 周周一").fill(FIRST_MONDAY);
    await dialog.getByRole("button", { name: "添加课程" }).click();
    await expect(dialog).toHaveCount(0);

    // 第 1 周与第 2 周均可见课程日程(整学期重复生成)
    await expect(weekBlock(page, "高等数学")).toBeVisible();
    await page.goto(`/calendar?week=${WEEK_TWO_MONDAY}`);
    await expect(weekBlock(page, "高等数学")).toBeVisible();

    // 第 17 周(1-16 周之外)不出现
    await page.goto(`/calendar?week=${WEEK_SEVENTEEN_MONDAY}`);
    await expect(weekBlock(page, "高等数学")).toHaveCount(0);
  });

  test("课程日程编辑整门更新:无周几/周次字段,保存后其他周次同步反映", async ({
    page,
  }) => {
    await registerAndOpenWeek(page, FIRST_MONDAY);
    await page.getByRole("button", { name: "新建日程" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("tab", { name: "课表" }).click();
    await dialog.getByRole("tab", { name: "手动输入" }).click();
    await dialog.getByLabel("课程名").fill("离散数学");
    await dialog.getByLabel("上课日").selectOption("1");
    await dialog.getByLabel("开始时间").fill("10:00");
    await dialog.getByLabel("结束时间").fill("11:40");
    await dialog.getByLabel("开始周").fill("1");
    await dialog.getByLabel("结束周").fill("8");
    await dialog.getByLabel("第 1 周周一").fill(FIRST_MONDAY);
    await dialog.getByRole("button", { name: "添加课程" }).click();
    await expect(dialog).toHaveCount(0);

    await weekBlock(page, "离散数学").click();
    const editDialog = page.getByRole("dialog");
    await expect(editDialog).toBeVisible();
    await expect(editDialog.getByLabel("上课日")).toHaveCount(0);
    await expect(editDialog.getByLabel("开始周")).toHaveCount(0);
    await editDialog.getByLabel("事项").fill("离散数学冲刺");
    await editDialog.getByRole("button", { name: "保存" }).click();
    await expect(editDialog).toHaveCount(0);
    await expect(weekBlock(page, "离散数学冲刺")).toBeVisible();

    await page.goto(`/calendar?week=${WEEK_TWO_MONDAY}`);
    await expect(weekBlock(page, "离散数学冲刺")).toBeVisible();
  });

  test("课程删除提示全部周次并整门删除,所有周次消失", async ({ page }) => {
    await registerAndOpenWeek(page, FIRST_MONDAY);
    await page.getByRole("button", { name: "新建日程" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("tab", { name: "课表" }).click();
    await dialog.getByRole("tab", { name: "手动输入" }).click();
    await dialog.getByLabel("课程名").fill("线性代数");
    await dialog.getByLabel("上课日").selectOption("2");
    await dialog.getByLabel("开始时间").fill("14:00");
    await dialog.getByLabel("结束时间").fill("15:40");
    await dialog.getByLabel("开始周").fill("1");
    await dialog.getByLabel("结束周").fill("4");
    await dialog.getByLabel("第 1 周周一").fill(FIRST_MONDAY);
    await dialog.getByRole("button", { name: "添加课程" }).click();
    await expect(dialog).toHaveCount(0);

    await weekBlock(page, "线性代数").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "删除" })
      .click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toBeVisible();
    await expect(
      confirm.getByText("该课程的全部周次日程都将被删除"),
    ).toBeVisible();
    await confirm.getByRole("button", { name: "删除" }).click();
    await expect(confirm).toHaveCount(0);
    await expect(weekBlock(page, "线性代数")).toHaveCount(0);

    await page.goto(`/calendar?week=${WEEK_TWO_MONDAY}`);
    await expect(weekBlock(page, "线性代数")).toHaveCount(0);
  });

  test("PDF 上传无法识别:弹窗保持打开并就地提示可重选文件", async ({
    page,
  }) => {
    await registerAndOpenWeek(page, FIRST_MONDAY);
    await page.getByRole("button", { name: "新建日程" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("tab", { name: "课表" }).click();
    await expect(
      dialog.getByRole("tab", { name: "上传 PDF 课表" }),
    ).toBeVisible();

    await dialog
      .locator("#calendar-timetable-pdf-first-monday")
      .fill(FIRST_MONDAY);
    await dialog.locator("#calendar-timetable-pdf-file").setInputFiles({
      name: "broken.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\nbroken"),
    });
    await dialog.getByRole("button", { name: "上传并生成" }).click();
    await expect(
      dialog.getByText("无法识别课表 PDF，请确认文件为教务系统导出的课表"),
    ).toBeVisible();
    await expect(dialog).toBeVisible();
  });
});

/**
 * 课堂代码 AI 助手契约单测(AXY-39):重命名/删除/确认请求 wire 契约与
 * 事件词汇锁定。纯函数零桩直测(单元测试纪律);契约随设计期落盘即绿,
 * 行为级用例(映射/编排/端点)另行全红。
 */
import { describe, expect, it } from "vitest";

import {
  CLASSROOM_NAME_MAX,
  classroomCodeListItemSchema,
  classroomConfirmRequestCreateSchema,
  classroomConfirmRequestViewSchema,
  classroomDeleteQuerySchema,
  classroomCodeNameSchema,
  renameClassroomCodeInputSchema,
} from "@/feature/classroom/validation";
import {
  CLASSROOM_CHANGED_ACTIONS,
  CLASSROOM_CHANGED_EVENT,
  CLASSROOM_CHANGED_PART,
  CLASSROOM_DELETE_CONFIRM_EVENT,
  CLASSROOM_DELETE_CONFIRM_PART,
  classroomChangedDataSchema,
  classroomDeleteConfirmDataSchema,
} from "@/share/ai/classroom-events";

describe("课堂代码重命名契约(AXY-39)", () => {
  it("接受含合法名称的重命名入参", () => {
    const parsed = renameClassroomCodeInputSchema.safeParse({
      name: "排序练习",
    });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.name).toBe("排序练习");
  });

  it("名称规则复用新建同一真源:trim 后空串拒收", () => {
    const parsed = renameClassroomCodeInputSchema.safeParse({ name: "   " });
    expect(parsed.success).toBe(false);
    expect(parsed.success === false && parsed.error.issues[0].message).toBe(
      "classroom.error.nameRequired",
    );
  });

  it("名称上限与新建同源(50 字符)", () => {
    expect(
      renameClassroomCodeInputSchema.safeParse({
        name: "a".repeat(CLASSROOM_NAME_MAX),
      }).success,
    ).toBe(true);
    expect(
      renameClassroomCodeInputSchema.safeParse({
        name: "a".repeat(CLASSROOM_NAME_MAX + 1),
      }).success,
    ).toBe(false);
  });

  it("重命名出参复用列表项形态(id/name/language/updatedAt)", () => {
    expect(
      classroomCodeListItemSchema.safeParse({
        id: "c1",
        name: "改名",
        language: "python",
        updatedAt: "2026-12-16T00:00:00.000Z",
      }).success,
    ).toBe(true);
  });
});

describe("课堂代码删除确认契约(AXY-39)", () => {
  it("内网确认请求创建入参:codeId 与 userId 均必填", () => {
    expect(
      classroomConfirmRequestCreateSchema.safeParse({
        codeId: "c1",
        userId: "u1",
      }).success,
    ).toBe(true);
    expect(
      classroomConfirmRequestCreateSchema.safeParse({ codeId: "c1" }).success,
    ).toBe(false);
    expect(
      classroomConfirmRequestCreateSchema.safeParse({ userId: "u1" }).success,
    ).toBe(false);
  });

  it("确认请求出参:requestId/codeId/codeName 最小完备(卡片展示名称)", () => {
    expect(
      classroomConfirmRequestViewSchema.safeParse({
        requestId: "req-1",
        codeId: "c1",
        codeName: "冒泡排序",
      }).success,
    ).toBe(true);
    expect(
      classroomConfirmRequestViewSchema.safeParse({
        requestId: "req-1",
        codeId: "c1",
      }).success,
    ).toBe(false);
  });

  it("删除执行段确认 id 必填(永不裸删 BR-5,页面无删除通道 INV-C)", () => {
    expect(
      classroomDeleteQuerySchema.safeParse({ confirmRequestId: "req-1" })
        .success,
    ).toBe(true);
    expect(classroomDeleteQuerySchema.safeParse({}).success).toBe(false);
    expect(
      classroomDeleteQuerySchema.safeParse({ confirmRequestId: "" }).success,
    ).toBe(false);
  });

  it("名称界限常量与课堂域单一真源同源引用", () => {
    expect(classroomCodeNameSchema.safeParse(" 冒泡排序 ").success).toBe(true);
  });
});

describe("课堂代码 AI 事件契约(AXY-39)", () => {
  it("事件名锁定:classroom_changed / classroom_delete_confirm_requested", () => {
    expect(CLASSROOM_CHANGED_EVENT).toBe("classroom_changed");
    expect(CLASSROOM_DELETE_CONFIRM_EVENT).toBe(
      "classroom_delete_confirm_requested",
    );
  });

  it("data part 类型锁定(对齐 AI SDK UI message stream data- 前缀)", () => {
    expect(CLASSROOM_CHANGED_PART).toBe("data-classroom-changed");
    expect(CLASSROOM_DELETE_CONFIRM_PART).toBe("data-classroom-delete-confirm");
  });

  it("动作词汇四项:created/updated/renamed/deleted(语言切换归 updated)", () => {
    expect(CLASSROOM_CHANGED_ACTIONS).toEqual([
      "created",
      "updated",
      "renamed",
      "deleted",
    ]);
  });

  it("变更通知载荷最小集:action+codeId", () => {
    expect(
      classroomChangedDataSchema.safeParse({
        action: "renamed",
        codeId: "c1",
      }).success,
    ).toBe(true);
    expect(
      classroomChangedDataSchema.safeParse({ action: "renamed" }).success,
    ).toBe(false);
    expect(
      classroomChangedDataSchema.safeParse({ action: "moved", codeId: "c1" })
        .success,
    ).toBe(false);
  });

  it("确认卡片载荷最小完备:requestId/codeId/codeName", () => {
    expect(
      classroomDeleteConfirmDataSchema.safeParse({
        requestId: "req-1",
        codeId: "c1",
        codeName: "冒泡排序",
      }).success,
    ).toBe(true);
    expect(
      classroomDeleteConfirmDataSchema.safeParse({
        requestId: "req-1",
        codeId: "c1",
        codeName: "",
      }).success,
    ).toBe(false);
  });
});

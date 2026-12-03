/**
 * admin 域 wire 契约 schema 测试:请求 schema safeParse 成败与产出
 * (i18n 文案键断言),响应 schema 复验锚。schema 为已完成的契约产物,
 * 本文件预期全绿;python 链路行为测试归实现期红靶。
 */
import { describe, expect, it } from "vitest";

import {
  adminAgentCreateSchema,
  adminAgentUpdateSchema,
} from "@/app/api/admin/request";
import { adminAgentViewSchema } from "@/app/api/admin/response";
import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
} from "@/validation/admin";

describe("adminAgentCreateSchema", () => {
  it("接受合法入参并原样产出两字段", () => {
    const result = adminAgentCreateSchema.safeParse({
      name: "student-buddy",
      systemPrompt: "角色:大学生生活学习伙伴",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toEqual({
        name: "student-buddy",
        systemPrompt: "角色:大学生生活学习伙伴",
      });
    }
  });

  it("接受 name 与 systemPrompt 恰为上限", () => {
    const result = adminAgentCreateSchema.safeParse({
      name: "n".repeat(ADMIN_AGENT_NAME_MAX),
      systemPrompt: "p".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX),
    });
    expect(result.success).toBe(true);
  });

  it("拒绝 name 为空并产出必填文案键", () => {
    const result = adminAgentCreateSchema.safeParse({
      name: "",
      systemPrompt: "p",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["name"]);
      expect(result.error.issues[0]?.message).toBe("admin.error.nameRequired");
    }
  });

  it("拒绝 name 超上限一位并产出越界文案键", () => {
    const result = adminAgentCreateSchema.safeParse({
      name: "n".repeat(ADMIN_AGENT_NAME_MAX + 1),
      systemPrompt: "p",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("admin.error.nameTooLong");
    }
  });

  it("拒绝 systemPrompt 为空并产出必填文案键", () => {
    const result = adminAgentCreateSchema.safeParse({
      name: "n",
      systemPrompt: "",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["systemPrompt"]);
      expect(result.error.issues[0]?.message).toBe(
        "admin.error.promptRequired",
      );
    }
  });

  it("拒绝 systemPrompt 超上限一位并产出越界文案键", () => {
    const result = adminAgentCreateSchema.safeParse({
      name: "n",
      systemPrompt: "p".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX + 1),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("admin.error.promptTooLong");
    }
  });
});

describe("adminAgentUpdateSchema", () => {
  it("接受仅 name 的部分更新", () => {
    const result = adminAgentUpdateSchema.safeParse({ name: "n" });
    expect(result.success).toBe(true);
  });

  it("接受仅 systemPrompt 的部分更新", () => {
    const result = adminAgentUpdateSchema.safeParse({ systemPrompt: "p" });
    expect(result.success).toBe(true);
  });

  it("接受空对象(PATCH 全缺省语义)", () => {
    const result = adminAgentUpdateSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("拒绝 systemPrompt 超上限一位并产出越界文案键", () => {
    const result = adminAgentUpdateSchema.safeParse({
      systemPrompt: "p".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX + 1),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe("admin.error.promptTooLong");
    }
  });
});

describe("adminAgentViewSchema 复验锚(改动即有意变更,须同步本测试)", () => {
  it("复验合法管理视图(wire 形状锁定)", () => {
    const view = {
      id: "agent-1",
      name: "student-buddy",
      systemPrompt: "角色:大学生生活学习伙伴",
      createdAt: "2026-12-03T00:00:00.000Z",
      editable: true,
    };
    expect(adminAgentViewSchema.parse(view)).toEqual(view);
  });

  it("拒绝缺字段的视图载荷", () => {
    expect(
      adminAgentViewSchema.safeParse({
        id: "agent-1",
        name: "student-buddy",
      }).success,
    ).toBe(false);
  });
});

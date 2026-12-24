/**
 * model-config 域校验界限单测(归属单测轨):模型配置创建/更新请求界限
 * 与文案键、凭据类型注册表项契约、平台凭据引用清单出参锁定;wire 出参
 * 复验锚归 tests/unit/app/api 承接。
 */
import { describe, expect, it } from "vitest";
import type { z } from "zod";

import {
  MODEL_CONFIG_BASE_URL_MAX,
  MODEL_CONFIG_MODEL_MAX,
  MODEL_CONFIG_NAME_MAX,
  credentialTypeItemsSchema,
  modelConfigCreateSchema,
  modelConfigUpdateSchema,
  platformCredentialRefsSchema,
} from "@/feature/model-config/validation";

type ChatIssue = { path: PropertyKey[]; message: string };

/** 取 safeParse 失败 issues 的快捷断言(zod message 即 i18n key)。 */
function issuesOf(schema: z.ZodType, input: unknown) {
  const result = schema.safeParse(input);
  expect(result.success).toBe(false);
  return result.error!.issues;
}

/** 按「路径点串 + 文案键」精确匹配 issue 存在性。 */
function hasIssue(issues: ChatIssue[], path: string, message: string): boolean {
  return issues.some((i) => i.path.join(".") === path && i.message === message);
}

describe("credentialTypeItemsSchema(凭据类型注册表读锚)", () => {
  it("接受 type 与 title 注册表项并原样产出", () => {
    expect(
      credentialTypeItemsSchema.parse([{ type: "openai", title: "OpenAI" }]),
    ).toEqual([{ type: "openai", title: "OpenAI" }]);
  });

  it("拒绝缺 title 的注册表项(项形状两字段完整)", () => {
    expect(
      credentialTypeItemsSchema.safeParse([{ type: "openai" }]).success,
    ).toBe(false);
  });
});

describe("modelConfigCreateSchema(模型配置创建)", () => {
  const VALID_CONFIG = {
    name: "配置一",
    providerType: "openai",
    model: "gpt-x",
    apiKey: "sk-x",
    baseUrl: "https://api.example.com",
  };

  it("接受全量合法入参", () => {
    expect(modelConfigCreateSchema.safeParse(VALID_CONFIG).success).toBe(true);
  });

  it("接受缺可选 baseUrl", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        name: "配置一",
        providerType: "openai",
        model: "gpt-x",
        apiKey: "sk-x",
      }).success,
    ).toBe(true);
  });

  it("拒绝空 name 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      name: "",
    });
    expect(hasIssue(issues, "name", "admin.error.modelNameRequired")).toBe(
      true,
    );
  });

  it("接受恰为上限长度的 name", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        ...VALID_CONFIG,
        name: "a".repeat(MODEL_CONFIG_NAME_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 name 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      name: "a".repeat(MODEL_CONFIG_NAME_MAX + 1),
    });
    expect(hasIssue(issues, "name", "admin.error.modelNameTooLong")).toBe(true);
  });

  it("拒绝空 providerType 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      providerType: "",
    });
    expect(
      hasIssue(issues, "providerType", "admin.error.providerTypeRequired"),
    ).toBe(true);
  });

  it("拒绝空 model 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      model: "",
    });
    expect(hasIssue(issues, "model", "admin.error.modelRequired")).toBe(true);
  });

  it("接受恰为上限长度的 model", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        ...VALID_CONFIG,
        model: "a".repeat(MODEL_CONFIG_MODEL_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 model 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      model: "a".repeat(MODEL_CONFIG_MODEL_MAX + 1),
    });
    expect(hasIssue(issues, "model", "admin.error.modelTooLong")).toBe(true);
  });

  it("拒绝空 apiKey 并产出必填文案键(创建必填)", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      apiKey: "",
    });
    expect(hasIssue(issues, "apiKey", "admin.error.apiKeyRequired")).toBe(true);
  });

  it("接受恰为上限长度的 baseUrl", () => {
    expect(
      modelConfigCreateSchema.safeParse({
        ...VALID_CONFIG,
        baseUrl: "h".repeat(MODEL_CONFIG_BASE_URL_MAX),
      }).success,
    ).toBe(true);
  });

  it("拒绝超上限一位的 baseUrl 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigCreateSchema, {
      ...VALID_CONFIG,
      baseUrl: "h".repeat(MODEL_CONFIG_BASE_URL_MAX + 1),
    });
    expect(hasIssue(issues, "baseUrl", "admin.error.baseUrlTooLong")).toBe(
      true,
    );
  });
});

describe("modelConfigUpdateSchema(模型配置更新,全部可选)", () => {
  it("接受空对象(全字段可选)", () => {
    expect(modelConfigUpdateSchema.safeParse({}).success).toBe(true);
  });

  it("接受空 apiKey(空串=保留旧值,业务裁决)", () => {
    expect(modelConfigUpdateSchema.safeParse({ apiKey: "" }).success).toBe(
      true,
    );
  });

  it("接受全字段部分更新并原样产出", () => {
    expect(
      modelConfigUpdateSchema.parse({
        name: "配置一",
        providerType: "openai",
        model: "gpt-x",
        apiKey: "",
        baseUrl: "https://api.example.com",
      }),
    ).toEqual({
      name: "配置一",
      providerType: "openai",
      model: "gpt-x",
      apiKey: "",
      baseUrl: "https://api.example.com",
    });
  });

  it("拒绝空 name 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, { name: "" });
    expect(hasIssue(issues, "name", "admin.error.modelNameRequired")).toBe(
      true,
    );
  });

  it("拒绝超上限一位的 name 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, {
      name: "a".repeat(MODEL_CONFIG_NAME_MAX + 1),
    });
    expect(hasIssue(issues, "name", "admin.error.modelNameTooLong")).toBe(true);
  });

  it("拒绝空 providerType 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, { providerType: "" });
    expect(
      hasIssue(issues, "providerType", "admin.error.providerTypeRequired"),
    ).toBe(true);
  });

  it("拒绝空 model 并产出必填文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, { model: "" });
    expect(hasIssue(issues, "model", "admin.error.modelRequired")).toBe(true);
  });

  it("拒绝超上限一位的 model 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, {
      model: "a".repeat(MODEL_CONFIG_MODEL_MAX + 1),
    });
    expect(hasIssue(issues, "model", "admin.error.modelTooLong")).toBe(true);
  });

  it("拒绝超上限一位的 baseUrl 并产出越界文案键", () => {
    const issues = issuesOf(modelConfigUpdateSchema, {
      baseUrl: "h".repeat(MODEL_CONFIG_BASE_URL_MAX + 1),
    });
    expect(hasIssue(issues, "baseUrl", "admin.error.baseUrlTooLong")).toBe(
      true,
    );
  });
});

describe("platformCredentialRefsSchema(平台凭据引用清单)", () => {
  it("接受属主+凭据引用清单并原样产出", () => {
    expect(
      platformCredentialRefsSchema.parse({
        refs: [{ ownerId: "u-1", credentialId: "c-1" }],
      }),
    ).toEqual({ refs: [{ ownerId: "u-1", credentialId: "c-1" }] });
  });

  it("拒绝缺 credentialId 的引用项", () => {
    expect(
      platformCredentialRefsSchema.safeParse({ refs: [{ ownerId: "u-1" }] })
        .success,
    ).toBe(false);
  });

  it("拒绝缺 refs", () => {
    expect(platformCredentialRefsSchema.safeParse({}).success).toBe(false);
  });
});

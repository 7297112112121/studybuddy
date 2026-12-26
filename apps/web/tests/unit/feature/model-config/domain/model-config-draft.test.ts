/**
 * admin 模型配置草稿提交门单测(invalidModelConfigDraftKeys)。
 */
import { describe, expect, it } from "vitest";

import {
  invalidModelConfigDraftKeys,
  type ModelConfigDraft,
} from "@/feature/model-config/domain/model-config-draft";

const VALID_DRAFT: ModelConfigDraft = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "sk-xxx",
  baseUrl: "",
  contextLimit: "",
};

describe("invalidModelConfigDraftKeys 模型配置草稿提交门", () => {
  it("全齐稿isNew:无拦截键", () => {
    expect(invalidModelConfigDraftKeys(VALID_DRAFT, true)).toEqual([]);
  });

  it("编辑态 apiKey 留空 = 保留旧值,不拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, apiKey: "" }, false),
    ).toEqual([]);
  });

  it("新建态 apiKey 留空拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, apiKey: "" }, true),
    ).toEqual(["apiKey"]);
  });

  it("apiKey 纯空白等同留空", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, apiKey: "   " }, true),
    ).toEqual(["apiKey"]);
  });

  it("name 纯空白拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, name: "  " }, true),
    ).toEqual(["name"]);
  });

  it("providerType 缺失拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, providerType: "" }, true),
    ).toEqual(["providerType"]);
  });

  it("model 纯空白拦截", () => {
    expect(
      invalidModelConfigDraftKeys({ ...VALID_DRAFT, model: " " }, true),
    ).toEqual(["model"]);
  });

  it("全空稿按声明顺序逐项拦截", () => {
    const blank: ModelConfigDraft = {
      id: "cfg-1",
      name: "",
      providerType: "",
      model: "",
      apiKey: "",
      baseUrl: "",
      contextLimit: "",
    };
    expect(invalidModelConfigDraftKeys(blank, true)).toEqual([
      "name",
      "providerType",
      "model",
      "apiKey",
    ]);
    expect(invalidModelConfigDraftKeys(blank, false)).toEqual([
      "name",
      "providerType",
      "model",
    ]);
  });
});

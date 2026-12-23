/**
 * 预定义域更新判定纯计算单测(feature/preset-agent/domain/preset-update):
 * 定义显式提供字段与实例当前配置一致性判定(BR-01/C-01),覆盖提供/省略
 * 字段与 chatConfig 深比;场景 S-02/S-03/S-06。
 */
import { describe, expect, it } from "vitest";

import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import { isPresetDefinitionInSync } from "@/feature/preset-agent/domain/preset-update";

const chatConfig = AGENT_CHAT_CONFIG_DEFAULTS;

const DEFINITION = {
  presetId: "helper-agent",
  name: "作业批改助手",
  description: "系统预定义作业批改助手",
  systemPrompt: "定义提示词",
  chatConfig,
};

const INSTANCE = {
  name: "作业批改助手",
  systemPrompt: "定义提示词",
  chatConfig,
};

describe("isPresetDefinitionInSync 更新判定", () => {
  it("定义提供字段与实例当前配置全等时判定一致", () => {
    expect(isPresetDefinitionInSync(DEFINITION, INSTANCE)).toBe(true);
  });

  it("名称不同判定不一致", () => {
    expect(
      isPresetDefinitionInSync(DEFINITION, {
        ...INSTANCE,
        name: "管理员改过的名称",
      }),
    ).toBe(false);
  });

  it("定义提供 systemPrompt 与实例不同判定不一致", () => {
    expect(
      isPresetDefinitionInSync(DEFINITION, {
        ...INSTANCE,
        systemPrompt: "管理员改过的提示词",
      }),
    ).toBe(false);
  });

  it("定义提供 chatConfig 与实例存在嵌套差异判定不一致", () => {
    expect(
      isPresetDefinitionInSync(DEFINITION, {
        ...INSTANCE,
        chatConfig: {
          ...chatConfig,
          contextConfig: { ...chatConfig.contextConfig, triggerRatio: 0.5 },
        },
      }),
    ).toBe(false);
  });

  it("chatConfig 同值但对象键序不同仍判定一致(深比)", () => {
    const reordered = {
      inviteConfig: chatConfig.inviteConfig,
      reactConfig: chatConfig.reactConfig,
      contextConfig: chatConfig.contextConfig,
    };
    expect(
      isPresetDefinitionInSync(
        { ...DEFINITION, chatConfig: reordered },
        INSTANCE,
      ),
    ).toBe(true);
  });

  it("定义省略 systemPrompt 时实例提示词不参与比对", () => {
    const definitionWithoutPrompt = {
      presetId: "helper-agent",
      name: "作业批改助手",
      description: "说明",
    };
    expect(
      isPresetDefinitionInSync(definitionWithoutPrompt, {
        ...INSTANCE,
        systemPrompt: "任意当前提示词",
      }),
    ).toBe(true);
  });

  it("定义省略 chatConfig 时实例对话配置不参与比对", () => {
    const definitionWithoutChat = {
      presetId: "helper-agent",
      name: "作业批改助手",
      description: "说明",
      systemPrompt: "定义提示词",
    };
    expect(
      isPresetDefinitionInSync(definitionWithoutChat, {
        ...INSTANCE,
        chatConfig: {
          ...chatConfig,
          reactConfig: { ...chatConfig.reactConfig, maxIters: 99 },
        },
      }),
    ).toBe(true);
  });
});

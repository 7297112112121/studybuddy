/**
 * agent 配置表单测试(纯展示):基础/调优字段呈现与整对象上抛、修改字段
 * 高亮自证、高危折叠区确认展开与恢复默认;真实链路归接口轨与 e2e 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentConfigForm from "@/features/admin/components/AgentConfigForm";
import type { AdminAgentView } from "@/app/api/admin/response";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/features/admin/utils";
import adminMessages from "@/locales/zh-CN/admin.json";

afterEach(cleanup);

const DRAFT: AdminAgentView = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "提示词原文",
  createdAt: "2026-12-01T10:00:00",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
};

const MODEL_CONFIGS = [
  {
    id: "cfg-1",
    name: "deepseek-主力",
    providerType: "deepseek_credential",
    model: "deepseek-chat",
    credentialId: "cred-1",
    baseUrl: null,
    createdAt: "2026-12-07T10:00:00",
    updatedAt: "2026-12-07T10:00:00",
  },
];

function renderForm(
  overrides: Partial<Parameters<typeof AgentConfigForm>[0]> = {},
) {
  const onDraftChange = vi.fn();
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AgentConfigForm
        draft={DRAFT}
        modelConfigs={MODEL_CONFIGS}
        modifiedFields={new Set<string>()}
        fieldErrors={new Set<string>()}
        disabled={false}
        onDraftChange={onDraftChange}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
  return onDraftChange;
}

describe("AgentConfigForm 配置表单", () => {
  it("基础与调优字段呈现:名称值与调优标签在场", () => {
    renderForm();

    expect((screen.getByLabelText("名称") as HTMLInputElement).value).toBe(
      "示例 agent 甲",
    );
    expect(screen.getByText("调优配置")).toBeDefined();
    expect(screen.getByLabelText("最大推理迭代")).toBeDefined();
    expect(screen.getByLabelText("工具结果截断上限")).toBeDefined();
    expect(screen.getByLabelText("允许 Agent 自助压缩")).toBeDefined();
  });

  it("修改字段高亮自证:modifiedFields 含 systemPrompt 时描边主色", () => {
    renderForm({ modifiedFields: new Set(["systemPrompt"]) });

    expect(
      (screen.getByLabelText("系统提示词") as HTMLTextAreaElement).className,
    ).toContain("border-primary");
  });

  it("编辑名称经整对象上抛,其余字段保持原值", () => {
    const onDraftChange = renderForm();

    fireEvent.change(screen.getByLabelText("名称"), {
      target: { value: "新名" },
    });

    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.name).toBe("新名");
    expect(next.systemPrompt).toBe(DRAFT.systemPrompt);
    expect(next.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });

  it("调优数值编辑归位所属组:maxIters 写回 reactConfig", () => {
    const onDraftChange = renderForm();

    fireEvent.change(screen.getByLabelText("最大推理迭代"), {
      target: { value: "30" },
    });

    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.chatConfig?.reactConfig.maxIters).toBe(30);
    expect(next.chatConfig?.contextConfig).toEqual(
      AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
    );
  });

  it("字段错误就地呈现:fieldErrors 含 name 显示必填文案", () => {
    renderForm({ fieldErrors: new Set(["name"]) });

    expect(screen.getByText("请填写 agent 名称")).toBeDefined();
  });

  it("绑定模型下拉:清单项入选项,未选拦截呈现必选文案", () => {
    renderForm({ fieldErrors: new Set(["modelConfigId"]) });

    const select = screen.getByLabelText("绑定模型") as HTMLSelectElement;
    expect(select.value).toBe("");
    expect(
      Array.from(select.options).some((option) => option.value === "cfg-1"),
    ).toBe(true);
    expect(screen.getByText("请选择绑定模型")).toBeDefined();
  });

  it("改选绑定模型经整对象上抛", () => {
    const onDraftChange = renderForm();

    fireEvent.change(screen.getByLabelText("绑定模型"), {
      target: { value: "cfg-1" },
    });

    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.modelConfigId).toBe("cfg-1");
    expect(next.name).toBe(DRAFT.name);
  });

  it("高危折叠区默认收起:比例字段不可见", () => {
    renderForm();

    expect(screen.queryByLabelText("压缩触发比例")).toBeNull();
    expect(screen.getByText("高级配置(高危)")).toBeDefined();
  });

  it("首次展开需经警示确认层,确认后高危字段可见", () => {
    renderForm();

    fireEvent.click(screen.getByText("高级配置(高危)"));
    expect(screen.getByText("展开高危配置?")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "我已了解,展开编辑" }));

    expect(screen.getByLabelText("压缩触发比例")).toBeDefined();
    // 触发与保留比例共用同一条界限提示,断言在场即可
    expect(
      screen.getAllByText("允许范围大于 0 且不超过 0.9").length,
    ).toBeGreaterThan(0);
  });

  it("展开后恢复默认:高危组整组回框架默认值上抛", () => {
    const onDraftChange = vi.fn();
    const edited: AdminAgentView = {
      ...DRAFT,
      chatConfig: {
        ...AGENT_CHAT_CONFIG_DEFAULTS,
        contextConfig: {
          ...AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
          triggerRatio: 0.5,
        },
      },
    };
    render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ admin: adminMessages }}
      >
        <AgentConfigForm
          draft={edited}
          modelConfigs={MODEL_CONFIGS}
          modifiedFields={new Set<string>()}
          fieldErrors={new Set<string>()}
          disabled={false}
          onDraftChange={onDraftChange}
        />
      </NextIntlClientProvider>,
    );
    fireEvent.click(screen.getByText("高级配置(高危)"));
    fireEvent.click(screen.getByRole("button", { name: "我已了解,展开编辑" }));

    fireEvent.click(screen.getByText("恢复框架默认"));

    const next = onDraftChange.mock.calls.at(-1)?.[0] as AdminAgentView;
    expect(next.chatConfig?.contextConfig.triggerRatio).toBe(0.8);
    expect(next.chatConfig?.reactConfig.stopOnReject).toBe(false);
  });
});

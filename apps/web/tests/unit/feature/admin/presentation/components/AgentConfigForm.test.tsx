/**
 * agent 配置表单测试(纯展示):基础/调优字段呈现与整对象上抛、修改字段
 * 高亮自证、高危折叠区确认展开与恢复默认;真实链路归接口轨与 e2e 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentConfigForm from "@/feature/admin/presentation/components/AgentConfigForm";
import type { AdminAgentView } from "@/feature/admin/validation";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import adminMessages from "@/share/locales/zh-CN/admin.json";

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
    contextLimit: null,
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
        tools={[]}
        agentToolIds={new Set<string>()}
        modifiedFields={new Set<string>()}
        fieldErrors={new Set<string>()}
        disabled={false}
        onDraftChange={onDraftChange}
        onToggleTool={vi.fn()}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
  return onDraftChange;
}

describe("AgentConfigForm 配置表单", () => {
  it("组级勾选展开为整组成员勾选(经 onToggleTool 逐成员上抛)", () => {
    const groupToolA = {
      id: "tool-1",
      category: "internal" as const,
      key: "calendar_query",
      name: "日历查询",
      description: "",
      enabled: true,
      toolGroupKey: "calendar_crud",
      isTeamDeveloped: true,
      connectionConfig: null,
      hasCredential: false,
      createdAt: "2026-12-12T10:00:00",
      updatedAt: "2026-12-12T10:00:00",
    };
    const groupToolB = {
      ...groupToolA,
      id: "tool-2",
      key: "calendar_create",
      name: "日历新增",
    };
    const looseTool = {
      ...groupToolA,
      id: "tool-9",
      key: null,
      name: "代码运行器",
      toolGroupKey: null,
      category: "mcp" as const,
      isTeamDeveloped: false,
    };
    const onToggleTool = vi.fn();
    render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ admin: adminMessages }}
      >
        <AgentConfigForm
          draft={DRAFT}
          modelConfigs={MODEL_CONFIGS}
          tools={[groupToolA, groupToolB, looseTool]}
          agentToolIds={new Set<string>()}
          modifiedFields={new Set<string>()}
          fieldErrors={new Set<string>()}
          disabled={false}
          onDraftChange={vi.fn()}
          onToggleTool={onToggleTool}
        />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /日程管理/ }));

    const calls = onToggleTool.mock.calls as Array<[string, boolean]>;
    expect(calls.filter(([toolId]) => toolId !== "tool-9")).toEqual([
      ["tool-1", true],
      ["tool-2", true],
    ]);
    expect(calls.some(([toolId]) => toolId === "tool-9")).toBe(false);
  });

  it("组级取消勾选:整组成员逐一取消(非组成员不受影响)", () => {
    const groupToolA = {
      id: "tool-1",
      category: "internal" as const,
      key: "calendar_query",
      name: "日历查询",
      description: "",
      enabled: true,
      toolGroupKey: "calendar_crud",
      isTeamDeveloped: true,
      connectionConfig: null,
      hasCredential: false,
      createdAt: "2026-12-12T10:00:00",
      updatedAt: "2026-12-12T10:00:00",
    };
    const groupToolB = {
      ...groupToolA,
      id: "tool-2",
      key: "calendar_create",
      name: "日历新增",
    };
    const onToggleTool = vi.fn();
    render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ admin: adminMessages }}
      >
        <AgentConfigForm
          draft={DRAFT}
          modelConfigs={MODEL_CONFIGS}
          tools={[groupToolA, groupToolB]}
          agentToolIds={new Set(["tool-1", "tool-2"])}
          modifiedFields={new Set<string>()}
          fieldErrors={new Set<string>()}
          disabled={false}
          onDraftChange={vi.fn()}
          onToggleTool={onToggleTool}
        />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: /日程管理/ }));

    const calls = onToggleTool.mock.calls as Array<[string, boolean]>;
    expect(calls).toEqual([
      ["tool-1", false],
      ["tool-2", false],
    ]);
  });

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

  it("修改字段高亮自证:modifiedFields 含 name/modelConfigId/systemPrompt 时描边主色", () => {
    renderForm({
      modifiedFields: new Set(["name", "modelConfigId", "systemPrompt"]),
    });

    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).className.split(" "),
    ).toContain("border-primary");
    expect(
      (screen.getByLabelText("绑定模型") as HTMLSelectElement).className.split(
        " ",
      ),
    ).toContain("border-primary");
    expect(
      (
        screen.getByLabelText("系统提示词") as HTMLTextAreaElement
      ).className.split(" "),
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
    expect(select.selectedIndex).toBe(0);
    expect(
      Array.from(select.options).some((option) => option.value === "cfg-1"),
    ).toBe(true);
    expect(screen.getByText("请选择绑定模型")).toBeDefined();
  });

  it("已绑定模型:下拉选中对应配置项", () => {
    renderForm({
      draft: {
        ...DRAFT,
        modelConfigId: "cfg-1",
      },
    });

    const select = screen.getByLabelText("绑定模型") as HTMLSelectElement;
    expect(select.selectedIndex).toBe(1);
    expect(select.selectedOptions[0]?.value).toBe("cfg-1");
  });

  it("调优数值显示现值且 react 组字段展示 reactConfig 值", () => {
    renderForm();

    expect(
      (screen.getByLabelText("最大推理迭代") as HTMLInputElement).value,
    ).toBe("50");
    expect(
      (screen.getByLabelText("结构化输出宽限迭代") as HTMLInputElement).value,
    ).toBe("5");
  });

  it("修改数值字段高亮:modifiedFields 含 toolResultLimit 时描边主色", () => {
    renderForm({ modifiedFields: new Set(["toolResultLimit"]) });

    expect(
      (
        screen.getByLabelText("工具结果截断上限") as HTMLInputElement
      ).className.split(" "),
    ).toContain("border-primary");
  });

  it("系统提示词编辑经整对象上抛", () => {
    const onDraftChange = renderForm();

    fireEvent.change(screen.getByLabelText("系统提示词"), {
      target: { value: "改过的提示词" },
    });

    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.systemPrompt).toBe("改过的提示词");
    expect(next.name).toBe(DRAFT.name);
    expect(next.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });

  it("已保存借用文案回显:inviteDescription 非空受控显示", () => {
    renderForm({
      draft: {
        ...DRAFT,
        chatConfig: {
          ...AGENT_CHAT_CONFIG_DEFAULTS,
          inviteConfig: {
            invitable: true,
            inviteDescription: "已有借用说明",
          },
        },
      },
    });

    expect(
      (
        screen.getByPlaceholderText(
          "向主 Agent 展示的借用说明…",
        ) as HTMLTextAreaElement
      ).value,
    ).toBe("已有借用说明");
  });

  it("高危开关经表单上抛:stopOnReject 写回 reactConfig 且其余组保持", () => {
    const onDraftChange = renderForm();

    fireEvent.click(screen.getByText("高级配置(高危)"));
    fireEvent.click(screen.getByRole("button", { name: "我已了解,展开编辑" }));
    fireEvent.click(screen.getByLabelText("工具被拒即停"));

    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.chatConfig?.reactConfig.stopOnReject).toBe(true);
    expect(next.chatConfig?.reactConfig.interruptionMessage).toBe(
      AGENT_CHAT_CONFIG_DEFAULTS.reactConfig.interruptionMessage,
    );
    expect(next.chatConfig?.contextConfig).toEqual(
      AGENT_CHAT_CONFIG_DEFAULTS.contextConfig,
    );
    expect(next.name).toBe(DRAFT.name);
  });

  it("chatConfig 为 undefined:整表单渲染空", () => {
    const { container } = render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ admin: adminMessages }}
      >
        <AgentConfigForm
          draft={
            { ...DRAFT, chatConfig: undefined } as unknown as AdminAgentView
          }
          modelConfigs={MODEL_CONFIGS}
          tools={[]}
          agentToolIds={new Set<string>()}
          modifiedFields={new Set<string>()}
          fieldErrors={new Set<string>()}
          disabled={false}
          onDraftChange={vi.fn()}
          onToggleTool={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(container.firstChild).toBeNull();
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

  it("chatConfig 缺失:整表单渲染空", () => {
    const { container } = render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ admin: adminMessages }}
      >
        <AgentConfigForm
          draft={{ ...DRAFT, chatConfig: null } as unknown as AdminAgentView}
          modelConfigs={MODEL_CONFIGS}
          tools={[]}
          agentToolIds={new Set<string>()}
          modifiedFields={new Set<string>()}
          fieldErrors={new Set<string>()}
          disabled={false}
          onDraftChange={vi.fn()}
          onToggleTool={vi.fn()}
        />
      </NextIntlClientProvider>,
    );

    expect(container.firstChild).toBeNull();
  });

  it("未修改字段描边为中性色:border-input 而非 border-primary", () => {
    renderForm();

    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).className.split(" "),
    ).toContain("border-input");
    expect(
      (
        screen.getByLabelText("系统提示词") as HTMLTextAreaElement
      ).className.split(" "),
    ).toContain("border-input");
    expect(
      (screen.getByLabelText("绑定模型") as HTMLSelectElement).className.split(
        " ",
      ),
    ).toContain("border-input");
    expect(
      (
        screen.getByLabelText("工具结果截断上限") as HTMLInputElement
      ).className.split(" "),
    ).toContain("border-input");
    expect(
      (
        screen.getByLabelText("工具结果截断上限") as HTMLInputElement
      ).className.split(" "),
    ).toContain("h-9");
    expect(
      (screen.getByLabelText("绑定模型") as HTMLSelectElement).className.split(
        " ",
      ),
    ).toContain("h-10");
  });

  it("字段错误 aria-invalid:name 输入标记非法,缺省时无标记", () => {
    renderForm({ fieldErrors: new Set(["name"]) });
    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");

    cleanup();
    renderForm();
    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBeNull();
  });

  it("绑定模型错误 aria-invalid 与缺省态", () => {
    renderForm({ fieldErrors: new Set(["modelConfigId"]) });
    expect(
      (screen.getByLabelText("绑定模型") as HTMLSelectElement).getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");

    cleanup();
    renderForm();
    expect(
      (screen.getByLabelText("绑定模型") as HTMLSelectElement).getAttribute(
        "aria-invalid",
      ),
    ).toBeNull();
    expect(screen.queryByText("请选择绑定模型")).toBeNull();
  });

  it("调优数值显示现值且 context 组编辑写回 contextConfig", () => {
    const onDraftChange = renderForm();

    expect(
      (screen.getByLabelText("工具结果截断上限") as HTMLInputElement).value,
    ).toBe("50000");
    fireEvent.change(screen.getByLabelText("工具结果截断上限"), {
      target: { value: "100" },
    });

    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.chatConfig?.contextConfig.toolResultLimit).toBe(100);
    expect(next.chatConfig?.reactConfig).toEqual(
      AGENT_CHAT_CONFIG_DEFAULTS.reactConfig,
    );
  });

  it("调优数值其余字段按组归位:宽限迭代回 react,图片数回 context", () => {
    const onDraftChange = renderForm();

    fireEvent.change(screen.getByLabelText("结构化输出宽限迭代"), {
      target: { value: "8" },
    });
    fireEvent.change(screen.getByLabelText("上下文保留图片数"), {
      target: { value: "3" },
    });

    const grace = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(grace.chatConfig?.reactConfig.structuredOutputGraceIters).toBe(8);
    const imageNum = onDraftChange.mock.calls[1]?.[0] as AdminAgentView;
    expect(imageNum.chatConfig?.contextConfig.maxImageNum).toBe(3);
  });

  it("调优布尔开关上抛 patchContext:自助压缩开、降级截断关", () => {
    const onDraftChange = renderForm();

    fireEvent.click(screen.getByLabelText("允许 Agent 自助压缩"));
    const enabled = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(enabled.chatConfig?.contextConfig.compressionToolEnabled).toBe(true);
    expect(enabled.chatConfig?.reactConfig).toEqual(
      AGENT_CHAT_CONFIG_DEFAULTS.reactConfig,
    );

    fireEvent.click(screen.getByLabelText("压缩失败降级截断"));
    const fallback = onDraftChange.mock.calls[1]?.[0] as AdminAgentView;
    expect(
      fallback.chatConfig?.contextConfig.compressionFallbackToTruncation,
    ).toBe(false);
  });

  it("中断回复文案编辑写回 reactConfig", () => {
    const onDraftChange = renderForm();

    fireEvent.change(screen.getByLabelText("中断回复文案"), {
      target: { value: "新的中断文案" },
    });

    const next = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(next.chatConfig?.reactConfig.interruptionMessage).toBe(
      "新的中断文案",
    );
  });

  it("借用开关与展示文案编辑写回 inviteConfig", () => {
    const onDraftChange = renderForm();

    fireEvent.click(screen.getByLabelText("允许被团队借用"));
    const invited = onDraftChange.mock.calls[0]?.[0] as AdminAgentView;
    expect(invited.chatConfig?.inviteConfig.invitable).toBe(true);

    fireEvent.change(
      screen.getByPlaceholderText("向主 Agent 展示的借用说明…"),
      { target: { value: "新借用说明" } },
    );
    const described = onDraftChange.mock.calls[1]?.[0] as AdminAgentView;
    expect(described.chatConfig?.inviteConfig.inviteDescription).toBe(
      "新借用说明",
    );
  });

  it("借用展示文案:缺省空值回显,错误就地呈现与缺省态", () => {
    renderForm({ fieldErrors: new Set(["inviteDescription"]) });
    const textarea = screen.getByPlaceholderText(
      "向主 Agent 展示的借用说明…",
    ) as HTMLTextAreaElement;
    expect(textarea.value).toBe("");
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("开启借用须填写展示文案")).toBeDefined();

    cleanup();
    renderForm();
    expect(
      (
        screen.getByPlaceholderText(
          "向主 Agent 展示的借用说明…",
        ) as HTMLTextAreaElement
      ).getAttribute("aria-invalid"),
    ).toBeNull();
    expect(screen.queryByText("开启借用须填写展示文案")).toBeNull();
  });

  it("数值字段错误就地呈现与缺省态", () => {
    renderForm({ fieldErrors: new Set(["maxIters"]) });
    expect(screen.getByText("最大推理迭代须为正整数")).toBeDefined();
    expect(
      (screen.getByLabelText("最大推理迭代") as HTMLInputElement).getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");

    cleanup();
    renderForm();
    expect(screen.queryByText("最大推理迭代须为正整数")).toBeNull();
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
          tools={[]}
          agentToolIds={new Set<string>()}
          modifiedFields={new Set<string>()}
          fieldErrors={new Set<string>()}
          disabled={false}
          onDraftChange={onDraftChange}
          onToggleTool={vi.fn()}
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

  it("绑定模型缺省态:未绑定草稿下拉值为空,呈现「请选择」占位选项", () => {
    renderForm();

    expect((screen.getByLabelText("绑定模型") as HTMLSelectElement).value).toBe(
      "",
    );
    expect(screen.getByRole("option", { name: "请选择" })).toBeDefined();
  });
});

describe("AXY-29 引导配置退役", () => {
  it("AC-3 引导配置区段与主动发问开关不再呈现(预期绿)", () => {
    renderForm();

    expect(screen.queryByText("引导配置")).toBeNull();
    expect(screen.queryByLabelText("主动发问")).toBeNull();
    expect(screen.queryByLabelText("开头提示词")).toBeNull();
  });
});

describe("AXY-57 长期记忆开关（前端骨架红靶）", () => {
  it("基础区呈现长期记忆开关且默认关闭", () => {
    renderForm();

    const toggle = screen.getByRole("switch", { name: "长期记忆" });
    expect(toggle.getAttribute("data-state")).toBe("unchecked");
  });

  it("切换开关经 onDraftChange 上抛带 memoryEnabled 的整对象", () => {
    const onDraftChange = renderForm({
      draft: { ...DRAFT, memoryEnabled: false },
    });

    fireEvent.click(screen.getByRole("switch", { name: "长期记忆" }));

    expect(onDraftChange).toHaveBeenCalledWith({
      ...DRAFT,
      memoryEnabled: true,
    });
  });

  it("预定义实例不锁定：开关可切换且经 onDraftChange 上抛(AXY-65)", () => {
    const onDraftChange = renderForm({
      draft: { ...DRAFT, memoryEnabled: false },
      isPreset: true,
    });

    const toggle = screen.getByRole("switch", { name: "长期记忆" });
    expect((toggle as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(toggle);
    expect(onDraftChange).toHaveBeenCalledWith({
      ...DRAFT,
      memoryEnabled: true,
    });
  });
});

describe("AXY-65 预定义实例全部配置可编辑", () => {
  it("预定义实例名称与系统提示词可编辑且不再呈现只读提示", () => {
    renderForm({ isPreset: true });

    expect((screen.getByLabelText("名称") as HTMLInputElement).disabled).toBe(
      false,
    );
    expect(
      (screen.getByLabelText("系统提示词") as HTMLTextAreaElement).disabled,
    ).toBe(false);
    expect(
      screen.queryByText("预定义 agent 仅可更换模型配置,其余配置不可修改。"),
    ).toBeNull();
  });
});

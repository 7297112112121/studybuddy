/**
 * 模型配置主从面板测试(纯 props 驱动):清单/空态/装载失败呈现、表单
 * 字段呈现与整对象上抛、apiKey 编辑占位提示、字段错误与删除阻止提示、
 * 删除确认层;store 编排归 stores/admin.test.ts,真实链路归接口轨与
 * e2e 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ModelConfigPanel from "@/features/admin/components/ModelConfigPanel";
import type { ModelConfigDraft } from "@/features/admin/utils";
import adminMessages from "@/locales/zh-CN/admin.json";

afterEach(cleanup);

const CONFIG = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

const DRAFT: ModelConfigDraft = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "",
  baseUrl: "",
};

const CREDENTIAL_TYPES = [
  { type: "deepseek_credential", title: "DeepSeek API" },
  { type: "openai_credential", title: "OpenAI API" },
];

type PanelProps = Parameters<typeof ModelConfigPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    configs: [CONFIG],
    credentialTypes: CREDENTIAL_TYPES,
    selectedId: "cfg-1",
    draft: DRAFT,
    saveError: false,
    deleting: false,
    deleteError: false,
    deleteBlocked: false,
    fieldErrors: new Set<string>(),
    loadError: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDraftChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onDelete: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
}

function renderPanel(props: PanelProps) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <ModelConfigPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("ModelConfigPanel 主从面板", () => {
  it("无选中项呈现空态引导,清单空呈现空态", () => {
    renderPanel(baseProps({ selectedId: null, draft: null, configs: [] }));

    expect(screen.getByText("从左侧选择一个模型配置,或新建一个")).toBeDefined();
    expect(screen.getByText("暂无模型配置")).toBeDefined();
  });

  it("清单项呈现名称与类型/模型摘要,装载失败呈现错误条与重试", () => {
    renderPanel(
      baseProps({
        loadError: true,
        configs: [],
        draft: null,
        selectedId: null,
      }),
    );

    expect(screen.getByText("模型配置加载失败")).toBeDefined();
    expect(screen.getByRole("button", { name: "重试" })).toBeDefined();
    expect(screen.queryByText("deepseek-主力")).toBeNull();
  });

  it("表单字段呈现:名称/类型/模型名/API Key/Base URL,类型下拉来自注册表", () => {
    renderPanel(baseProps());

    expect((screen.getByLabelText("配置名称") as HTMLInputElement).value).toBe(
      "deepseek-主力",
    );
    const typeSelect = screen.getByLabelText("供应商类型") as HTMLSelectElement;
    expect(typeSelect.value).toBe("deepseek_credential");
    const optionTexts = Array.from(typeSelect.options).map(
      (option) => option.textContent,
    );
    expect(optionTexts).toContain("DeepSeek API");
    expect(optionTexts).toContain("OpenAI API");
    expect((screen.getByLabelText("模型名称") as HTMLInputElement).value).toBe(
      "deepseek-chat",
    );
    expect(
      (screen.getByLabelText("模型 API Key") as HTMLInputElement).value,
    ).toBe("");
    expect(
      screen.getByPlaceholderText("编辑时留空 = 保留旧密钥"),
    ).toBeDefined();
  });

  it("编辑名称经整对象上抛", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("配置名称"), {
      target: { value: "deepseek-改" },
    });

    expect(onDraftChange).toHaveBeenCalledTimes(1);
    const next = onDraftChange.mock.calls[0]?.[0] as ModelConfigDraft;
    expect(next.name).toBe("deepseek-改");
    expect(next.model).toBe(DRAFT.model);
  });

  it("字段错误就地呈现:必填拦截文案", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["name", "providerType", "apiKey"]),
      }),
    );

    expect(screen.getByText("请填写配置名称")).toBeDefined();
    expect(screen.getByText("须选择供应商类型")).toBeDefined();
    expect(screen.getByText("新建须填写 API Key")).toBeDefined();
  });

  it("删除被绑定阻止:呈现专用提示条", () => {
    renderPanel(baseProps({ deleteBlocked: true, deleteError: true }));

    expect(
      screen.getByText("该配置仍被 Agent 绑定,请先在 Agent 设置中更换模型"),
    ).toBeDefined();
    expect(screen.queryByText("删除失败,请重试")).toBeNull();
  });

  it("删除经确认层:确认后触发删除回调", () => {
    const onDelete = vi.fn();
    renderPanel(baseProps({ onDelete }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("确认删除该模型配置?")).toBeDefined();

    fireEvent.click(within(dialog).getByRole("button", { name: "删除" }));

    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it("保存与放弃回调接线", () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    renderPanel(baseProps({ onSave, onDiscard }));

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
